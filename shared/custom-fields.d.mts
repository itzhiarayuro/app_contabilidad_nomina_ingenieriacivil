export type CustomFieldEntity = 'people' | 'contracts' | 'sites' | 'projects'
export type CustomFieldType = 'text' | 'number' | 'date' | 'select'

export type CustomFieldDef = {
  key: string
  label: string
  type: CustomFieldType
  options?: string[]
  required?: boolean
}

export type CustomFieldsSchema = Record<CustomFieldEntity, CustomFieldDef[]>

export const CUSTOM_FIELD_ENTITIES: CustomFieldEntity[]
export const CUSTOM_FIELD_TYPES: CustomFieldType[]
export function emptyCustomFields(): CustomFieldsSchema
export function validateCustomFieldsSchema(input: unknown): CustomFieldsSchema
export function sanitizeCustomFieldValues(definitions: CustomFieldDef[] | undefined, rawValues: unknown): Record<string, unknown>
