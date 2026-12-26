export type DailyAllowanceStatus = 'empty' | 'fresh' | 'on-track' | 'over';

export interface DailyAllowance {
  status: DailyAllowanceStatus;
  daysRemaining: number;
  rangeLabel: string;
  dailyQuota: number;
  remainingToday: number;
  excessToday: number;
  nextDaysQuota: number | null;
  usedPercent: number;
}

const round2 = (n: number): number => Math.round((n + Number.EPSILON) * 100) / 100;

/**
 * Calcula cuánto dinero se puede gastar al día hasta fin de mes
 * respecto al patrimonio total disponible, descontando en vivo lo gastado hoy.
 * Replica la lógica exacta de `/diario` en omnivault-telegram-bot.
 */
export function calculateDailyAllowance(
  totalNetWorth: number,
  spentToday: number,
  referenceDate: Date = new Date()
): DailyAllowance {
  const year = referenceDate.getFullYear();
  const month = referenceDate.getMonth() + 1;
  const day = referenceDate.getDate();
  const lastDay = new Date(year, month, 0).getDate();
  const daysRemaining = lastDay - day + 1; // Incluye hoy

  const mm = String(month).padStart(2, '0');
  const dd = String(day).padStart(2, '0');
  const lastDd = String(lastDay).padStart(2, '0');
  const rangeLabel = `${dd}/${mm} al ${lastDd}/${mm}`;

  const safeSpent = Math.max(0, round2(spentToday));
  const safeNetWorth = round2(totalNetWorth);

  if (safeNetWorth <= 0) {
    return {
      status: 'empty',
      daysRemaining,
      rangeLabel,
      dailyQuota: 0,
      remainingToday: 0,
      excessToday: 0,
      nextDaysQuota: null,
      usedPercent: 100,
    };
  }

  const startOfDayNetWorth = round2(safeNetWorth + safeSpent);
  const dailyQuota = round2(startOfDayNetWorth / daysRemaining);
  const remainingToday = round2(dailyQuota - safeSpent);
  const nextDaysQuota = daysRemaining > 1 ? round2(safeNetWorth / (daysRemaining - 1)) : null;
  const usedPercent = dailyQuota > 0 ? Math.min(100, Math.round((safeSpent / dailyQuota) * 100)) : 0;

  if (safeSpent === 0) {
    return {
      status: 'fresh',
      daysRemaining,
      rangeLabel,
      dailyQuota,
      remainingToday: dailyQuota,
      excessToday: 0,
      nextDaysQuota,
      usedPercent: 0,
    };
  }

  if (remainingToday >= 0) {
    return {
      status: 'on-track',
      daysRemaining,
      rangeLabel,
      dailyQuota,
      remainingToday,
      excessToday: 0,
      nextDaysQuota,
      usedPercent,
    };
  }

  return {
    status: 'over',
    daysRemaining,
    rangeLabel,
    dailyQuota,
    remainingToday: 0,
    excessToday: round2(Math.abs(remainingToday)),
    nextDaysQuota,
    usedPercent: 100,
  };
}
