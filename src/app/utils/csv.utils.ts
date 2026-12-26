import { Transaction } from '../models/finance.models';
import { getLocalTodayIso } from './date.utils';

const FORMULA_PREFIX = /^[=+\-@\t\r]/;

/**
 * Escapa comillas dobles y neutraliza CSV Formula Injection (Excel/Sheets).
 */
export function sanitizeCsvCell(value: string | number | undefined | null): string {
  if (value === null || value === undefined) return '""';
  let str = String(value).replace(/\r?\n/g, ' ');
  if (typeof value === 'string' && FORMULA_PREFIX.test(str)) {
    str = `'${str}`;
  }
  return `"${str.replace(/"/g, '""')}"`;
}

/**
 * Construye el contenido CSV con BOM UTF-8 (\uFEFF) para tildes correctas en Excel Windows.
 */
export function buildTransactionsCsv(transactions: Transaction[]): string {
  const headers = [
    'ID',
    'Tipo',
    'Fecha',
    'Descripcion',
    'Monto',
    'Cuenta_Origen',
    'Cuenta_Destino',
    'Efectivo',
    'Categoria',
    'Notas',
  ];

  const rows = transactions.map((t) => [
    sanitizeCsvCell(t.id),
    sanitizeCsvCell(t.type),
    sanitizeCsvCell(t.date),
    sanitizeCsvCell(t.description),
    t.amount.toFixed(2),
    sanitizeCsvCell(t.accountName),
    sanitizeCsvCell(t.toAccountName || ''),
    t.isCash ? 'SI' : 'NO',
    sanitizeCsvCell(t.categoryName),
    sanitizeCsvCell(t.notes || ''),
  ]);

  return '\uFEFF' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
}

/**
 * Descarga el historial como CSV con fecha local y libera el ObjectURL en memoria.
 */
export function exportTransactionsToCsv(transactions: Transaction[]): void {
  const csvContent = buildTransactionsCsv(transactions);
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.setAttribute('href', url);
  link.setAttribute('download', `omniwallet_backup_${getLocalTodayIso()}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 0);
}
