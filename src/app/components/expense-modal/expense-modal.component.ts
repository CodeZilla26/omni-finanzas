import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TransactionPayload, TransactionType } from '../../models/finance.models';
import { FinanceService } from '../../services/finance.service';
import { getLocalTodayIso } from '../../utils/date.utils';
import { IconComponent } from '../icon/icon.component';

@Component({
  selector: 'app-expense-modal',
  imports: [DecimalPipe, FormsModule, IconComponent],
  templateUrl: './expense-modal.component.html',
  styleUrl: './expense-modal.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(document:keydown.escape)': 'onEscapeKey()',
  },
})
export class ExpenseModalComponent {
  private financeService = inject(FinanceService);

  readonly editingTransaction = this.financeService.editingTransaction;
  readonly isEditing = computed(() => this.editingTransaction() !== null);
  readonly currency = this.financeService.currency;
  readonly accounts = this.financeService.accounts;
  readonly categories = this.financeService.categories;

  readonly activeType = signal<TransactionType>('expense');
  readonly isSubmitting = signal<boolean>(false);
  readonly showNotes = signal<boolean>(false);
  readonly errorMessage = signal<string>('');

  // Tarjeta de transporte y recargas rápidas
  transitHolidayOverride: boolean | null = null;
  transitTripCount = 1;
  readonly quickRechargeAmounts = [5, 10, 20];

  // Campos del formulario (el componente se monta fresco cada vez que se abre el modal)
  description = '';
  amount: number | null = null;
  date = getLocalTodayIso();
  selectedAccountId = '';
  toAccountId = '';
  selectedCategoryId = '';
  notes = '';

  readonly availableCategories = computed(() => {
    const target = this.activeType() === 'income' ? 'income' : 'expense';
    return this.categories().filter((c) => c.type === target);
  });

  constructor() {
    const editTx = this.editingTransaction();
    const preset = this.financeService.modalPreset();

    if (editTx) {
      this.activeType.set(editTx.type);
      this.description = editTx.description;
      this.amount = editTx.amount;
      this.date = editTx.date;
      this.selectedAccountId = editTx.accountId;
      this.toAccountId = editTx.toAccountId || '';
      this.selectedCategoryId = editTx.categoryId;
      this.notes = editTx.notes || '';
      this.showNotes.set(Boolean(editTx.notes?.trim()));
      return;
    }

    if (preset) {
      this.activeType.set(preset.type);
      this.applyDefaultsForType(preset.type);
      if (preset.type === 'transfer') {
        if (preset.toAccountId) {
          this.onTransferDestChange(preset.toAccountId);
          if (preset.fromAccountId && !this.isTransferToCashOnlyCard) {
            this.selectedAccountId = preset.fromAccountId;
          }
        } else if (preset.fromAccountId) {
          this.selectedAccountId = preset.fromAccountId;
          const accs = this.accounts();
          const fallbackDest =
            accs.find((a) => a.id !== preset.fromAccountId && !a.rechargeFromCashOnly) ||
            accs.find((a) => a.id !== preset.fromAccountId);
          if (fallbackDest) this.onTransferDestChange(fallbackDest.id);
        }
      }
      return;
    }

    this.applyDefaultsForType('expense');
  }

  get selectedAccountObj() {
    return this.accounts().find((a) => a.id === this.selectedAccountId) || null;
  }

  get selectedToAccountObj() {
    return this.accounts().find((a) => a.id === this.toAccountId) || null;
  }

  get isSelectedTransitExpense(): boolean {
    return this.activeType() === 'expense' && Boolean(this.selectedAccountObj?.isTransitCard);
  }

  get isTransferToCashOnlyCard(): boolean {
    return this.activeType() === 'transfer' && Boolean(this.selectedToAccountObj?.rechargeFromCashOnly);
  }

  get selectedTransitFareInfo() {
    const acc = this.selectedAccountObj;
    return acc?.isTransitCard
      ? this.financeService.calculateTransitFare(acc, this.date, this.transitHolidayOverride)
      : null;
  }

  private getCashAccountId(): string {
    const accs = this.accounts();
    return accs.find((a) => a.type === 'cash')?.id || accs[0]?.id || '';
  }

  private getNonCashAccountId(): string {
    const accs = this.accounts();
    return accs.find((a) => a.type === 'bank')?.id || accs.find((a) => a.type !== 'cash')?.id || accs[0]?.id || '';
  }

  private applyDefaultsForType(type: TransactionType): void {
    const accs = this.accounts();
    const cats = this.categories();

    if (type === 'income') {
      this.selectedCategoryId = cats.find((c) => c.type === 'income')?.id || '';
      this.selectedAccountId = this.getNonCashAccountId();
    } else if (type === 'expense') {
      this.selectedCategoryId = cats.find((c) => c.type === 'expense')?.id || '';
      this.selectedAccountId = this.getCashAccountId();
    } else {
      this.selectedCategoryId = cats.find((c) => c.type === 'transfer')?.id || cats[0]?.id || '';
      this.selectedAccountId = this.getNonCashAccountId();
      const cashId = this.getCashAccountId();
      this.toAccountId =
        cashId !== this.selectedAccountId
          ? cashId
          : accs.find((a) => a.id !== this.selectedAccountId)?.id || '';
    }
  }

