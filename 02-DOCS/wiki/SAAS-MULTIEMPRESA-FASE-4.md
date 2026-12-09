# SaaS Multiempresa — Fase 4: Campos personalizables (`customFields`)

**Fecha:** 8 de diciembre de 2026

## Decisiones arquitectónicas

1. **Esquema centralizado en `shared/custom-fields.mjs`:**
   - Entidades habilitadas: `people`, `contracts`, `sites`, `projects`.
   - Tipos soportados: `text`, `number`, `date`, `select` (lista de opciones).
   - Validación compartida entre servidor (`commands.mjs`, `payroll-workspace.mjs`) y UI (`PayrollWorkspace.tsx`, `CustomFieldsConfig.tsx`).
2. **Persistencia en `tenants/{companyId}/settings/customFields` y `record.customFields`:**
   - El comando `customFields` (`Gerencia` / `Superadministrador`) versiona las definiciones en `versions` y actualiza `settings/customFields`.
   - Al guardar Personas, Contratos, Sedes o Proyectos, el servidor valida los valores recibidos contra la definición vigente de esa empresa, exige los campos `required` y descarta claves no definidas.
3. **Aislamiento del motor determinista:**
   - `shared/calculation.mjs`, `shared/payroll.mjs` y `shared/rules.mjs` no consumen `customFields`, garantizando invariancia absoluta en cálculos de horas, extras, recargos y liquidaciones.
