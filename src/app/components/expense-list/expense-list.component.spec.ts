import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';
import { Account, Category, Transaction, TransactionFilter } from '../../models/finance.models';
import { FinanceService } from '../../services/finance.service';
import { ExpenseListComponent } from './expense-list.component';

describe('ExpenseListComponent (Historial)', () => {
  const mockAccounts: Account[] = [
    { id: 'acc-1', name: 'Scotiabank', type: 'bank', color: '#7aa7c7', icon: 'bank', initialBalance: 999.8 },
  ];

  const mockCategories: Category[] = [
    {
      id: 'cat-food',
      name: 'Alimentación',
      icon: 'shopping-cart',
      color: '#f97316',
      bgColor: 'rgba(249,115,22,0.15)',
      type: 'expense',
    },
  ];

  const mockTransactions: Transaction[] = [
    {
      id: 'tx-1',
      type: 'expense',
      description: 'Compra Supermercado Plaza Vea',
      amount: 60,
      date: '2026-12-02',
      accountId: 'acc-1',
      accountName: 'Scotiabank',
      isCash: false,
      categoryId: 'cat-food',
      categoryName: 'Alimentación',
      createdAt: '2026-12-02T12:00:00Z',
    },
  ];

  function setup() {
    const mockFinanceService = {
      currency: signal('S/.'),
      accounts: signal<Account[]>(mockAccounts),
      categories: signal<Category[]>(mockCategories),
      categoryMap: signal<ReadonlyMap<string, Category>>(
        new Map(mockCategories.map((c) => [c.id, c]))
      ),
      transactions: signal<Transaction[]>(mockTransactions),
      filteredTransactions: signal<Transaction[]>(mockTransactions),
      filter: signal<TransactionFilter>({
        search: '',
        type: 'all',
        accountId: '',
        categoryId: '',
        date: '',
      }),
      openModal: vi.fn(),
      openEditModal: vi.fn(),
      updateFilter: vi.fn(),
      resetFilters: vi.fn(),
      deleteTransaction: vi.fn(),
      setView: vi.fn(),
    };

    TestBed.configureTestingModule({
      imports: [ExpenseListComponent],
      providers: [{ provide: FinanceService, useValue: mockFinanceService }],
    });

    const fixture = TestBed.createComponent(ExpenseListComponent);
    fixture.detectChanges();
    return { fixture, component: fixture.componentInstance, mockFinanceService };
  }

  it('filters transactions by exact day instead of sort-by-recency dropdown', () => {
    const { fixture, component, mockFinanceService } = setup();

    const dateInput = fixture.nativeElement.querySelector('input[type="date"].date-filter-input') as HTMLInputElement;
    expect(dateInput).toBeTruthy();

    component.setFilter({ date: '2026-12-06' });
    expect(mockFinanceService.updateFilter).toHaveBeenCalledWith({
      date: '2026-12-06',
    });

    component.setTodayDateFilter();
    const lastCall = mockFinanceService.updateFilter.mock.calls.at(-1)?.[0];
    expect(lastCall?.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);

    component.setFilter({ date: '' });
    expect(mockFinanceService.updateFilter).toHaveBeenLastCalledWith({
      date: '',
    });
  });

  it('renders an Edit button on each transaction row and opens the edit modal', () => {
    const { fixture, mockFinanceService } = setup();

    const editBtn = fixture.nativeElement.querySelector(
      'button[aria-label="Editar Compra Supermercado Plaza Vea"]'
    ) as HTMLButtonElement;
    expect(editBtn).toBeTruthy();

    editBtn.click();
    expect(mockFinanceService.openEditModal).toHaveBeenCalledWith(mockTransactions[0]);
  });
});
