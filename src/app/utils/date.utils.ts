/**
 * Retorna la fecha local en formato ISO YYYY-MM-DD (sin desfase UTC).
 */
export function getLocalTodayIso(reference: Date = new Date()): string {
  const year = reference.getFullYear();
  const month = String(reference.getMonth() + 1).padStart(2, '0');
  const day = String(reference.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Retorna el mes local actual en formato YYYY-MM.
 */
export function getLocalCurrentMonthIso(reference: Date = new Date()): string {
  return getLocalTodayIso(reference).slice(0, 7);
}
