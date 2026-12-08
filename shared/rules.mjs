// Migration snapshot of the pre-existing engine. These are not asserted legal rates.
export const baselinePolicy = Object.freeze({ nightStartHour: 19, nightEndHour: 6, yearDays: 360, vacationDivisor: 720, interestPercent: 12, minimumSettlementDays: 1, dueMonthOffset: 2, weekStartsOn: 1, maxIntervalMinutes: 2880 })
export const pendingRules = Object.freeze({ ordinaryNightPercent: null, sundayHolidayPercent: null, legalExtraCapMinutes: null, compensation: null, ibcAndDeductions: null })
export const ruleFields = {
  pendingRules: {
    ordinaryNightPercent: ['Pago', 'Recargo nocturno ordinario', 'Sin tarifa ni implementación de recargo ordinario nocturno. Pendiente de validación legal.', null, null],
    sundayHolidayPercent: ['Pago', 'Dominicales y festivos', 'Hay detección de calendario para alertas, pero no liquidación separada del recargo. Pendiente de validación legal.', null, null],
    legalExtraCapMinutes: ['Horas', 'Tope legal de horas extras', 'No existe un tope laboral configurado. El tope técnico de intervalo no lo sustituye.', null, null],
    compensation: ['Horas', 'Compensatorios', 'Se conservan como evidencia pendiente, sin descuento automático. Regla y minutos por validar.', null, null],
    ibcAndDeductions: ['Liquidación y contabilidad', 'IBC, deducciones, PILA y asientos', 'Sin bases ni reglas implementadas en este corte.', null, null],
  },
  enginePolicy: {
    nightStartHour: ['Horas', 'Inicio de franja nocturna', 'Hora local desde la que el motor identifica minutos nocturnos.', 0, 23],
    nightEndHour: ['Horas', 'Fin de franja nocturna', 'Hora local hasta la que el motor identifica minutos nocturnos.', 0, 23],
    weekStartsOn: ['Horas', 'Inicio de semana', 'Día de agrupación semanal: 0 domingo, 1 lunes, hasta 6 sábado.', 0, 6],
    maxIntervalMinutes: ['Horas', 'Tope técnico de intervalo', 'Límite de validación de un bloque; no es un máximo laboral autorizado.', 1, 10080],
    yearDays: ['Liquidación y contabilidad', 'Base anual de cesantías, prima e intereses', 'Divisor que ya utilizaba la proyección proporcional.', 1, 1000],
    vacationDivisor: ['Liquidación y contabilidad', 'Divisor de vacaciones', 'Salario por días dividido por esta base.', 1, 2000],
    interestPercent: ['Liquidación y contabilidad', 'Interés en proyección', 'Porcentaje usado en la fórmula proporcional de intereses.', 0, 100],
    minimumSettlementDays: ['Liquidación y contabilidad', 'Mínimo técnico de días', 'Mínimo de días aplicado por el motor existente.', 1, 366],
    dueMonthOffset: ['Pago', 'Corte del vencimiento proyectado', 'Fin del mes siguiente al último registro con valor 2. Se conserva el algoritmo existente.', 1, 12],
  },
  laborRule: {
    divisor: ['Pago', 'Divisor del valor hora', 'Salario mensual dividido por esta base. Solo se usa una versión registrada.', 1, 1000],
    extraDayPercent: ['Pago', 'Incremento de extra diurna', 'Factor total 1 + porcentaje/100, por cada minuto extra propuesto.', 0, 1000],
    extraNightPercent: ['Pago', 'Incremento de extra nocturna', 'Factor total 1 + porcentaje/100, por cada minuto extra nocturno propuesto.', 0, 1000],
    holidays: ['Horas', 'Calendario de festivos', 'Fechas explícitas usadas al detectar trabajo sin autorización.', null, null],
  },
}
export function latestRule(versions, key, date = '9999-12-31') {
  return versions.filter(row => row.key === key && row.validFrom <= date).sort((a, b) => b.validFrom.localeCompare(a.validFrom) || String(b.createdAt ?? '').localeCompare(String(a.createdAt ?? '')))[0]
}
export function policyAt(policies, date) {
  const found = latestRule(policies, 'enginePolicy', date)
  if (!found) throw new Error('Política histórica del motor faltante')
  return found.value
}
export function validateRuleValue(key, field, value) {
  const definition = ruleFields[key]?.[field]
  if (!definition) throw new Error('Regla o campo no editable')
  if (field === 'holidays') {
    if (!Array.isArray(value) || value.some(date => typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(Date.parse(date)) || new Date(date).toISOString().slice(0, 10) !== date)) throw new Error('Calendario inválido')
  } else if (!Number.isSafeInteger(value) || value < definition[3] || value > definition[4]) throw new Error('Valor fuera del rango técnico de la regla')
}
export function describeRules(versions, schedules, contracts, date) {
  const rules = []
  for (const [key, definitions] of Object.entries(ruleFields)) {
    const version = latestRule(versions, key, date)
    const latest = latestRule(versions, key)
    for (const [field, [category, name, description]] of Object.entries(definitions)) rules.push({ id: `${key}-${field}`, key, field, category, name, description, value: version?.value[field] ?? null, versionId: latest?.id ?? null, validFrom: version?.validFrom ?? null, state: version?.state === 'Aprobada' ? 'Vigente (aprobación registrada)' : version?.state ?? 'Pendiente de validación legal', actorUid: version?.actorLabel ?? version?.actorUid ?? 'Sin registro', modifiedAt: version?.createdAt ?? null, editable: key !== 'pendingRules', applied: Boolean(key !== 'pendingRules' && version && field in version.value), scheduledVersionId: latest?.validFrom > date ? latest.id : null })
  }
  for (const schedule of schedules) for (const field of ['dailyMinutes', 'weeklyMinutes']) rules.push({ id: `${schedule.id}-${field}`, key: 'schedule', field, category: 'Horas', name: `${field === 'dailyMinutes' ? 'Jornada diaria' : 'Jornada semanal'} · ${schedule.entityId ?? schedule.id}`, description: 'Minutos del horario versionado del contrato. Dato contractual administrado en Horarios. El exceso usa el mayor entre diario acumulado y semanal.', value: schedule[field], validFrom: schedule.validFrom, state: schedule.state ?? 'Pendiente de validación legal', actorUid: schedule.actorUid ?? 'Sin registro', modifiedAt: schedule.createdAt ?? null, editable: false, applied: true })
  for (const key of new Set(versions.filter(row => !ruleFields[row.key] && row.key !== 'brand').map(row => row.key))) {
    const version = latestRule(versions, key, date)
    if (version) rules.push({ id: version.id, key, category: 'Liquidación y contabilidad', name: `Configuración heredada: ${key}`, description: 'Valor versionado conservado. Consulta su origen antes de interpretarlo; no se presume que el motor lo aplique.', value: version.value, validFrom: version.validFrom, state: version.state ?? 'Pendiente de validación legal', actorUid: version.actorUid ?? 'Sin registro', editable: false, applied: false })
  }
  for (const contract of contracts) rules.push({ id: `${contract.id}-mode`, category: 'Pago', name: `Periodo de pago · ${contract.entityId ?? contract.id}`, description: 'Modo guardado en el contrato. No altera el vencimiento de la obligación calculada.', value: contract.mode, validFrom: contract.validFrom, state: 'Dato contractual', actorUid: contract.actorUid ?? 'Sin registro', editable: false, applied: true })
  for (const [category, name, description, value] of [
    ['Horas', 'Jornada ordinaria general', 'Se requiere horario versionado por contrato; no hay jornada universal predeterminada.', null],
    ['Liquidación y contabilidad', 'Base prestacional existente', 'Cesantías y prima usan salario + transporte; vacaciones usa salario. Son proyecciones existentes.', 'Contrato vigente'],
    ['Liquidación y contabilidad', 'Días de liquidación', 'Diferencia de fechas inclusiva, redondeada al día; aplica mínimo técnico configurado.', 'Días calendario inclusivos'],
    ['Liquidación y contabilidad', 'Redondeo monetario', 'Math.round por concepto y para el total de extras. Repartos por proyecto truncan y asignan el residuo al último proyecto.', 'COP entero'],
    ['Horas', 'Redondeo de marcaciones', 'El motor recorre minutos completos sin aproximar a bloques de 5, 10 o 15 minutos.', 'Minuto completo'],
    ['Pago', 'Umbral de tarifa extra', 'Aplica desde el primer minuto propuesto que exceda el horario diario o semanal; requiere revisión humana.', 'Exceso mayor que cero'],
    ['Horas', 'Zona horaria', 'Zona local usada en el registro y la segmentación.', 'America/Bogota'],
  ]) rules.push({ id: `info-${rules.length}`, category, name, description, value, validFrom: null, state: 'Pendiente de validación legal', actorUid: 'Código anterior / fuente documentada', editable: false, applied: value !== null })
  for (const rule of rules) {
    if (rule.validFrom === '0001-01-01') rule.validFrom = null // Technical historical floor, never a legal commencement date.
    if (rule.actorUid === 'migration-missing-rules') rule.actorUid = 'Registro de regla pendiente'
  }
  return rules.sort((a, b) => Number(b.applied) - Number(a.applied))
}
