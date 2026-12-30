import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { AccountWithBalance, Transaction } from '../../models/finance.models';
import { FinanceService } from '../../services/finance.service';
import { calculateDailyAllowance } from '../../utils/daily-budget.utils';
import { getLocalCurrentMonthIso, getLocalTodayIso } from '../../utils/date.utils';
import { IconComponent } from '../icon/icon.component';

@Component({
  selector: 'app-today-view',
  imports: [DecimalPipe, FormsModule, IconComponent],
  templateUrl: './today-view.component.html',
  styleUrl: './today-view.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TodayViewComponent {
  private financeService = inject(FinanceService);
  private router = inject(Router);
  private destroyRef = inject(DestroyRef);
  private feedbackTimer: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    this.destroyRef.onDestroy(() => {
      if (this.feedbackTimer) clearTimeout(this.feedbackTimer);
    });
  }

  private showTransitFeedback(message: string): void {
    if (this.feedbackTimer) clearTimeout(this.feedbackTimer);
    this.transitFeedback.set(message);
    this.feedbackTimer = setTimeout(() => {
      this.transitFeedback.set('');
      this.feedbackTimer = null;
    }, 3500);
  }

  readonly currency = this.financeService.currency;
  readonly summary = this.financeService.financialSummary;
  readonly accounts = this.financeService.accountsWithBalance;
  readonly transitCards = this.financeService.transitCards;
  readonly categoryMap = this.financeService.categoryMap;
  readonly transactions = this.financeService.transactions;

  // Quick Transit Card state (Tren)
  readonly transitHolidayOverride = signal<boolean | null>(null);
  readonly isTransitBusy = signal<boolean>(false);
  readonly transitFeedback = signal<string>('');
  readonly rechargeCardId = signal<string | null>(null);
  rechargeAmount: number | null = 10;
  readonly quickRechargeAmounts = [5, 10, 20];

  readonly greeting = (() => {
    const hour = new Date().getHours();
    if (hour < 12) return 'Buenos días';
    if (hour < 19) return 'Buenas tardes';
    return 'Buenas noches';
  })();

  readonly formattedTodayDate = (() => {
    const formatted = new Intl.DateTimeFormat('es-PE', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
    }).format(new Date());
    return formatted.charAt(0).toUpperCase() + formatted.slice(1);
  })();

  readonly todayStats = computed(() => {
    const today = getLocalTodayIso();
    let spent = 0;
    let count = 0;
    for (const tx of this.transactions()) {
      if (tx.date === today) {
        count++;
        if (tx.type === 'expense') {
          spent += tx.amount;
        }
      }
    }
    return { spent, count };
  });

  readonly dailyBudgetScope = computed(() => {
    const accounts = this.accounts();
    const includedIds = new Set<string>();
    let excludedCount = 0;
    let availableBalance = 0;

    for (const acc of accounts) {
      if (acc.excludeFromDailyBudget) {
        excludedCount++;
      } else {
        includedIds.add(acc.id);
        availableBalance += acc.currentBalance;
      }
    }

    let spentToday = 0;
    if (excludedCount === 0) {
      spentToday = this.todayStats().spent;
    } else if (includedIds.size > 0) {
      const today = getLocalTodayIso();
      for (const tx of this.transactions()) {
        if (tx.date === today && tx.type === 'expense' && includedIds.has(tx.accountId)) {
          spentToday += tx.amount;
        }
      }
    }

    return {
      excludedCount,
      allExcluded: accounts.length > 0 && includedIds.size === 0,
      availableBalance,
      spentToday,
    };
  });

  readonly dailyAllowance = computed(() => {
    const scope = this.dailyBudgetScope();
    return calculateDailyAllowance(scope.availableBalance, scope.spentToday);
  });

  readonly monthStats = computed(() => {
    const currentMonth = getLocalCurrentMonthIso();
    let income = 0;
    let expense = 0;
    const byCat = new Map<string, { name: string; color: string; total: number }>();

    for (const tx of this.transactions()) {
      if (!tx.date.startsWith(currentMonth)) continue;
      if (tx.type === 'income') {
        income += tx.amount;
      } else if (tx.type === 'expense') {
        expense += tx.amount;
        const cat = this.categoryMap().get(tx.categoryId);
        const current = byCat.get(tx.categoryId) || {
          name: tx.categoryName,
          color: cat?.color || '#d4a373',
          total: 0,
        };
        current.total += tx.amount;
        byCat.set(tx.categoryId, current);
      }
    }

    const topCategories = Array.from(byCat.values())
      .sort((a, b) => b.total - a.total)
      .slice(0, 3)
      .map((item) => ({
        ...item,
        percentage: expense > 0 ? Math.round((item.total / expense) * 100) : 0,
      }));

    return {
      income,
      expense,
      topCategories,
    };
  });

  readonly recentTransactions = computed<Transaction[]>(() => this.transactions().slice(0, 5));

  openRegister(): void {
    this.financeService.openModal();
  }

  goToView(view: 'transactions' | 'accounts'): void {
    void this.router.navigate([view === 'transactions' ? '/historial' : '/cuentas']);
  }

  getTransitFareInfo(card: AccountWithBalance) {
    return this.financeService.calculateTransitFare(card, getLocalTodayIso(), this.transitHolidayOverride());
  }

  getEstimatedTripsLeft(card: AccountWithBalance): number {
    const fare = card.regularFare || 0.75;
    if (card.currentBalance <= 0 || fare <= 0) return 0;
    return Math.floor(card.currentBalance / fare);
  }

  toggleTransitHoliday(card: AccountWithBalance): void {
    const current = this.getTransitFareInfo(card).isHolidayRate;
    this.transitHolidayOverride.set(!current);
  }

  async logQuickTransitTrip(card: AccountWithBalance, trips: number = 1): Promise<void> {
    this.isTransitBusy.set(true);
    this.transitFeedback.set('');
    const fareInfo = this.getTransitFareInfo(card);
    const res = await this.financeService.registerTransitTrip(card.id, {
      date: getLocalTodayIso(),
      isHoliday: this.transitHolidayOverride(),
      trips,
    });
    this.isTransitBusy.set(false);
    if (res.ok) {
      const total = (fareInfo.amount * trips).toFixed(2);
      this.showTransitFeedback(
        `✓ ${trips === 1 ? '1 viaje' : trips + ' viajes'} registrado (-${this.currency()} ${total})`
      );
    } else {
      this.transitFeedback.set(res.error || 'No se pudo registrar el pasaje.');
    }
  }

  toggleQuickRecharge(cardId: string): void {
    if (this.rechargeCardId() === cardId) {
      this.rechargeCardId.set(null);
    } else {
      this.rechargeCardId.set(cardId);
      this.rechargeAmount = 10;
      this.transitFeedback.set('');
    }
  }

  async submitQuickRecharge(card: AccountWithBalance, presetAmount?: number): Promise<void> {
    const amt = presetAmount ?? this.rechargeAmount;
    if (!amt || amt <= 0) return;
    this.isTransitBusy.set(true);
    this.transitFeedback.set('');
    const res = await this.financeService.rechargeTransitCard(card.id, {
      amount: amt,
      date: getLocalTodayIso(),
    });
    this.isTransitBusy.set(false);
    if (res.ok) {
      this.rechargeCardId.set(null);
      this.showTransitFeedback(`✓ Recargado +${this.currency()} ${amt.toFixed(2)} desde Efectivo`);
    } else {
      this.transitFeedback.set(res.error || 'No se pudo recargar desde Efectivo.');
    }
  }
}
