import { DestroyRef, Injectable, computed, effect, inject, signal } from '@angular/core';
import {
  Account,
  AccountPayload,
  AccountWithBalance,
  Category,
  FinancialSummary,
  ModalInitialPreset,
  Transaction,
  TransactionFilter,
  TransactionPayload,
} from '../models/finance.models';
import { exportTransactionsToCsv } from '../utils/csv.utils';
import { getLocalTodayIso } from '../utils/date.utils';
import { TransitFareResult, calculateTransitFare } from '../utils/transit.utils';
import { AuthService } from './auth.service';
import { FinanceApiService, TransactionWriteContext } from './finance-api.service';
import { ToastService } from './toast.service';

const INITIAL_FILTER: TransactionFilter = {
  search: '',
  type: 'all',
  accountId: '',
  categoryId: '',
  date: '',
};

const RESYNC_COOLDOWN_MS = 60_000;

const round2 = (n: number): number => Math.round((n + Number.EPSILON) * 100) / 100;
const sortTxs = (list: Transaction[]): Transaction[] =>
  [...list].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));

@Injectable({
  providedIn: 'root',
})
export class FinanceService {
  private api = inject(FinanceApiService);
  private auth = inject(AuthService);
  private toast = inject(ToastService);
  private destroyRef = inject(DestroyRef);

  // Estado de carga y errores
  readonly isLoading = signal<boolean>(false);
  readonly hasLoaded = signal<boolean>(false);
  readonly apiError = signal<string | null>(null);

  // Estado base sincronizado con Cloud Firestore
  private readonly rawAccounts = signal<Account[]>([]);
  readonly categories = signal<Category[]>([]);
  readonly transactions = signal<Transaction[]>([]);
  readonly currency = signal<string>('S/.');

  // Saldos y conteos calculados reactivamente en memoria (0 re-lecturas de Firestore)
  readonly accountsWithBalance = computed<AccountWithBalance[]>(() => {
    const stats = new Map<string, { delta: number; count: number }>();
    for (const acc of this.rawAccounts()) stats.set(acc.id, { delta: 0, count: 0 });

    for (const tx of this.transactions()) {
      const orig = stats.get(tx.accountId);
      if (orig) {
        orig.delta += tx.type === 'income' ? tx.amount : -tx.amount;
        orig.count += 1;
      }
      if (tx.type === 'transfer' && tx.toAccountId) {
        const dest = stats.get(tx.toAccountId);
        if (dest) {
          dest.delta += tx.amount;
          dest.count += 1;
        }
      }
    }

    return this.rawAccounts().map((acc) => {
      const st = stats.get(acc.id) ?? { delta: 0, count: 0 };
      return {
        ...acc,
        currentBalance: round2(acc.initialBalance + st.delta),
        transactionCount: st.count,
      };
    });
  });

  readonly accounts = this.accountsWithBalance;
  readonly transitCards = computed<AccountWithBalance[]>(() =>
    this.accountsWithBalance().filter((a) => Boolean(a.isTransitCard))
  );
  readonly categoryMap = computed<ReadonlyMap<string, Category>>(
    () => new Map(this.categories().map((c) => [c.id, c]))
  );

  // Modal & Filtros
  readonly isModalOpen = signal<boolean>(false);
  readonly editingTransaction = signal<Transaction | null>(null);
  readonly modalPreset = signal<ModalInitialPreset | null>(null);
  readonly filter = signal<TransactionFilter>({ ...INITIAL_FILTER });

  private loadedUid: string | null = null;
  private lastSyncedAt = 0;

  constructor() {
    effect(() => {
      if (!this.auth.authReady()) return;
      const user = this.auth.user();
      if (user) {
        if (this.loadedUid !== user.uid) {
          this.loadedUid = user.uid;
          void this.loadAllData();
        }
      } else {
        this.loadedUid = null;
        this.lastSyncedAt = 0;
        this.rawAccounts.set([]);
        this.categories.set([]);
        this.transactions.set([]);
        this.hasLoaded.set(false);
        this.isLoading.set(false);
        this.apiError.set(null);
      }
    });

    // Resincronización silenciosa al volver a la pestaña (PC <-> celular) con cooldown de 60 s
    if (typeof document !== 'undefined') {
      const onVisibilityChange = () => {
        if (
          document.visibilityState === 'visible' &&
          this.hasLoaded() &&
          !this.isLoading() &&
          !this.isModalOpen() &&
          Date.now() - this.lastSyncedAt >= RESYNC_COOLDOWN_MS
        ) {
          void this.loadAllData(true);
        }
      };
      document.addEventListener('visibilitychange', onVisibilityChange);
      this.destroyRef.onDestroy(() =>
        document.removeEventListener('visibilitychange', onVisibilityChange)
      );
    }
  }

