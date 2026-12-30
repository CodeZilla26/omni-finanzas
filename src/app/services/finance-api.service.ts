import { Injectable, inject } from '@angular/core';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore/lite';
import {
  Account,
  AccountPayload,
  AccountType,
  Category,
  Transaction,
  TransactionPayload,
  TransactionType,
} from '../models/finance.models';
import { getLocalTodayIso } from '../utils/date.utils';
import { AuthService } from './auth.service';
import { firestoreDb } from './firebase.config';

type DbAccountType = 'EFECTIVO' | 'BANCO' | 'TARJETA' | 'BILLETERA' | 'AHORRO';
type DbTxType = 'GASTO' | 'INGRESO' | 'TRANSFERENCIA';

interface FirestoreUsuarioDoc {
  correo: string;
  nombre_completo: string;
  moneda_preferida: string;
  fecha_creacion?: string;
}

interface FirestoreCuentaDoc {
  id: string;
  nombre: string;
  tipo: DbAccountType;
  color: string;
  icono: string;
  saldo_inicial: number;
  esta_activa: boolean;
  es_tarjeta_transporte?: boolean;
  tarifa_regular?: number | null;
  tarifa_feriado?: number | null;
  recarga_desde_efectivo?: boolean;
  excluir_de_gasto_diario?: boolean;
  fecha_creacion: string;
}

interface FirestoreCategoriaDoc {
  id: string;
  nombre: string;
  tipo: DbTxType;
  icono: string;
  color: string;
  color_fondo: string;
  fecha_creacion?: string;
}

interface FirestoreTransaccionDoc {
  id: string;
  tipo: DbTxType;
  descripcion: string;
  monto: number;
  fecha_transaccion: string;
  cuenta: string;
  cuenta_nombre: string;
  cuenta_destino: string | null;
  cuenta_destino_nombre: string | null;
  es_efectivo: boolean;
  categoria: string;
  categoria_nombre: string;
  notas: string;
  fecha_creacion: string;
}

export interface TransactionWriteContext {
  sourceAccount: Account;
  destAccount: Account | null;
  category: Category | null;
  existingCreatedAt?: string;
}

const ACCOUNT_TYPE_FROM_DB: Record<DbAccountType, AccountType> = {
  EFECTIVO: 'cash',
  BANCO: 'bank',
  TARJETA: 'card',
  BILLETERA: 'wallet',
  AHORRO: 'savings',
};

const ACCOUNT_TYPE_TO_DB: Record<AccountType, DbAccountType> = {
  cash: 'EFECTIVO',
  bank: 'BANCO',
  card: 'TARJETA',
  wallet: 'BILLETERA',
  savings: 'AHORRO',
};

const TX_TYPE_FROM_DB: Record<DbTxType, TransactionType> = {
  GASTO: 'expense',
  INGRESO: 'income',
  TRANSFERENCIA: 'transfer',
};

const TX_TYPE_TO_DB: Record<TransactionType, DbTxType> = {
  expense: 'GASTO',
  income: 'INGRESO',
  transfer: 'TRANSFERENCIA',
};

const DEFAULT_ICON_BY_TYPE: Record<AccountType, string> = {
  cash: 'cash',
  card: 'card',
  wallet: 'wallet',
  savings: 'piggy-bank',
  bank: 'bank',
};

