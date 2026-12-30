import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { describe, expect, it, vi } from 'vitest';
import { routes } from '../../app.routes';
import {
  AccountWithBalance,
  Category,
  FinancialSummary,
  Transaction,
} from '../../models/finance.models';
import { FinanceService } from '../../services/finance.service';
import { getLocalTodayIso } from '../../utils/date.utils';
import { TodayViewComponent } from './today-view.component';

describe('TodayViewComponent (OmniWallet Hoy)', () => {
  const todayIso = getLocalTodayIso();

  const mockCategories: Category[] = [
    {
      id: 'cat-food',
      name: 'Alimentación',
      type: 'expense',
      icon: 'shopping-cart',
      color: '#d4a373',
      bgColor: 'rgba(212,163,115,0.14)',
    },
  ];

  const mockAccounts: AccountWithBalance[] = [
    {
      id: 'acc-1',
      name: 'Scotiabank',
      type: 'bank',
      color: '#7aa7c7',
      icon: 'bank',
      initialBalance: 1000,
      currentBalance: 940,
      transactionCount: 1,
    },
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
      currentBalance: 9.25,
      transactionCount: 1,
    },
  ];

  const mockTransactions: Transaction[] = Array.from({ length: 7 }, (_, i) => ({
    id: `tx-${i + 1}`,
    type: 'expense' as const,
    description: `Gasto #${i + 1}`,
    amount: 10,
    date: i === 0 ? todayIso : '2026-12-01',
    accountId: 'acc-1',
    accountName: 'Scotiabank',
    isCash: false,
    categoryId: 'cat-food',
    categoryName: 'Alimentación',
    createdAt: `2026-12-0${Math.min(i + 1, 9)}T10:00:00Z`,
  }));

  function setup() {
    const mockFinanceService = {
      currency: signal('S/.'),
      financialSummary: signal<FinancialSummary>({
        totalNetWorth: 940,
        cashBalance: 40,
        bankBalance: 900,
      }),
      accountsWithBalance: signal<AccountWithBalance[]>(mockAccounts),
      transitCards: signal<AccountWithBalance[]>([mockAccounts[1]]),
      categories: signal<Category[]>(mockCategories),
      categoryMap: signal<ReadonlyMap<string, Category>>(
        new Map(mockCategories.map((c) => [c.id, c]))
      ),
      transactions: signal<Transaction[]>(mockTransactions),
      openModal: vi.fn(),
      calculateTransitFare: vi.fn((_acc, _date, forceHoliday) => ({
        amount: forceHoliday ? 1.5 : 0.75,
        reason: forceHoliday ? 'Feriado' : 'Lun-Sáb',
        isHolidayRate: Boolean(forceHoliday),
        isCalendarHoliday: false,
        isSunday: false,
      })),
      registerTransitTrip: vi.fn().mockResolvedValue({ ok: true }),
      rechargeTransitCard: vi.fn().mockResolvedValue({ ok: true }),
    };

    TestBed.configureTestingModule({
      imports: [TodayViewComponent],
      providers: [
        provideRouter(routes),
        { provide: FinanceService, useValue: mockFinanceService },
      ],
    });

    const fixture = TestBed.createComponent(TodayViewComponent);
    fixture.detectChanges();
    return { fixture, component: fixture.componentInstance, mockFinanceService };
  }

  it('displays available balance, compact accounts in hero, today spend, and caps recent activity to 5 items', () => {
    const { fixture, component } = setup();
    const el = fixture.nativeElement as HTMLElement;

    expect(el.querySelector('.hero-amount')?.textContent).toContain('940.00');
    expect(el.querySelectorAll('.hero-acc-chip').length).toBe(2);
    expect(el.querySelector('.accounts-overview-card')).toBeNull();
    expect(el.querySelector('.daily-allowance-box')?.textContent).toContain('Gasto diario hasta fin de mes');
    expect(component.dailyAllowance().daysRemaining).toBeGreaterThanOrEqual(1);
    expect(component.todayStats().spent).toBe(10);
    expect(component.todayStats().count).toBe(1);
    expect(el.textContent).not.toContain('Despensa');

    expect(component.recentTransactions().length).toBe(5);
    expect(el.querySelectorAll('.recent-row').length).toBe(5);
  });

  it('shows Tren transit card strip, logs 1-click trip and recharges from Efectivo', async () => {
    const { fixture, component, mockFinanceService } = setup();

    const tripBtn = fixture.nativeElement.querySelector('button[aria-label="Registrar 1 viaje en Tren"]') as HTMLButtonElement;
    expect(tripBtn).toBeTruthy();

    await component.logQuickTransitTrip(mockAccounts[1], 1);
    expect(mockFinanceService.registerTransitTrip).toHaveBeenCalledWith(
      'acc-tren',
      expect.objectContaining({ trips: 1 })
    );

    await component.submitQuickRecharge(mockAccounts[1], 10);
    expect(mockFinanceService.rechargeTransitCard).toHaveBeenCalledWith(
      'acc-tren',
      expect.objectContaining({ amount: 10 })
    );
  });

  it('excludes accounts marked excludeFromDailyBudget from daily allowance balance and spend', () => {
    const { fixture, component, mockFinanceService } = setup();

    mockFinanceService.accountsWithBalance.set([
      mockAccounts[0], // Scotiabank: 940 (included)
      {
        ...mockAccounts[1],
        id: 'acc-savings',
        name: 'Ahorros',
        isTransitCard: false,
        currentBalance: 5000,
        excludeFromDailyBudget: true,
      },
    ]);
    mockFinanceService.transactions.set([
      mockTransactions[0], // 10 today on acc-1 (included)
      {
        ...mockTransactions[0],
        id: 'tx-savings-today',
        amount: 200,
        accountId: 'acc-savings',
        accountName: 'Ahorros',
      },
    ]);
    fixture.detectChanges();

    expect(component.dailyBudgetScope()).toEqual({
      excludedCount: 1,
      allExcluded: false,
      availableBalance: 940,
      spentToday: 10,
    });
    expect(fixture.nativeElement.querySelector('.daily-excluded-note')?.textContent).toContain(
      'Sin contar 1 cuenta excluida'
    );

    mockFinanceService.accountsWithBalance.set([
      { ...mockAccounts[0], excludeFromDailyBudget: true },
    ]);
    fixture.detectChanges();

    expect(component.dailyBudgetScope().allExcluded).toBe(true);
    expect(fixture.nativeElement.querySelector('.daily-excluded-all')?.textContent).toContain(
      'Todas tus cuentas están excluidas del gasto diario'
    );
  });
});
