import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';
import { Account, Category, ModalInitialPreset, Transaction } from '../../models/finance.models';
import { FinanceService } from '../../services/finance.service';
import { ExpenseModalComponent } from './expense-modal.component';

describe('ExpenseModalComponent (Create, Edit & Transit Card)', () => {
  const mockAccounts: Account[] = [
    { id: 'acc-cash', name: 'Efectivo', type: 'cash', color: '#4ead86', icon: 'cash', initialBalance: 100 },
    { id: 'acc-bcp', name: 'BCP', type: 'bank', color: '#7aa7c7', icon: 'bank', initialBalance: 500 },
    {
      id: 'acc-tren',
      name: 'Tren',
      type: 'card',
      color: '#d4a373',
      icon: 'card',
      initialBalance: 10,
      isTransitCard: true,
      regularFare: 0.75,
      holidayFare: 1.5,
      rechargeFromCashOnly: true,
    },
  ];

  const mockCategories: Category[] = [
    {
      id: 'cat-transport',
      name: 'Transporte & Gasolina',
      icon: 'navigation',
      color: '#06b6d4',
      bgColor: 'rgba(6,182,212,0.15)',
      type: 'expense',
    },
    {
      id: 'cat-salary',
      name: 'Sueldo',
      icon: 'briefcase',
      color: '#10b981',
      bgColor: 'rgba(16,185,129,0.15)',
      type: 'income',
    },
    {
      id: 'cat-transfer',
      name: 'Transferencia',
      icon: 'arrow-left-right',
      color: '#7aa7c7',
      bgColor: 'rgba(122,167,199,0.15)',
      type: 'transfer',
    },
  ];

  function setup(initialEditTx: Transaction | null = null, initialPreset: ModalInitialPreset | null = null) {
    const isModalOpen = signal(true);
    const editingTransaction = signal<Transaction | null>(initialEditTx);
    const modalPreset = signal<ModalInitialPreset | null>(initialPreset);
    const mockFinanceService = {
      isModalOpen,
      editingTransaction,
      modalPreset,
      currency: signal('S/.'),
      accounts: signal<Account[]>(mockAccounts),
      categories: signal<Category[]>(mockCategories),
      calculateTransitFare: vi.fn((_acc, _date, forceHoliday) => ({
        amount: forceHoliday ? 1.5 : 0.75,
        reason: forceHoliday ? 'Feriado' : 'Lun-Sáb',
        isHolidayRate: Boolean(forceHoliday),
        isCalendarHoliday: false,
        isSunday: false,
      })),
      addTransaction: vi.fn().mockResolvedValue({ ok: true }),
      updateTransaction: vi.fn().mockResolvedValue({ ok: true }),
      closeModal: vi.fn(() => {
        isModalOpen.set(false);
        editingTransaction.set(null);
        modalPreset.set(null);
      }),
    };

    TestBed.configureTestingModule({
      imports: [ExpenseModalComponent],
      providers: [{ provide: FinanceService, useValue: mockFinanceService }],
    });

    const fixture = TestBed.createComponent(ExpenseModalComponent);
    fixture.detectChanges();
    return { fixture, component: fixture.componentInstance, mockFinanceService };
  }

  it('auto-fills fare and category when selecting Tren card in Expense mode', async () => {
    const { fixture, component, mockFinanceService } = setup();

    component.selectAccount('acc-tren');
    fixture.detectChanges();

    expect(component.amount).toBe(0.75);
    expect(component.showNotes()).toBe(false);
    expect(component.selectedCategoryId).toBe('cat-transport');
    expect(component.description).toContain('Pasaje Tren');

    component.toggleTransitHoliday();
    expect(component.amount).toBe(1.5);

    await component.onSubmit();
    expect(mockFinanceService.addTransaction).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'expense',
        amount: 1.5,
        accountId: 'acc-tren',
      })
    );
  });

  it('forces Cash origin when transferring to a rechargeFromCashOnly card', () => {
    const { component } = setup();

    component.setType('transfer');
    component.onTransferDestChange('acc-tren');

    expect(component.isTransferToCashOnlyCard).toBe(true);
    expect(component.selectedAccountId).toBe('acc-cash');
    expect(component.description).toBe('Recarga tarjeta Tren');
  });

  it('opens in Edit Income mode prefilled and submits changes via updateTransaction', async () => {
    const incomeTx: Transaction = {
      id: 'tx-inc-1',
      type: 'income',
      description: 'Sueldo Quincenal',
      amount: 1200,
      date: '2026-12-15',
      accountId: 'acc-bcp',
      accountName: 'BCP',
      isCash: false,
      categoryId: 'cat-salary',
      categoryName: 'Sueldo',
      notes: 'Deposito',
      createdAt: '2026-12-15T10:00:00Z',
    };

    const { fixture, component, mockFinanceService } = setup(incomeTx);

    expect(component.isEditing()).toBe(true);
    expect(component.activeType()).toBe('income');
    expect(component.description).toBe('Sueldo Quincenal');
    expect(component.amount).toBe(1200);
    expect(component.showNotes()).toBe(true);
    expect(fixture.nativeElement.querySelector('.modal-title')?.textContent?.trim()).toBe('Editar ingreso');

    component.description = 'Sueldo Corregido';
    component.amount = 1350;
    await component.onSubmit();

    expect(mockFinanceService.updateTransaction).toHaveBeenCalledWith(
      'tx-inc-1',
      expect.objectContaining({
        type: 'income',
        description: 'Sueldo Corregido',
        amount: 1350,
        accountId: 'acc-bcp',
        categoryId: 'cat-salary',
      })
    );
    expect(mockFinanceService.addTransaction).not.toHaveBeenCalled();
    expect(mockFinanceService.closeModal).toHaveBeenCalled();
  });

  it('closes the modal when Escape key is pressed', () => {
    const { mockFinanceService } = setup();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(mockFinanceService.closeModal).toHaveBeenCalled();
  });
});