  setType(type: TransactionType): void {
    this.activeType.set(type);
    this.errorMessage.set('');
    if (!this.isEditing()) {
      this.applyDefaultsForType(type);
      return;
    }
    if (type === 'transfer') {
      this.selectedCategoryId = this.categories().find((c) => c.type === 'transfer')?.id || this.selectedCategoryId;
      if (!this.toAccountId || this.toAccountId === this.selectedAccountId) {
        this.toAccountId = this.accounts().find((a) => a.id !== this.selectedAccountId)?.id || '';
      }
    } else if (!this.availableCategories().some((c) => c.id === this.selectedCategoryId)) {
      this.selectedCategoryId = this.availableCategories()[0]?.id || '';
    }
  }

  selectAccount(accId: string): void {
    this.selectedAccountId = accId;
    const acc = this.accounts().find((a) => a.id === accId);
    if (this.activeType() === 'expense' && acc?.isTransitCard && !this.isEditing()) {
      this.transitHolidayOverride = null;
      this.transitTripCount = 1;
      const transportCat = this.availableCategories().find((c) => /transport|pasaje/i.test(c.name));
      if (transportCat) this.selectedCategoryId = transportCat.id;
      this.applyTransitFareToForm();
    }
  }

  onDateChange(): void {
    if (this.isSelectedTransitExpense && !this.isEditing()) {
      this.transitHolidayOverride = null;
      this.applyTransitFareToForm();
    }
  }

  setTransitTrips(trips: number): void {
    this.transitTripCount = trips;
    this.applyTransitFareToForm();
  }

  toggleTransitHoliday(): void {
    this.transitHolidayOverride = !(this.selectedTransitFareInfo?.isHolidayRate ?? false);
    this.applyTransitFareToForm();
  }

  private applyTransitFareToForm(): void {
    const acc = this.selectedAccountObj;
    const info = this.selectedTransitFareInfo;
    if (!acc || !info) return;
    this.amount = Number((info.amount * this.transitTripCount).toFixed(2));
    this.description =
      this.transitTripCount === 1
        ? `Pasaje ${acc.name} (${info.reason})`
        : `${this.transitTripCount} viajes ${acc.name} (${info.reason})`;
  }

  onTransferDestChange(destId: string): void {
    this.toAccountId = destId;
    const dest = this.accounts().find((a) => a.id === destId);
    if (dest?.rechargeFromCashOnly) {
      this.selectedAccountId = this.getCashAccountId();
      if (!this.description.trim()) this.description = `Recarga tarjeta ${dest.name}`;
    }
  }

  selectCategory(catId: string): void {
    this.selectedCategoryId = catId;
  }

  private validateForm(type: TransactionType): string | null {
    if (!this.description.trim()) {
      return type === 'transfer'
        ? 'Ingresa una descripción para la transferencia.'
        : 'Por favor ingresa en qué realizaste el gasto o concepto del ingreso.';
    }
    if (!this.amount || this.amount <= 0) return 'Ingresa un precio o monto válido mayor a 0.';
    if (!this.date) return 'Selecciona el día en que se realizó la operación.';
    if (!this.selectedAccountId) return 'Selecciona la cuenta de origen.';
    if (type === 'transfer') {
      if (!this.toAccountId || this.selectedAccountId === this.toAccountId) {
        return 'La cuenta de origen y destino deben ser distintas.';
      }
    } else if (!this.selectedCategoryId) {
      return 'Selecciona una categoría válida.';
    }
    return null;
  }

  async onSubmit(): Promise<void> {
    const currentType = this.activeType();
    const validationErr = this.validateForm(currentType);
    if (validationErr) {
      this.errorMessage.set(validationErr);
      return;
    }

    this.errorMessage.set('');
    const payload: TransactionPayload = {
      type: currentType,
      description: this.description,
      amount: this.amount!,
      date: this.date,
      accountId: this.selectedAccountId,
      toAccountId: currentType === 'transfer' ? this.toAccountId : undefined,
      categoryId: this.selectedCategoryId,
      notes: this.notes,
    };

    const editingTx = this.editingTransaction();
    this.isSubmitting.set(true);
    const res = editingTx
      ? await this.financeService.updateTransaction(editingTx.id, payload)
      : await this.financeService.addTransaction(payload);
    this.isSubmitting.set(false);

    if (res.ok) this.close();
    else this.errorMessage.set(res.error || 'Error al guardar el movimiento.');
  }

  onEscapeKey(): void {
    if (!this.isSubmitting()) this.close();
  }

  onBackdropClick(event: MouseEvent): void {
    if (event.target === event.currentTarget) this.close();
  }

  close(): void {
    this.financeService.closeModal();
  }
}
