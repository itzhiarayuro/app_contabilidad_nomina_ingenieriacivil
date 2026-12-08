export function toSeconds(value: unknown): number | null
export function toMinutes(value: unknown): number | null
export function recalculateDays(input: unknown[], policy?: Record<string, unknown>): unknown[]
export function settlementComparison(input: { salaryCop: number; transportCop?: number; days: number; previous?: Record<string, number> }, rules?: Record<string, number>): Array<{ key: string; label: string; previousCop: number | null; calculatedCop: number; differenceCop: number | null; formula: string; review: string }>
export function priceWorkDays(days: unknown[], salaryVersions: unknown[], options?: { policies?: unknown[] }): { rows: Record<string, unknown>[]; totalCop: number | null; version: string }
export function summarizeExtras(days: unknown[], valuation?: { rows?: Record<string, unknown>[]; totalCop?: number | null } | null): {
  byWeek: Array<{ key: string; daysCount: number; pending: boolean; workedSeconds: number; totalExtraSeconds: number; totalCop: number | null; byKey: Record<string, { key: string; label: string; seconds: number; cop: number | null; pending: boolean }> }>
  byMonth: Array<{ key: string; daysCount: number; pending: boolean; workedSeconds: number; totalExtraSeconds: number; totalCop: number | null; byKey: Record<string, { key: string; label: string; seconds: number; cop: number | null; pending: boolean }> }>
  breakdown: Array<{ key: string; label: string; seconds: number; cop: number | null; pending: boolean }>
  totals: { key: string; daysCount: number; pending: boolean; workedSeconds: number; totalExtraSeconds: number; totalCop: number | null; byKey: Record<string, { key: string; label: string; seconds: number; cop: number | null; pending: boolean }> }
  restOrdinaryMode: 'additional' | 'total'
}
