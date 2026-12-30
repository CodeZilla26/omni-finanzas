import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';
import { AccountWithBalance } from '../../models/finance.models';
import { FinanceService } from '../../services/finance.service';
import { AccountsViewComponent } from './accounts-view.component';

describe('AccountsViewComponent', () => {
  const mockAccounts: AccountWithBalance[] = [
    {
      id: 'uuid-1',
      name: 'BCP Debito',
      type: 'bank',
      color: '#38bdf8',
      icon: 'bank',
      initialBalance: 100,
      currentBalance: 100,
      transactionCount: 0,
    },
    {
      id: 'uuid-2',
      name: 'Efectivo (Billetera)',
      type: 'cash',
      color: '#10b981',
      icon: 'cash',
      initialBalance: 50,
      currentBalance: 25,
      transactionCount: 2,
    },
  ];

  function setup() {
    const mockFinanceService = {
      currency: signal('S/.'),
      accountsWithBalance: signal<AccountWithBalance[]>(mockAccounts),
      apiError: signal<string | null>(null),
      addAccount: vi.fn().mockResolvedValue({ ok: true }),
      updateAccount: vi.fn().mockResolvedValue({ ok: true }),
      deleteAccount: vi.fn().mockResolvedValue({ ok: true }),
      archiveAccount: vi.fn().mockResolvedValue({ ok: true }),
      openTransferModal: vi.fn(),
    };

    TestBed.configureTestingModule({
      imports: [AccountsViewComponent],
      providers: [{ provide: FinanceService, useValue: mockFinanceService }],
    });

    const fixture = TestBed.createComponent(AccountsViewComponent);
    fixture.detectChanges();
    return { fixture, component: fixture.componentInstance, mockFinanceService };
  }

  it('opens the Edit Account modal with prefilled fields, closes on Escape, and saves via PATCH', async () => {
    const { fixture, component, mockFinanceService } = setup();
    const editBtn = fixture.nativeElement.querySelector(
      'button[aria-label="Editar cuenta BCP Debito"]'
    ) as HTMLButtonElement;
    expect(editBtn).toBeTruthy();

    editBtn.click();
    fixture.detectChanges();

    const modalTitle = fixture.nativeElement.querySelector('.dark-modal-card h3') as HTMLElement;
    expect(modalTitle?.textContent?.trim()).toBe('Editar cuenta');
    expect(component.form.name).toBe('BCP Debito');
    expect(component.form.initialBalance).toBe(100);

    // Escape closes modal
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    fixture.detectChanges();
    expect(component.isAccountModalOpen()).toBe(false);

    // Reopen and save
    editBtn.click();
    fixture.detectChanges();
    component.form.name = 'BCP Editada';
    component.form.initialBalance = 250;
    await component.submitAccountForm();
    fixture.detectChanges();

    expect(mockFinanceService.updateAccount).toHaveBeenCalledWith('uuid-1', {
      name: 'BCP Editada',
      type: 'bank',
      initialBalance: 250,
      color: '#38bdf8',
    });
    expect(component.isAccountModalOpen()).toBe(false);
  });

  it('opens the Delete Account modal for account without transactions and calls DELETE', async () => {
    const { fixture, component, mockFinanceService } = setup();
    const delBtn = fixture.nativeElement.querySelector(
      'button[aria-label="Eliminar cuenta BCP Debito"]'
    ) as HTMLButtonElement;
    expect(delBtn).toBeTruthy();

    delBtn.click();
    fixture.detectChanges();

    const modalTitle = fixture.nativeElement.querySelector('.dark-modal-card h3') as HTMLElement;
    expect(modalTitle?.textContent?.trim()).toBe('Eliminar cuenta');

    await component.confirmDeleteAccount();
    fixture.detectChanges();

    expect(mockFinanceService.deleteAccount).toHaveBeenCalledWith('uuid-1');
    expect(component.deletingAccount()).toBeNull();
  });

  it('offers Archive/Deactivate when account has transactions and calls archiveAccount', async () => {
    const { fixture, component, mockFinanceService } = setup();
    const delBtn = fixture.nativeElement.querySelector(
      'button[aria-label="Eliminar cuenta Efectivo (Billetera)"]'
    ) as HTMLButtonElement;
    expect(delBtn).toBeTruthy();

    delBtn.click();
    fixture.detectChanges();

    const modalTitle = fixture.nativeElement.querySelector('.dark-modal-card h3') as HTMLElement;
    expect(modalTitle?.textContent?.trim()).toBe('Desactivar cuenta con historial');

    await component.confirmArchiveAccount();
    fixture.detectChanges();

    expect(mockFinanceService.archiveAccount).toHaveBeenCalledWith('uuid-2');
    expect(component.deletingAccount()).toBeNull();
  });

  it('submits excludeFromDailyBudget when toggled and displays excluded badge on account cards', async () => {
    const { fixture, component, mockFinanceService } = setup();

    component.openAddAccountModal();
    component.form.name = 'Ahorros USD';
    component.form.type = 'savings';
    component.form.initialBalance = 500;
    component.form.excludeFromDailyBudget = true;
    await component.submitAccountForm();

    expect(mockFinanceService.addAccount).toHaveBeenCalledWith({
      name: 'Ahorros USD',
      type: 'savings',
      initialBalance: 500,
      color: '#38bdf8',
      excludeFromDailyBudget: true,
    });

    mockFinanceService.accountsWithBalance.set([
      { ...mockAccounts[0], excludeFromDailyBudget: true },
      mockAccounts[1],
    ]);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.acc-excluded-strip')?.textContent).toContain(
      'Excluida del gasto diario'
    );
  });
});