const CATEGORIAS_BASE: Omit<FirestoreCategoriaDoc, 'id'>[] = [
  { nombre: 'Alimentación & Supermercado', tipo: 'GASTO', icono: 'shopping-cart', color: '#f97316', color_fondo: 'rgba(249, 115, 22, 0.15)' },
  { nombre: 'Transporte & Gasolina', tipo: 'GASTO', icono: 'navigation', color: '#06b6d4', color_fondo: 'rgba(6, 182, 212, 0.15)' },
  { nombre: 'Servicios del Hogar & Luz', tipo: 'GASTO', icono: 'home', color: '#3b82f6', color_fondo: 'rgba(59, 130, 246, 0.15)' },
  { nombre: 'Ocio, Salidas & Restaurantes', tipo: 'GASTO', icono: 'smile', color: '#ec4899', color_fondo: 'rgba(236, 72, 153, 0.15)' },
  { nombre: 'Salud & Medicinas', tipo: 'GASTO', icono: 'activity', color: '#ef4444', color_fondo: 'rgba(239, 68, 68, 0.15)' },
  { nombre: 'Compras Personales & Ropa', tipo: 'GASTO', icono: 'shopping-bag', color: '#a855f7', color_fondo: 'rgba(168, 85, 247, 0.15)' },
  { nombre: 'Educación & Cursos', tipo: 'GASTO', icono: 'book', color: '#eab308', color_fondo: 'rgba(234, 179, 8, 0.15)' },
  { nombre: 'Otros Imprevistos', tipo: 'GASTO', icono: 'tag', color: '#94a3b8', color_fondo: 'rgba(148, 163, 184, 0.15)' },
  { nombre: 'Sueldo / Salario Mensual', tipo: 'INGRESO', icono: 'briefcase', color: '#10b981', color_fondo: 'rgba(16, 185, 129, 0.15)' },
  { nombre: 'Proyectos Freelance / Extras', tipo: 'INGRESO', icono: 'trending-up', color: '#34d399', color_fondo: 'rgba(52, 211, 153, 0.15)' },
  { nombre: 'Rendimientos / Inversiones', tipo: 'INGRESO', icono: 'piggy-bank', color: '#38bdf8', color_fondo: 'rgba(56, 189, 248, 0.15)' },
  { nombre: 'Otros Ingresos', tipo: 'INGRESO', icono: 'plus', color: '#a78bfa', color_fondo: 'rgba(167, 139, 250, 0.15)' },
  { nombre: 'Transferencia entre Cuentas', tipo: 'TRANSFERENCIA', icono: 'arrow-left-right', color: '#38bdf8', color_fondo: 'rgba(56, 189, 248, 0.15)' },
];

const round2 = (n: number): number => Math.round((n + Number.EPSILON) * 100) / 100;
const apiError = (status: number, detail: string) => ({ status, error: { detail } });
const newId = (): string =>
  typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

@Injectable({
  providedIn: 'root',
})
export class FinanceApiService {
  private auth = inject(AuthService);

  private uid(): string {
    const id = this.auth.getCurrentUid();
    if (!id) throw apiError(401, 'Debes iniciar sesión con Google para acceder a tus finanzas.');
    return id;
  }

  private userDoc = (uid: string) => doc(firestoreDb, 'usuarios', uid);
  private col = (uid: string, name: 'cuentas' | 'categorias' | 'transacciones') =>
    collection(firestoreDb, 'usuarios', uid, name);

