import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AccountPayload, AccountType, AccountWithBalance } from '../../models/finance.models';
import { FinanceService } from '../../services/finance.service';
import { IconComponent } from '../icon/icon.component';

interface AccountFormState {
  name: string;
  type: AccountType;
  initialBalance: number | null;
  color: string;
  excludeFromDailyBudget: boolean;
  isTransitCard: boolean;
  regularFare: number | null;
  holidayFare: number | null;
  rechargeFromCashOnly: boolean;
}

const DEFAULT_ACCOUNT_FORM: AccountFormState = {
  name: '',
  type: 'bank',
  initialBalance: 0,
  color: '#38bdf8',
  excludeFromDailyBudget: false,
  isTransitCard: false,
  regularFare: 0.75,
  holidayFare: 1.5,
  rechargeFromCashOnly: true,
};

@Component({
  selector: 'app-accounts-view',
  imports: [DecimalPipe, FormsModule, IconComponent],
  templateUrl: './accounts-view.component.html',
  styleUrl: './accounts-view.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(document:keydown.escape)': 'onEscapeKey()',
  },
})
export class AccountsViewComponent {
  private financeService = inject(FinanceService);

  readonly currency = this.financeService.currency;
  readonly accounts = this.financeService.accountsWithBalance;
  readonly accountColors = ['#38bdf8', '#10b981', '#6366f1', '#c084fc', '#f43f5e', '#fbbf24'];
  readonly accountTypeLabels: Record<AccountType, string> = {
    cash: 'Efectivo',
    bank: 'Bancaria',
    card: 'Tarjeta crédito',
    wallet: 'Billetera digital',
    savings: 'Ahorro',
  };

  // Create / Edit Account modal state
  readonly isAccountModalOpen = signal<boolean>(false);
  readonly editingAccountId = signal<string | null>(null);
  readonly accountFormError = signal<string>('');
  readonly isSavingAccount = signal<boolean>(false);
  private editingWasTransitCard = false;
  private editingWasExcluded = false;
  form: AccountFormState = { ...DEFAULT_ACCOUNT_FORM };

  // Delete / Archive Account modal state
  readonly deletingAccount = signal<AccountWithBalance | null>(null);
  readonly deleteError = signal<string>('');
  readonly deleteBlockedByHistory = signal<boolean>(false);
  readonly isDeletingAccount = signal<boolean>(false);

  onEscapeKey(): void {
    if (this.deletingAccount() && !this.isDeletingAccount()) {
      this.closeDeleteAccountModal();
    } else if (this.isAccountModalOpen() && !this.isSavingAccount()) {
      this.closeAccountModal();
    }
  }

  openTransferModal(fromAccountId?: string, toAccountId?: string): void {
    this.financeService.openTransferModal({ fromAccountId, toAccountId });
  }

  openRechargeModal(card: AccountWithBalance): void {
    this.financeService.openTransferModal({ toAccountId: card.id });
  }

  openAddAccountModal(): void {
    this.editingAccountId.set(null);
    this.editingWasTransitCard = false;
    this.editingWasExcluded = false;
    this.form = { ...DEFAULT_ACCOUNT_FORM };
    this.accountFormError.set('');
    this.isAccountModalOpen.set(true);
  }

  openEditAccountModal(acc: AccountWithBalance): void {
    this.editingAccountId.set(acc.id);
    this.editingWasTransitCard = Boolean(acc.isTransitCard);
    this.editingWasExcluded = Boolean(acc.excludeFromDailyBudget);
    this.form = {
      name: acc.name,
      type: acc.type,
      initialBalance: acc.initialBalance,
      color: acc.color || '#38bdf8',
      excludeFromDailyBudget: Boolean(acc.excludeFromDailyBudget),
      isTransitCard: Boolean(acc.isTransitCard),
      regularFare: acc.regularFare ?? 0.75,
      holidayFare: acc.holidayFare ?? 1.5,
      rechargeFromCashOnly: Boolean(acc.rechargeFromCashOnly),
    };
    this.accountFormError.set('');
    this.isAccountModalOpen.set(true);
  }

  closeAccountModal(): void {
    this.isAccountModalOpen.set(false);
    this.editingAccountId.set(null);
    this.accountFormError.set('');
  }

  onAccountBackdropClick(event: MouseEvent): void {
    if (event.target === event.currentTarget) this.closeAccountModal();
  }

  async submitAccountForm(): Promise<void> {
    this.accountFormError.set('');
    if (!this.form.name.trim()) {
      this.accountFormError.set('Por favor ingresa el nombre de la cuenta.');
      return;
    }

    const payload: AccountPayload = {
      name: this.form.name,
      type: this.form.type,
      initialBalance: Number(this.form.initialBalance) || 0,
      color: this.form.color,
    };

    if (this.form.excludeFromDailyBudget || this.editingWasExcluded) {
      payload.excludeFromDailyBudget = this.form.excludeFromDailyBudget;
    }

    if (this.form.isTransitCard || this.editingWasTransitCard) {
      payload.isTransitCard = this.form.isTransitCard;
      payload.regularFare = Number(this.form.regularFare) || 0.75;
      payload.holidayFare = Number(this.form.holidayFare) || 1.5;
      payload.rechargeFromCashOnly = this.form.isTransitCard ? this.form.rechargeFromCashOnly : false;
    }

    this.isSavingAccount.set(true);
    const editId = this.editingAccountId();
    const res = editId
      ? await this.financeService.updateAccount(editId, payload)
      : await this.financeService.addAccount(payload);
    this.isSavingAccount.set(false);

    if (res.ok) this.closeAccountModal();
    else this.accountFormError.set(res.error || 'No se pudo guardar la cuenta.');
  }

  openDeleteAccountModal(acc: AccountWithBalance): void {
    this.deletingAccount.set(acc);
    this.deleteError.set('');
    this.deleteBlockedByHistory.set(acc.transactionCount > 0);
  }

  closeDeleteAccountModal(): void {
    this.deletingAccount.set(null);
    this.deleteError.set('');
    this.deleteBlockedByHistory.set(false);
  }

  onDeleteBackdropClick(event: MouseEvent): void {
    if (event.target === event.currentTarget) this.closeDeleteAccountModal();
  }

  async confirmDeleteAccount(): Promise<void> {
    const acc = this.deletingAccount();
    if (!acc) return;

    this.isDeletingAccount.set(true);
    this.deleteError.set('');
    const res = await this.financeService.deleteAccount(acc.id);
    this.isDeletingAccount.set(false);

    if (res.ok) {
      this.closeDeleteAccountModal();
    } else if (res.hasTransactions) {
      this.deleteBlockedByHistory.set(true);
      this.deleteError.set(res.error || 'Esta cuenta tiene movimientos asociados y no puede eliminarse.');
    } else {
      this.deleteError.set(res.error || 'No se pudo eliminar la cuenta.');
    }
  }

  async confirmArchiveAccount(): Promise<void> {
    const acc = this.deletingAccount();
    if (!acc) return;

    this.isDeletingAccount.set(true);
    this.deleteError.set('');
    const res = await this.financeService.archiveAccount(acc.id);
    this.isDeletingAccount.set(false);

    if (res.ok) this.closeDeleteAccountModal();
    else this.deleteError.set(res.error || 'No se pudo desactivar la cuenta.');
  }
}