  async loadAllData(silent: boolean = false): Promise<void> {
    if (!this.auth.getCurrentUid()) return;
    if (!silent) {
      this.isLoading.set(true);
      this.apiError.set(null);
    }

    try {
      const data = await this.api.fetchAllInitialData();
      this.currency.set(data.currency);
      this.rawAccounts.set(data.accounts);
      this.categories.set(data.categories);
      this.transactions.set(data.transactions);
      this.lastSyncedAt = Date.now();
      this.apiError.set(null);
    } catch (err) {
      console.error('Error conectando con Cloud Firestore:', err);
      if (!silent) {
        this.apiError.set(
          this.api.extractApiError(
            err,
            'No se pudo conectar con Cloud Firestore. Verifica tu conexión a internet y las reglas de Firebase.'
          )
        );
      }
    } finally {
      if (!silent) {
        this.isLoading.set(false);
        this.hasLoaded.set(true);
      }
    }
  }

  readonly filteredTransactions = computed<Transaction[]>(() => {
    const f = this.filter();
    const q = f.search.trim().toLowerCase();

    return this.transactions().filter((tx) => {
      if (q) {
        const hit =
          tx.description.toLowerCase().includes(q) ||
          (tx.notes || '').toLowerCase().includes(q) ||
          tx.categoryName.toLowerCase().includes(q) ||
          tx.accountName.toLowerCase().includes(q);
        if (!hit) return false;
      }
      if (f.type !== 'all' && tx.type !== f.type) return false;
      if (f.accountId && tx.accountId !== f.accountId && tx.toAccountId !== f.accountId) return false;
      if (f.categoryId && tx.categoryId !== f.categoryId) return false;
      if (f.date && tx.date !== f.date) return false;
      return true;
    });
  });

  readonly financialSummary = computed<FinancialSummary>(() => {
    let totalNetWorth = 0;
    let cashBalance = 0;
    let bankBalance = 0;
    for (const a of this.accountsWithBalance()) {
      totalNetWorth += a.currentBalance;
      if (a.type === 'cash') cashBalance += a.currentBalance;
      else bankBalance += a.currentBalance;
    }
    return { totalNetWorth, cashBalance, bankBalance };
  });

  // Modales & Filtros
  openModal(): void {
    this.editingTransaction.set(null);
    this.modalPreset.set(null);
    this.isModalOpen.set(true);
  }

  openTransferModal(options?: { fromAccountId?: string; toAccountId?: string }): void {
    this.editingTransaction.set(null);
    this.modalPreset.set({ type: 'transfer', ...options });
    this.isModalOpen.set(true);
  }

  openEditModal(tx: Transaction): void {
    this.modalPreset.set(null);
    this.editingTransaction.set(tx);
    this.isModalOpen.set(true);
  }

  closeModal(): void {
    this.isModalOpen.set(false);
    this.editingTransaction.set(null);
    this.modalPreset.set(null);
  }

  updateFilter(partial: Partial<TransactionFilter>): void {
    this.filter.update((prev) => ({ ...prev, ...partial }));
  }

  resetFilters(): void {
    this.filter.set({ ...INITIAL_FILTER });
  }

  private async runMutation(
    fallbackMsg: string,
    action: () => Promise<void>
  ): Promise<{ ok: boolean; error?: string }> {
    try {
      await action();
      this.apiError.set(null);
      return { ok: true };
    } catch (err) {
      console.error(fallbackMsg, err);
      return { ok: false, error: this.api.extractApiError(err, fallbackMsg) };
    }
  }

  private buildTransactionContext(
    data: TransactionPayload,
    existingId?: string
  ): TransactionWriteContext {
    const sourceAccount = this.rawAccounts().find((a) => a.id === data.accountId);
    if (!sourceAccount) {
      throw { status: 400, error: { detail: 'La cuenta de origen seleccionada no está activa.' } };
    }

    let destAccount: Account | null = null;
    if (data.type === 'transfer') {
      destAccount = this.rawAccounts().find((a) => a.id === data.toAccountId) ?? null;
      if (!destAccount) {
        throw { status: 400, error: { detail: 'La cuenta de destino seleccionada no está activa.' } };
      }
    }

    const catId =
      data.type === 'transfer' && !data.categoryId
        ? this.categories().find((c) => c.type === 'transfer')?.id || ''
        : data.categoryId;
    const category = catId ? this.categoryMap().get(catId) ?? null : null;
    if (catId && !category) {
      throw { status: 400, error: { detail: 'La categoría seleccionada no existe.' } };
    }

    const existing = existingId ? this.transactions().find((t) => t.id === existingId) : undefined;
    return { sourceAccount, destAccount, category, existingCreatedAt: existing?.createdAt };
  }

