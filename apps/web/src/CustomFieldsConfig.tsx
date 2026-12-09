import { useState } from 'react'
import { emptyCustomFields, type CustomFieldDef, type CustomFieldEntity, type CustomFieldType, type CustomFieldsSchema } from '../../../shared/custom-fields.mjs'
import type { Command } from './payrollTypes'

const entityLabels: Record<CustomFieldEntity, string> = {
  people: 'Personas',
  contracts: 'Contratos',
  sites: 'Sedes',
  projects: 'Proyectos',
}

const typeLabels: Record<CustomFieldType, string> = {
  text: 'Texto',
  number: 'Número',
  date: 'Fecha',
  select: 'Lista',
}

export default function CustomFieldsConfig({
  companyId,
  initial,
  command,
  onSaved,
}: {
  companyId: string
  initial?: CustomFieldsSchema
  command: Command
  onSaved: () => Promise<void>
}) {
  const [schema, setSchema] = useState<CustomFieldsSchema>(() => ({ ...emptyCustomFields(), ...initial }))
  const [entity, setEntity] = useState<CustomFieldEntity>('people')
  const [label, setLabel] = useState('')
  const [key, setKey] = useState('')
  const [type, setType] = useState<CustomFieldType>('text')
  const [optionsText, setOptionsText] = useState('')
  const [required, setRequired] = useState(false)
  const [status, setStatus] = useState('')
  const [busy, setBusy] = useState(false)

  const suggestKey = (text: string) =>
    text
      .normalize('NFD')
      .replace(/\p{Diacritic}/gu, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 40)

  const fields = schema[entity] ?? []

  return (
    <section className="surface">
      <h2>Campos personalizados por entidad</h2>
      <p>Define campos adicionales (texto, número, fecha o lista) sin alterar las fórmulas de horas y liquidaciones.</p>
      {status && (
        <p className="alert" role="status">
          {status}
        </p>
      )}
      <div className="toolbar">
        <label>
          Entidad
          <select value={entity} onChange={e => setEntity(e.target.value as CustomFieldEntity)}>
            {(Object.keys(entityLabels) as CustomFieldEntity[]).map(k => (
              <option key={k} value={k}>
                {entityLabels[k]}
              </option>
            ))}
          </select>
        </label>
        <button
          type="button"
          className="primary-action"
          disabled={busy}
          onClick={async () => {
            setBusy(true)
            try {
              await command('customFields', { companyId, eventId: crypto.randomUUID(), value: schema })
              setStatus('Campos personalizados guardados.')
              await onSaved()
            } catch (error) {
              setStatus(error instanceof Error ? error.message : 'No fue posible guardar.')
            } finally {
              setBusy(false)
            }
          }}
        >
          Guardar campos personalizados
        </button>
      </div>

      {fields.length > 0 && (
        <div className="table-scroll" style={{ marginBottom: '18px' }}>
          <table>
            <thead>
              <tr>
                <th>Nombre</th>
                <th>Clave</th>
                <th>Tipo</th>
                <th>Opciones</th>
                <th>Obligatorio</th>
                <th>Acción</th>
              </tr>
            </thead>
            <tbody>
              {fields.map(field => (
                <tr key={field.key}>
                  <td>{field.label}</td>
                  <td>
                    <code>{field.key}</code>
                  </td>
                  <td>{typeLabels[field.type]}</td>
                  <td>{(field.options ?? []).join(', ') || '—'}</td>
                  <td>{field.required ? 'Sí' : 'No'}</td>
                  <td>
                    <button
                      type="button"
                      onClick={() =>
                        setSchema(prev => ({
                          ...prev,
                          [entity]: prev[entity].filter(item => item.key !== field.key),
                        }))
                      }
                    >
                      Quitar
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <form
        className="form-grid"
        onSubmit={e => {
          e.preventDefault()
          const cleanKey = (key || suggestKey(label)).trim().toLowerCase()
          if (!/^[a-z0-9_]{2,40}$/.test(cleanKey)) {
            setStatus('Clave interna inválida (usa 2-40 caracteres: a-z, 0-9, _)')
            return
          }
          if (fields.some(f => f.key === cleanKey)) {
            setStatus(`Ya existe un campo con clave ${cleanKey}`)
            return
          }
          const options =
            type === 'select'
              ? optionsText
                  .split(',')
                  .map(s => s.trim())
                  .filter(Boolean)
              : []
          if (type === 'select' && !options.length) {
            setStatus('Agrega al menos una opción separada por coma')
            return
          }
          const nextField: CustomFieldDef = { key: cleanKey, label: label.trim(), type, options, required }
          setSchema(prev => ({ ...prev, [entity]: [...(prev[entity] ?? []), nextField] }))
          setLabel('')
          setKey('')
          setOptionsText('')
          setRequired(false)
          setStatus('')
        }}
      >
        <label>
          Nombre del campo
          <input
            required
            value={label}
            onChange={e => {
              const v = e.target.value
              setLabel(v)
              if (!key) setKey(suggestKey(v))
            }}
            placeholder="Ej. EPS o Talla de casco"
          />
        </label>
        <label>
          Clave interna
          <input required pattern="^[a-z0-9_]{2,40}$" value={key} onChange={e => setKey(e.target.value.toLowerCase())} placeholder="eps" />
        </label>
        <label>
          Tipo de dato
          <select value={type} onChange={e => setType(e.target.value as CustomFieldType)}>
            <option value="text">Texto</option>
            <option value="number">Número</option>
            <option value="date">Fecha</option>
            <option value="select">Lista de opciones</option>
          </select>
        </label>
        {type === 'select' && (
          <label>
            Opciones (separadas por coma)
            <input required value={optionsText} onChange={e => setOptionsText(e.target.value)} placeholder="S, M, L, XL" />
          </label>
        )}
        <label className="check-label">
          <input type="checkbox" checked={required} onChange={e => setRequired(e.target.checked)} />
          Campo obligatorio
        </label>
        <button type="submit">Agregar campo</button>
      </form>
    </section>
  )
}
