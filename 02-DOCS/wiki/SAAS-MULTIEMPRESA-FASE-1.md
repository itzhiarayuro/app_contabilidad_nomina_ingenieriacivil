# SaaS Multiempresa — Fase 1: Gestión de tenants y migración de `alpha`

**Fecha:** 8 de diciembre de 2026  
**Rama:** `feature/saas-fase-1-tenants`

## Decisiones arquitectónicas

1. **Separación entre Superadministrador de plataforma y Superadministrador de empresa:**
   - `platformAdmins/{uid}` (`{ uid, email, active: true }`) habilita operaciones globales sobre todos los `tenants` vía `POST /api/platform` (`server/tenants.mjs`).
   - `tenants/{companyId}/members/{uid}` con `role: 'Superadministrador'` conserva su alcance exclusivo sobre su propia empresa, sin visibilidad ni capacidad destructiva sobre otros tenants.
   - `server/claim.mjs` promueve automáticamente a `platformAdmins/{uid}` cuando se reclama un `emailBinding` marcado con `isPlatformAdmin: true` (sembrado en `scripts/seed-prod.mjs` para `SUPERADMIN_EMAIL` y en `scripts/seed-local.mjs` para `superadministrador-alpha`).

2. **Metadatos de `tenants/{companyId}` y compatibilidad heredada:**
   - Históricamente `alpha` y `beta` existían solo como subcolecciones sin documento padre `tenants/{companyId}`.
   - `listTenants` combina `db.collection('tenants').listDocuments()` con la lectura de cada documento para mostrar tanto empresas formalizadas como espacios heredados (`hasMetadata: false`).

3. **Algoritmo de migración segura (`copy` / `move`) y eliminación:**
   - Recorrido recursivo (`walkTenantTree`) usando `listCollections()` para incluir subcolecciones anidadas (`importBatches/{id}/rows`, `importFiles/{sha256}/chunks`, etc.).
   - Previsualización obligatoria (`previewTenantMigration`) con conteos por colección y detección de colisiones en destino.
   - Escritura por lotes (`WriteBatch` de hasta 400 operaciones), reescritura de `companyId` en documentos, `members` y `emailBindings`, y verificación de conteos destino antes de eliminar origen en `mode: 'move'`.
   - Auditoría inmutable en `platformAudit/{eventId}` con idempotencia por `eventId`.