  addTransaction(data: TransactionPayload): Promise<{ ok: boolean; error?: string }> {
    return this.runMutation('No se pudo registrar el movimiento.', async () => {
      const ctx = this.buildTransactionContext(data);
      const saved = await this.api.saveTransaction(data, ctx);
      this.transactions.update((list) => sortTxs([saved, ...list]));
      const label =
        data.type === 'income'
          ? 'Ingreso guardado'
          : data.type === 'transfer'
          ? 'Transferencia registrada'
          : 'Gasto guardado';
      this.toast.show(label);
    });
  }

  updateTransaction(id: string, data: TransactionPayload): Promise<{ ok: boolean; error?: string }> {
    return this.runMutation('No se pudo actualizar el movimiento.', async () => {
      const ctx = this.buildTransactionContext(data, id);
      const saved = await this.api.saveTransaction(data, ctx, id);
      this.transactions.update((list) => sortTxs(list.map((t) => (t.id === id ? saved : t))));
      this.toast.show('Movimiento actualizado');
    });
  }

  async deleteTransaction(id: string): Promise<boolean> {
    const deletedTx = this.transactions().find((t) => t.id === id) ?? null;
    const res = await this.runMutation('No se pudo eliminar el movimiento.', async () => {
      await this.api.deleteTransaction(id);
      this.transactions.update((list) => list.filter((t) => t.id !== id));
    });
    if (!res.ok && res.error) {
      this.apiError.set(res.error);
      this.toast.show(res.error, { tone: 'error' });
      return false;
    }

    if (deletedTx) {
      this.toast.show('Movimiento eliminado', {
        tone: 'info',
        actionLabel: 'Deshacer',
        onAction: () => this.restoreTransaction(deletedTx),
      });
    } else {
      this.toast.show('Movimiento eliminado', { tone: 'info' });
    }
    return true;
  }

  private async restoreTransaction(tx: Transaction): Promise<void> {
    const payload: TransactionPayload = {
      type: tx.type,
      description: tx.description,
      amount: tx.amount,
      date: tx.date,
      accountId: tx.accountId,
      toAccountId: tx.toAccountId,
      categoryId: tx.categoryId,
      notes: tx.notes,
    };

    const res = await this.runMutation('No se pudo restaurar el movimiento.', async () => {
      const sourceAccount = this.rawAccounts().find((a) => a.id === tx.accountId) ?? {
        id: tx.accountId,
        name: tx.accountName,
        type: tx.isCash ? 'cash' : 'bank',
        color: '#38bdf8',
        icon: tx.isCash ? 'cash' : 'bank',
        initialBalance: 0,
      };
      const destAccount = tx.toAccountId
        ? this.rawAccounts().find((a) => a.id === tx.toAccountId) ?? {
            id: tx.toAccountId,
            name: tx.toAccountName || 'Cuenta',
            type: 'bank',
            color: '#38bdf8',
            icon: 'bank',
            initialBalance: 0,
          }
        : null;
      const category = this.categoryMap().get(tx.categoryId) ?? {
        id: tx.categoryId,
        name: tx.categoryName,
        type: tx.type,
        icon: 'tag',
        color: '#a39d92',
        bgColor: 'rgba(163, 157, 146, 0.14)',
      };

      const restored = await this.api.saveTransaction(
        payload,
        { sourceAccount, destAccount, category, existingCreatedAt: tx.createdAt },
        tx.id
      );
      this.transactions.update((list) =>
        sortTxs([restored, ...list.filter((item) => item.id !== restored.id)])
      );
      this.toast.show('Movimiento restaurado');
    });

    if (!res.ok && res.error) {
      this.toast.show(res.error, { tone: 'error' });
    }
  }

  addAccount(data: AccountPayload): Promise<{ ok: boolean; error?: string }> {
    return this.runMutation('No se pudo crear la cuenta.', async () => {
      const saved = await this.api.saveAccount(data);
      this.rawAccounts.update((list) =>
        [...list, saved].sort((a, b) => a.name.localeCompare(b.name, 'es'))
      );
      this.toast.show(`Cuenta "${saved.name}" creada`);
    });
  }

