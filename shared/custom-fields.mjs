export const CUSTOM_FIELD_ENTITIES = ['people', 'contracts', 'sites', 'projects']
export const CUSTOM_FIELD_TYPES = ['text', 'number', 'date', 'select']

const keyPattern = /^[a-z0-9_]{2,40}$/
const datePattern = /^\d{4}-\d{2}-\d{2}$/

export const emptyCustomFields = () => ({ people: [], contracts: [], sites: [], projects: [] })

export function validateCustomFieldsSchema(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw new Error('Esquema de campos personalizados inválido')
  }
  const normalized = emptyCustomFields()
  for (const [entity, list] of Object.entries(input)) {
    if (!CUSTOM_FIELD_ENTITIES.includes(entity)) {
      throw new Error(`Entidad no soportada para campos personalizados: ${entity}`)
    }
    if (!Array.isArray(list) || list.length > 30) {
      throw new Error(`Lista de campos inválida en ${entity}`)
    }
    const seen = new Set()
    normalized[entity] = list.map(field => {
      if (!field || typeof field !== 'object') throw new Error('Definición de campo inválida')
      const key = String(field.key ?? '').trim().toLowerCase()
      if (!keyPattern.test(key)) throw new Error(`Clave de campo inválida: ${key}`)
      if (seen.has(key)) throw new Error(`Clave de campo duplicada: ${key}`)
      seen.add(key)
      const label = String(field.label ?? '').trim()
      if (!label || label.length > 80) throw new Error('Nombre de campo obligatorio (1-80 caracteres)')
      const type = String(field.type ?? 'text')
      if (!CUSTOM_FIELD_TYPES.includes(type)) throw new Error(`Tipo de campo inválido: ${type}`)
      let options = []
      if (type === 'select') {
        options = Array.isArray(field.options)
          ? field.options.map(o => String(o ?? '').trim()).filter(Boolean)
          : []
        if (!options.length) throw new Error(`El campo lista "${label}" requiere al menos una opción`)
      }
      return { key, label, type, options, required: Boolean(field.required) }
    })
  }
  return normalized
}

export function sanitizeCustomFieldValues(definitions = [], rawValues = {}) {
  if (!Array.isArray(definitions) || !definitions.length) return {}
  const source = rawValues && typeof rawValues === 'object' && !Array.isArray(rawValues) ? rawValues : {}
  const out = {}
  for (const def of definitions) {
    const raw = source[def.key]
    const empty = raw === undefined || raw === null || String(raw).trim() === ''
    if (empty) {
      if (def.required) throw new Error(`Campo personalizado obligatorio: ${def.label}`)
      continue
    }
    if (def.type === 'number') {
      const num = Number(raw)
      if (!Number.isFinite(num)) throw new Error(`Valor numérico inválido en ${def.label}`)
      out[def.key] = num
    } else if (def.type === 'date') {
      const str = String(raw).trim()
      if (!datePattern.test(str)) throw new Error(`Fecha inválida en ${def.label}`)
      out[def.key] = str
    } else if (def.type === 'select') {
      const str = String(raw).trim()
      if (!(def.options ?? []).includes(str)) throw new Error(`Opción inválida en ${def.label}`)
      out[def.key] = str
    } else {
      out[def.key] = String(raw).trim().slice(0, 500)
    }
  }
  return out
}
