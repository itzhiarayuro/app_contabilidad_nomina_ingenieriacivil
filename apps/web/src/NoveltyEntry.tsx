import { useState } from 'react'

export default function NoveltyEntry({ personId, onSave, onCancel }: { personId: string; onSave: (value: { personId: string; kind: string; from: string; to: string; days: number; state: string }) => void; onCancel: () => void }) {
  const [kind, setKind] = useState('vacation')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [days, setDays] = useState('')
  return <section className="surface"><h2>Registrar novedad</h2><p>Usa fechas y días comprobados. La novedad quedará en el historial de la persona.</p><form className="form-grid" onSubmit={event => { event.preventDefault(); onSave({ personId, kind, from, to, days: Number(days), state: 'Confirmada' }) }}><label>Tipo<select value={kind} onChange={event => setKind(event.target.value)}><option value="vacation">Vacaciones disfrutadas</option><option value="unpaidLeave">Licencia sin sueldo</option></select></label><label>Desde<input type="date" required value={from} onChange={event => setFrom(event.target.value)} /></label><label>Hasta<input type="date" required min={from} value={to} onChange={event => setTo(event.target.value)} /></label><label>Días reconocidos<input type="number" min="0" step="1" required value={days} onChange={event => setDays(event.target.value)} /></label><button type="submit">Guardar novedad</button><button type="button" onClick={onCancel}>Cancelar</button></form></section>
}