  updateAccount(id: string, data: AccountPayload): Promise<{ ok: boolean; error?: string }> {
    return this.runMutation('No se pudo actualizar la cuenta.', async () => {
      const existing = this.rawAccounts().find((a) => a.id === id);
      if (!existing) throw { status: 404, error: { detail: 'La cuenta no existe.' } };
      const saved = await this.api.saveAccount(data, existing);
      this.rawAccounts.update((list) =>
        list.map((a) => (a.id === id ? saved : a)).sort((a, b) => a.name.localeCompare(b.name, 'es'))
      );
      this.transactions.update((list) =>
        list.map((t) => ({
          ...t,
          accountName: t.accountId === id ? saved.name : t.accountName,
          toAccountName: t.toAccountId === id ? saved.name : t.toAccountName,
        }))
      );
      this.toast.show(`Cuenta "${saved.name}" actualizada`);
    });
  }

  async deleteAccount(
    id: string
  ): Promise<{ ok: boolean; error?: string; hasTransactions?: boolean }> {
    try {
      await this.api.deleteAccount(id);
      this.rawAccounts.update((list) => list.filter((a) => a.id !== id));
      this.apiError.set(null);
      this.toast.show('Cuenta eliminada', { tone: 'info' });
      return { ok: true };
    } catch (err: unknown) {
      const status = (err as { status?: number })?.status;
      return {
        ok: false,
        hasTransactions: status === 400,
        error: this.api.extractApiError(err, 'No se pudo eliminar la cuenta.'),
      };
    }
  }

  archiveAccount(id: string): Promise<{ ok: boolean; error?: string }> {
    return this.runMutation('No se pudo desactivar la cuenta.', async () => {
      await this.api.archiveAccount(id);
      this.rawAccounts.update((list) => list.filter((a) => a.id !== id));
      this.toast.show('Cuenta desactivada', { tone: 'info' });
    });
  }

  // Tarjeta de transporte (reutiliza addTransaction)
  calculateTransitFare(
    account: Account,
    dateIso?: string,
    forceHoliday: boolean | null = null
  ): TransitFareResult {
    return calculateTransitFare(account, dateIso, forceHoliday);
  }

  registerTransitTrip(
    accountId: string,
    options?: { date?: string; isHoliday?: boolean | null; trips?: number }
  ): Promise<{ ok: boolean; error?: string }> {
    const card = this.rawAccounts().find((a) => a.id === accountId);
    if (!card?.isTransitCard) {
      return Promise.resolve({ ok: false, error: 'No se encontró la tarjeta de transporte activa.' });
    }
    const cat =
      this.categories().find((c) => c.type === 'expense' && /transport|pasaje/i.test(c.name)) ||
      this.categories().find((c) => c.type === 'expense');
    if (!cat) {
      return Promise.resolve({ ok: false, error: 'No existe una categoría de gasto disponible.' });
    }

    const trips = Math.max(1, Math.floor(Number(options?.trips) || 1));
    const date = options?.date || getLocalTodayIso();
    const fare = calculateTransitFare(card, date, options?.isHoliday ?? null);

    return this.addTransaction({
      type: 'expense',
      description:
        trips === 1
          ? `Pasaje ${card.name} (${fare.reason})`
          : `${trips} viajes ${card.name} (${fare.reason})`,
      amount: round2(fare.amount * trips),
      date,
      accountId: card.id,
      categoryId: cat.id,
    });
  }

  rechargeTransitCard(
    accountId: string,
    options: { amount: number; date?: string }
  ): Promise<{ ok: boolean; error?: string }> {
    if (!options.amount || options.amount <= 0) {
      return Promise.resolve({ ok: false, error: 'Ingresa un monto de recarga mayor a 0.' });
    }
    const dest = this.rawAccounts().find((a) => a.id === accountId);
    const cash = this.rawAccounts().find((a) => a.type === 'cash');
    if (!dest) return Promise.resolve({ ok: false, error: 'No se encontró la cuenta destino.' });
    if (!cash) {
      return Promise.resolve({ ok: false, error: 'No se encontró una cuenta de Efectivo activa para recargar.' });
    }

    return this.addTransaction({
      type: 'transfer',
      description: `Recarga ${dest.name} desde ${cash.name}`,
      amount: round2(options.amount),
      date: options.date || getLocalTodayIso(),
      accountId: cash.id,
      toAccountId: dest.id,
      categoryId: '',
    });
  }

  exportToCsv(): void {
    exportTransactionsToCsv(this.transactions());
  }
}
