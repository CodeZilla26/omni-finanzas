export interface TransitFareConfig {
  regularFare?: number | null;
  holidayFare?: number | null;
}

export interface TransitFareResult {
  amount: number;
  reason: string;
  isHolidayRate: boolean;
}

// Feriados nacionales fijos de Perú (mes-día)
const FIXED_PERU_HOLIDAYS = new Set([
  '1-1', '5-1', '6-7', '6-29', '7-23', '7-28', '7-29',
  '8-6', '8-30', '10-8', '11-1', '12-8', '12-9', '12-25',
]);

/**
 * Calcula la tarifa de tarjeta de transporte (Lun–Sáb vs. Domingo/Feriado).
 * Fuente única de verdad compartida entre la UI y la capa Firestore.
 */
export function calculateTransitFare(
  config: TransitFareConfig,
  dateIso?: string,
  forceHoliday: boolean | null = null
): TransitFareResult {
  const regular = config.regularFare != null ? Number(config.regularFare) : 0.75;
  const holiday = config.holidayFare != null ? Number(config.holidayFare) : 1.5;

  let year: number;
  let month: number;
  let day: number;
  if (dateIso && /^\d{4}-\d{2}-\d{2}$/.test(dateIso)) {
    [year, month, day] = dateIso.split('-').map(Number);
  } else {
    const now = new Date();
    year = now.getFullYear();
    month = now.getMonth() + 1;
    day = now.getDate();
  }

  const localDate = new Date(year, month - 1, day);
  const isSunday = localDate.getDay() === 0;
  const isCalendarHoliday = FIXED_PERU_HOLIDAYS.has(`${month}-${day}`);

  let isHolidayRate: boolean;
  let reason: string;
  if (forceHoliday === true) {
    isHolidayRate = true;
    reason = isSunday ? 'Domingo / Feriado' : 'Feriado';
  } else if (forceHoliday === false) {
    isHolidayRate = isSunday;
    reason = isSunday ? 'Domingo' : 'Lun-Sáb';
  } else {
    isHolidayRate = isSunday || isCalendarHoliday;
    if (isSunday && isCalendarHoliday) reason = 'Domingo y Feriado';
    else if (isSunday) reason = 'Domingo';
    else if (isCalendarHoliday) reason = 'Feriado';
    else reason = 'Lun-Sáb';
  }

  return {
    amount: isHolidayRate ? holiday : regular,
    reason,
    isHolidayRate,
  };
}
