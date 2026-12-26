import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Transaction, TransactionFilter } from '../../models/finance.models';
import { FinanceService } from '../../services/finance.service';
import { getLocalTodayIso } from '../../utils/date.utils';
import { IconComponent } from '../icon/icon.component';

@Component({
  selector: 'app-expense-list',
  imports: [DecimalPipe, FormsModule, IconComponent],
  templateUrl: './expense-list.component.html',
  styleUrl: './expense-list.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ExpenseListComponent {
  private financeService = inject(FinanceService);

  readonly currency = this.financeService.currency;
  readonly accounts = this.financeService.accounts;
  readonly categories = this.financeService.categories;
  readonly categoryMap = this.financeService.categoryMap;
  readonly filteredTransactions = this.financeService.filteredTransactions;
  readonly filter = this.financeService.filter;

  readonly confirmDeleteId = signal<string | null>(null);
  readonly deletingId = signal<string | null>(null);

  readonly hasActiveFilters = computed<boolean>(() => {
    const f = this.filter();
    return Boolean(f.search || f.type !== 'all' || f.accountId || f.categoryId || f.date);
  });

  openRegister(): void {
    this.financeService.openModal();
  }

  editTransaction(tx: Transaction): void {
    this.confirmDeleteId.set(null);
    this.financeService.openEditModal(tx);
  }

  setFilter(partial: Partial<TransactionFilter>): void {
    if (partial.date !== undefined) {
      partial = { ...partial, date: partial.date.trim() };
    }
    this.financeService.updateFilter(partial);
  }

  setTodayDateFilter(): void {
    this.setFilter({ date: getLocalTodayIso() });
  }

  resetAllFilters(): void {
    this.financeService.resetFilters();
  }

  async confirmDelete(id: string): Promise<void> {
    if (this.deletingId() === id) return;
    this.deletingId.set(id);
    await this.financeService.deleteTransaction(id);
    this.deletingId.set(null);
    this.confirmDeleteId.set(null);
  }
}
