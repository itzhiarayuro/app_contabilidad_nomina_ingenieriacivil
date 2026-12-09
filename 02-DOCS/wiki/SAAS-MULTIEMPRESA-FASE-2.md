# SaaS Multiempresa — Fase 2: Onboarding autoservicio

**Fecha:** 8 de diciembre de 2026

## Decisiones arquitectónicas

1. **Endpoint dedicado `POST /api/onboard` (`server/onboarding.mjs`):**
   - Separado de `/api/platform` (exclusivo de `platformAdmins`) y `/api/command` (requiere membresía previa).
   - Cualquier usuario autenticado con Firebase Auth (cuenta recién creada o existente) puede crear un **nuevo** tenant siempre que el `companyId` no exista ni tenga subcolecciones y no esté en la lista de identificadores reservados (`admin`, `api`, `platform`, `system`, `null`, `undefined`).
2. **Principio de mínimo privilegio:**
   - El creador recibe `role: 'Gerencia'` únicamente dentro de `tenants/{companyId}/members/{uid}`.
   - No se crea entrada en `platformAdmins/{uid}` ni rol `Superadministrador`.
3. **Listo para operar:**
   - Se inicializan `tenants/{companyId}`, `settings/brand` y `employers/principal` para que el cliente pueda registrar sedes, proyectos y personas inmediatamente.
