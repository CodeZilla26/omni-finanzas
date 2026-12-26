import { describe, expect, it } from 'vitest';
import { calculateTransitFare } from './transit.utils';

describe('transit.utils', () => {
  const tren = { regularFare: 0.75, holidayFare: 1.5 };

  it('applies regular fare on Monday–Saturday and holiday fare on Sunday or Peru holidays', () => {
    expect(calculateTransitFare(tren, '2026-12-23')).toEqual({
      amount: 0.75,
      reason: 'Lun-Sáb',
      isHolidayRate: false,
    });
    expect(calculateTransitFare(tren, '2026-12-26')).toEqual({
      amount: 0.75,
      reason: 'Lun-Sáb',
      isHolidayRate: false,
    });
    expect(calculateTransitFare(tren, '2026-12-27')).toEqual({
      amount: 1.5,
      reason: 'Domingo',
      isHolidayRate: true,
    });
    expect(calculateTransitFare(tren, '2026-12-25')).toEqual({
      amount: 1.5,
      reason: 'Feriado',
      isHolidayRate: true,
    });
  });

  it('respects manual holiday override', () => {
    expect(calculateTransitFare(tren, '2026-04-02', true)).toEqual({
      amount: 1.5,
      reason: 'Feriado',
      isHolidayRate: true,
    });
    expect(calculateTransitFare(tren, '2026-12-25', false)).toEqual({
      amount: 0.75,
      reason: 'Lun-Sáb',
      isHolidayRate: false,
    });
  });
});
