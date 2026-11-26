const minutes = cell => typeof cell?.value === 'number' && Number.isFinite(cell.value) ? Math.round(cell.value * 1440) : null
const time = cell => minutes(cell) === null ? null : `${String(Math.floor(minutes(cell) / 60) % 24).padStart(2, '0')}:${String(minutes(cell) % 60).padStart(2, '0')}`

/** Mathematical comparison against source daily allowances; never an entitlement or payroll. */
export function buildPilotCase(input) {
  const days = []
  for (const sheet of input.sheets) {
    for (const [address, cell] of Object.entries(sheet.cells)) {
      if (!/^A\d+$/.test(address) || typeof cell.value !== 'number' || cell.value < 40000 || cell.value > 60000) continue
      const row = address.slice(1), c = col => sheet.cells[`${col}${row}`]
      if (!c('K') && !c('E')) continue
      const date = new Date(Date.UTC(1899, 11, 30) + Math.round(cell.value) * 86400000).toISOString().slice(0, 10)
      const blocks = [['E', 'F'], ['H', 'I']]
      const flags = []
      const blockMinutes = blocks.map(([a, b]) => {
        const from = minutes(c(a)), to = minutes(c(b))
        if ((from === null) !== (to === null)) { flags.push('Bloque incompleto'); return null }
        return from === null ? null : (to - from + 1440) % 1440
      })
      const hasPunch = blocks.flat().some(col => minutes(c(col)) !== null && minutes(c(col)) !== 0)
      const workedMinutes = minutes(c('K'))
      const allowanceMinutes = minutes(c('L'))
      const excelExtraMinutes = minutes(c('P'))
      const referenceExtraMinutes = hasPunch && workedMinutes !== null && allowanceMinutes !== null ? Math.max(0, workedMinutes - allowanceMinutes) : null
      const differenceMinutes = referenceExtraMinutes === null || excelExtraMinutes === null ? null : referenceExtraMinutes - excelExtraMinutes
      if (differenceMinutes) flags.push('Diferencia de fórmula')
      if (hasPunch && !blockMinutes[0] && blockMinutes[1]) flags.push('Pausa sin documentar')
      if (blocks.flat().some(col => c(col)?.formula && c(col)?.value === null) || c('K')?.value === null || c('P')?.value === null) flags.push('Fórmula sin valor guardado')
      days.push({ id: `${sheet.sourceId}-${sheet.name}-${row}`, date, month: date.slice(0, 7), sheet: sheet.name, sourceId: sheet.sourceId, sourceRef: `${sheet.name}!A${row}:P${row}`, hasPunch, dayType: c('D')?.value ?? 'Sin clasificar', arrival: time(c('E')), lunchOut: time(c('F')), lunchIn: time(c('H')), departure: time(c('I')), workedMinutes, allowanceMinutes, excelExtraMinutes, referenceExtraMinutes, differenceMinutes, excelDayMinutes: minutes(c('M')), excelNightMinutes: minutes(c('N')), excelRestMinutes: minutes(c('O')), flags: [...new Set(flags)], formulas: Object.fromEntries(Object.entries(sheet.cells).filter(([key, value]) => key.replace(/[A-Z]/g, '') === row && value.formula).map(([key, value]) => [key, value.formula])) })
    }
  }
  const argumentsFromSource = (input.documents ?? []).flatMap(document => {
    const technical = document.paragraphs.findIndex(text => /ANÁLISIS TÉCNICO/.test(text))
    if (technical < 0) return []
    const end = document.paragraphs.findIndex((text, index) => index > technical && /^II\./.test(text.trim()))
    return document.paragraphs.slice(technical, end < 0 ? undefined : end).flatMap((text, index) =>
      /corte|cómputo|cuantitativo|antes de las|subregistro/i.test(text) && !/incapaci|\bEPS\b|\bARL\b|\bSST\b/i.test(text)
        ? [{ sourceId: document.sourceId, paragraph: technical + index + 1, text }] : [])
  })
  return { name: input.name, sources: input.sources, days: days.sort((a, b) => a.date.localeCompare(b.date)), argumentsFromSource, payroll: { salaryCop: null, paidCop: null }, importedAt: new Date().toISOString(), method: 'daily-source-v1' }
}
