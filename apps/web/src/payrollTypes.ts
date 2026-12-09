import type { Pilot } from './PilotCase'
import type { CustomFieldsSchema } from '../../../shared/custom-fields.mjs'
export type Item = { id: string; [key: string]: unknown }
export type WorkspaceData = { companyId: string; people: Item[]; contracts: Item[]; cases: Pilot[]; history: Item[]; templates: Item[]; forecast: Item[]; settlements: Item[]; novelties: Item[]; anomalies: Item[]; decisions: Item[]; payments: Item[]; documents: Item[]; payrollEntries: Item[]; projects: Item[]; sites: Item[]; employers: Item[]; importBatches: Item[]; monitor: Item | null; customFields?: CustomFieldsSchema }
export type Command = (name: string, payload: Record<string, unknown>) => Promise<unknown>
export type Save = (action: string, payload: Record<string, unknown>) => Promise<boolean>
export const text = (value: unknown) => value === undefined || value === null ? '' : String(value)
export const personKey = (person: Item) => text(person.entityId ?? person.id)
export const cop = (value: unknown) => typeof value !== 'number' || !Number.isFinite(value) ? 'Pendiente' : new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 }).format(value)
export const minutes = (value: unknown) => typeof value !== 'number' ? 'Pendiente' : `${Math.floor(value / 60)} h ${String(value % 60).padStart(2, '0')} min`
export const download = (name: string, content: string, type = 'text/csv;charset=utf-8') => { const url = URL.createObjectURL(new Blob(['\ufeff', content], { type })); const a = document.createElement('a'); a.href = url; a.download = name; a.click(); URL.revokeObjectURL(url) }
export const fileBase64 = (file: File) => new Promise<string>((resolve, reject) => { const reader = new FileReader(); reader.onload = () => resolve(String(reader.result).split(',')[1]); reader.onerror = () => reject(new Error('No se pudo leer el archivo')); reader.readAsDataURL(file) })