  async fetchAllInitialData(): Promise<{
    currency: string;
    accounts: Account[];
    categories: Category[];
    transactions: Transaction[];
  }> {
    const uid = this.uid();
    const [userSnap, cuentasSnap, categoriasSnap, txSnap] = await Promise.all([
      getDoc(this.userDoc(uid)),
      getDocs(this.col(uid, 'cuentas')),
      getDocs(this.col(uid, 'categorias')),
      getDocs(this.col(uid, 'transacciones')),
    ]);

    let usuario: FirestoreUsuarioDoc;
    if (userSnap.exists()) {
      usuario = userSnap.data() as FirestoreUsuarioDoc;
    } else {
      const profile = this.auth.user();
      usuario = {
        correo: (profile?.email || 'usuario@omnivault.dev').toLowerCase(),
        nombre_completo: (profile?.displayName || 'Usuario Principal').trim(),
        moneda_preferida: 'S/.',
        fecha_creacion: new Date().toISOString(),
      };
      await setDoc(this.userDoc(uid), usuario, { merge: true });
    }

    let categorias = categoriasSnap.docs.map(
      (d) => ({ ...(d.data() as Omit<FirestoreCategoriaDoc, 'id'>), id: d.id })
    );
    if (categorias.length === 0) {
      const batch = writeBatch(firestoreDb);
      const nowIso = new Date().toISOString();
      categorias = CATEGORIAS_BASE.map((cat) => {
        const id = newId();
        const item: FirestoreCategoriaDoc = { ...cat, id, fecha_creacion: nowIso };
        batch.set(doc(this.col(uid, 'categorias'), id), item);
        return item;
      });
      await batch.commit();
    }

    const cuentas = cuentasSnap.docs.map(
      (d) => ({ ...(d.data() as Omit<FirestoreCuentaDoc, 'id'>), id: d.id })
    );
    const transacciones = txSnap.docs.map(
      (d) => ({ ...(d.data() as Omit<FirestoreTransaccionDoc, 'id'>), id: d.id })
    );

    const accountNames = new Map(cuentas.map((c) => [c.id, c.nombre]));
    const categoryNames = new Map(categorias.map((c) => [c.id, c.nombre]));

    return {
      currency: usuario.moneda_preferida || 'S/.',
      accounts: cuentas
        .filter((c) => c.esta_activa !== false)
        .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'))
        .map((c) => this.mapAccount(c)),
      categories: [...categorias]
        .sort((a, b) => a.tipo.localeCompare(b.tipo) || a.nombre.localeCompare(b.nombre, 'es'))
        .map((c) => this.mapCategory(c)),
      transactions: transacciones
        .map((t) =>
          this.mapTransaction({
            ...t,
            cuenta_nombre: accountNames.get(t.cuenta) || t.cuenta_nombre || 'Cuenta',
            cuenta_destino_nombre: t.cuenta_destino
              ? accountNames.get(t.cuenta_destino) || t.cuenta_destino_nombre || null
              : null,
            categoria_nombre: categoryNames.get(t.categoria) || t.categoria_nombre || 'General',
          })
        )
        .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt)),
    };
  }

  /**
   * Guarda (crea o actualiza) una transacción con 1 sola escritura en Firestore (0 lecturas previas),
   * usando el contexto ya validado en memoria por FinanceService.
   */
  async saveTransaction(
    data: TransactionPayload,
    ctx: TransactionWriteContext,
    existingId?: string
  ): Promise<Transaction> {
    const uid = this.uid();
    const monto = round2(Number(data.amount));
    if (!Number.isFinite(monto) || monto <= 0) {
      throw apiError(400, 'El monto debe ser mayor a 0.');
    }

    const tipo = TX_TYPE_TO_DB[data.type];
    const { sourceAccount, destAccount, category, existingCreatedAt } = ctx;

    if (tipo === 'TRANSFERENCIA') {
      if (!destAccount) throw apiError(400, 'Selecciona una cuenta destino para la transferencia.');
      if (destAccount.id === sourceAccount.id) {
        throw apiError(400, 'La cuenta origen y destino deben ser distintas.');
      }
      if (destAccount.rechargeFromCashOnly && sourceAccount.type !== 'cash') {
        throw apiError(400, `Las recargas hacia '${destAccount.name}' siempre deben salir de Efectivo.`);
      }
    }

    if (category && category.type !== data.type) {
      throw apiError(400, `La categoría '${category.name}' no corresponde a este tipo de movimiento.`);
    }

    const id = existingId || newId();
    const txDoc: FirestoreTransaccionDoc = {
      id,
      tipo,
      descripcion: (data.description || 'Movimiento').trim(),
      monto,
      fecha_transaccion: data.date || getLocalTodayIso(),
      cuenta: sourceAccount.id,
      cuenta_nombre: sourceAccount.name,
      cuenta_destino: tipo === 'TRANSFERENCIA' && destAccount ? destAccount.id : null,
      cuenta_destino_nombre: tipo === 'TRANSFERENCIA' && destAccount ? destAccount.name : null,
      es_efectivo: sourceAccount.type === 'cash',
      categoria: category?.id || data.categoryId,
      categoria_nombre: category?.name || 'General',
      notas: (data.notes || '').trim(),
      fecha_creacion: existingCreatedAt || new Date().toISOString(),
    };

    await setDoc(doc(this.col(uid, 'transacciones'), id), txDoc);
    return this.mapTransaction(txDoc);
  }

  async deleteTransaction(id: string): Promise<void> {
    await deleteDoc(doc(this.col(this.uid(), 'transacciones'), id));
  }

  /**
   * Crea o actualiza una cuenta con 1 sola escritura en Firestore (0 lecturas previas).
   */
  async saveAccount(data: AccountPayload, existing?: Account): Promise<Account> {
    const uid = this.uid();
    const nombre = (data.name || existing?.name || '').trim();
    if (!nombre) throw apiError(400, 'El nombre de la cuenta es obligatorio.');

    const isTransit =
      data.isTransitCard !== undefined ? Boolean(data.isTransitCard) : Boolean(existing?.isTransitCard);

    let regularFare: number | null = null;
    let holidayFare: number | null = null;
    if (isTransit) {
      regularFare = round2(Number(data.regularFare ?? existing?.regularFare ?? 0.75));
      holidayFare = round2(Number(data.holidayFare ?? existing?.holidayFare ?? 1.5));
      if (!Number.isFinite(regularFare) || regularFare <= 0) {
        throw apiError(400, 'La tarifa regular (Lun–Sáb) debe ser mayor a 0.');
      }
      if (!Number.isFinite(holidayFare) || holidayFare <= 0) {
        throw apiError(400, 'La tarifa de domingo/feriado debe ser mayor a 0.');
      }
    }

    const id = existing?.id || newId();
    const cuentaDoc: Omit<FirestoreCuentaDoc, 'fecha_creacion'> & { fecha_creacion?: string } = {
      id,
      nombre,
      tipo: ACCOUNT_TYPE_TO_DB[data.type],
      color: data.color || existing?.color || '#38bdf8',
      icono: data.icon || existing?.icon || DEFAULT_ICON_BY_TYPE[data.type],
      saldo_inicial: round2(Number(data.initialBalance) || 0),
      esta_activa: true,
      es_tarjeta_transporte: isTransit,
      tarifa_regular: regularFare,
      tarifa_feriado: holidayFare,
      recarga_desde_efectivo: isTransit
        ? Boolean(data.rechargeFromCashOnly ?? existing?.rechargeFromCashOnly)
        : false,
      excluir_de_gasto_diario:
        data.excludeFromDailyBudget !== undefined
          ? Boolean(data.excludeFromDailyBudget)
          : Boolean(existing?.excludeFromDailyBudget),
    };

    if (!existing) {
      cuentaDoc.fecha_creacion = new Date().toISOString();
    }

    await setDoc(doc(this.col(uid, 'cuentas'), id), cuentaDoc, { merge: Boolean(existing) });
    return this.mapAccount(cuentaDoc as FirestoreCuentaDoc);
  }

  async deleteAccount(id: string): Promise<void> {
    const uid = this.uid();
    const [asOrigin, asDest] = await Promise.all([
      getDocs(query(this.col(uid, 'transacciones'), where('cuenta', '==', id), limit(1))),
      getDocs(query(this.col(uid, 'transacciones'), where('cuenta_destino', '==', id), limit(1))),
    ]);
    if (!asOrigin.empty || !asDest.empty) {
      throw apiError(400, 'Esta cuenta tiene movimientos asociados y no puede eliminarse. Puedes desactivarla.');
    }
    await deleteDoc(doc(this.col(uid, 'cuentas'), id));
  }

  async archiveAccount(id: string): Promise<void> {
    await updateDoc(doc(this.col(this.uid(), 'cuentas'), id), { esta_activa: false });
  }

  extractApiError(err: unknown, fallback: string): string {
    const fbErr = err as { code?: string; message?: string; error?: Record<string, unknown> | string };
    if (fbErr?.code === 'permission-denied') {
      return 'Permiso denegado en Firestore. Verifica que las reglas de seguridad estén publicadas en Firebase Console.';
    }
    if (fbErr?.code === 'unavailable') {
      return 'Sin conexión con Cloud Firestore. Verifica tu conexión a internet.';
    }
    const body = fbErr?.error;
    if (typeof body === 'string') return body;
    if (body && typeof body['detail'] === 'string') return body['detail'];
    if (body) {
      const first = Object.values(body)[0];
      if (typeof first === 'string') return first;
      if (Array.isArray(first) && typeof first[0] === 'string') return first[0];
    }
    return fbErr?.message?.trim() || fallback;
  }

  private mapAccount(dto: FirestoreCuentaDoc): Account {
    return {
      id: dto.id,
      name: dto.nombre,
      type: ACCOUNT_TYPE_FROM_DB[dto.tipo] || 'bank',
      color: dto.color || '#38bdf8',
      icon: dto.icono || 'bank',
      initialBalance: Number(dto.saldo_inicial) || 0,
      isTransitCard: Boolean(dto.es_tarjeta_transporte),
      regularFare: dto.tarifa_regular != null ? Number(dto.tarifa_regular) : undefined,
      holidayFare: dto.tarifa_feriado != null ? Number(dto.tarifa_feriado) : undefined,
      rechargeFromCashOnly: Boolean(dto.recarga_desde_efectivo),
      excludeFromDailyBudget: Boolean(dto.excluir_de_gasto_diario),
    };
  }

  private mapCategory(dto: FirestoreCategoriaDoc): Category {
    return {
      id: dto.id,
      name: dto.nombre,
      type: TX_TYPE_FROM_DB[dto.tipo] || 'expense',
      icon: dto.icono || 'tag',
      color: dto.color || '#f43f5e',
      bgColor: dto.color_fondo || 'rgba(244, 63, 94, 0.15)',
    };
  }

  private mapTransaction(dto: FirestoreTransaccionDoc): Transaction {
    return {
      id: dto.id,
      type: TX_TYPE_FROM_DB[dto.tipo] || 'expense',
      description: dto.descripcion,
      amount: Number(dto.monto) || 0,
      date: dto.fecha_transaccion,
      accountId: dto.cuenta,
      accountName: dto.cuenta_nombre || 'Cuenta',
      toAccountId: dto.cuenta_destino || undefined,
      toAccountName: dto.cuenta_destino_nombre || undefined,
      isCash: Boolean(dto.es_efectivo),
      categoryId: dto.categoria,
      categoryName: dto.categoria_nombre || 'General',
      notes: dto.notas || undefined,
      createdAt: dto.fecha_creacion,
    };
  }
}
