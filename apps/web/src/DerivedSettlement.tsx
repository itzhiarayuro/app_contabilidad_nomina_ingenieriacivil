import { useState } from 'react'

const checks = [
  ['salary', 'Contratos y salarios vigentes'],
  ['variable', 'Devengos variables del período'],
  ['novelties', 'Vacaciones y licencias sin sueldo'],
  ['payments', 'Pagos anteriores por prestación'],
  ['earnings', 'Otros valores pendientes'],
  ['deductions', 'Deducciones documentadas'],
] as const

export default function DerivedSettlement({ initialDate, initialCoverage = {}, onSave, onCancel }: { initialDate: string; initialCoverage?: Record<string, boolean>; onSave: (value: { date: string; coverage: Record<string, boolean> }) => void; onCancel: () => void }) {
  const [date, setDate] = useState(initialDate)
  const [coverage, setCoverage] = useState<Record<string, boolean>>(initialCoverage)
  return <section className="surface"><h2>Calcular desde el expediente</h2><p>Marca solo la información que revisaste completa. Lo que falte quedará pendiente en la liquidación.</p><form className="form-grid" onSubmit={event => { event.preventDefault(); onSave({ date, coverage }) }}><label>Fecha de corte<input type="date" required value={date} onChange={event => setDate(event.target.value)} /></label><fieldset className="wide"><legend>Cobertura verificada</legend><div className="coverage-options">{checks.map(([key, label]) => <label key={key}><input type="checkbox" checked={coverage[key] === true} onChange={event => setCoverage(current => ({ ...current, [key]: event.target.checked }))} /> {label}</label>)}</div></fieldset><button type="submit">Calcular para revisión</button><button type="button" onClick={onCancel}>Cancelar</button></form></section>
}
