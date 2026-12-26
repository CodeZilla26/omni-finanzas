import { describe, expect, it } from 'vitest';
import { calculateDailyAllowance } from './daily-budget.utils';

describe('daily-budget.utils (Gasto Diario hasta Fin de Mes)', () => {
  it('computes fresh daily quota when nothing was spent today', () => {
    // 26 Dec -> 31 Dec = 6 days remaining (includes today)
    const ref = new Date(2026, 11, 26);
    const res = calculateDailyAllowance(600, 0, ref);

    expect(res.status).toBe('fresh');
    expect(res.daysRemaining).toBe(6);
    expect(res.rangeLabel).toBe('26/12 al 31/12');
    expect(res.dailyQuota).toBe(100);
    expect(res.remainingToday).toBe(100);
    expect(res.nextDaysQuota).toBe(120);
    expect(res.usedPercent).toBe(0);
  });

  it('subtracts today spend live and recalculates tomorrow quota when on-track', () => {
    const ref = new Date(2026, 11, 26); // 6 days remaining
    // Started day with 600, spent 40 today -> net worth now 560
    const res = calculateDailyAllowance(560, 40, ref);

    expect(res.status).toBe('on-track');
    expect(res.dailyQuota).toBe(100);
    expect(res.remainingToday).toBe(60);
    expect(res.excessToday).toBe(0);
    expect(res.nextDaysQuota).toBe(112); // 560 / 5
    expect(res.usedPercent).toBe(40);
  });

  it('reports excess and new quota from tomorrow when exceeding today quota', () => {
    const ref = new Date(2026, 11, 26); // 6 days remaining
    // Started day with 600 (quota 100), spent 150 -> net worth now 450
    const res = calculateDailyAllowance(450, 150, ref);

    expect(res.status).toBe('over');
    expect(res.dailyQuota).toBe(100);
    expect(res.remainingToday).toBe(0);
    expect(res.excessToday).toBe(50);
    expect(res.nextDaysQuota).toBe(90); // 450 / 5
    expect(res.usedPercent).toBe(100);
  });

  it('handles last day of month (no tomorrow quota) and zero balance', () => {
    const lastDay = new Date(2026, 11, 31);
    const resLast = calculateDailyAllowance(80, 20, lastDay);
    expect(resLast.daysRemaining).toBe(1);
    expect(resLast.dailyQuota).toBe(100);
    expect(resLast.remainingToday).toBe(80);
    expect(resLast.nextDaysQuota).toBeNull();

    const resEmpty = calculateDailyAllowance(0, 10, lastDay);
    expect(resEmpty.status).toBe('empty');
    expect(resEmpty.dailyQuota).toBe(0);
  });
});
