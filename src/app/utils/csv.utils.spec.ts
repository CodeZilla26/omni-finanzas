import { describe, expect, it } from 'vitest';
import { Transaction } from '../models/finance.models';
import { buildTransactionsCsv, sanitizeCsvCell } from './csv.utils';

describe('csv.utils', () => {
  it('escapes quotes and protects against CSV formula injection', () => {
    expect(sanitizeCsvCell('Café "Especial"')).toBe('"Café ""Especial"""');
    expect(sanitizeCsvCell('=SUM(A1:A10)')).toBe('"\'=SUM(A1:A10)"');
    expect(sanitizeCsvCell('+1234')).toBe('"\'+1234"');
  });

  it('prefixes UTF-8 BOM and formats transactions cleanly', () => {
    const txs: Transaction[] = [
      {
        id: 'tx-1',
        type: 'expense',
        description: 'Alimentación "Plaza"',
        amount: 42.5,
        date: '2026-12-26',
        accountId: 'a-1',
        accountName: 'Efectivo',
        isCash: true,
        categoryId: 'c-1',
        categoryName: 'Alimentación',
        notes: '=CMD()',
        createdAt: '2026-12-26T10:00:00Z',
      },
    ];

    const csv = buildTransactionsCsv(txs);
    expect(csv.startsWith('\uFEFF')).toBe(true);
    expect(csv).toContain('"Alimentación ""Plaza"""');
    expect(csv).toContain('42.50');
    expect(csv).toContain('"\'=CMD()"');
  });
});
