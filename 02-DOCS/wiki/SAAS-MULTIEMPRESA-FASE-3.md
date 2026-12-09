# SaaS Multiempresa — Fase 3: Marca blanca inmersiva

**Fecha:** 8 de diciembre de 2026

## Decisiones arquitectónicas

1. **Lectura pública estrictamente acotada a `settings/brand`:**
   - `firestore.rules` habilita `allow get: if true;` exclusivamente en `tenants/{companyId}/settings/brand` (manteniendo `list: if false` y todas las demás áreas restringidas por rol/membresía).
   - Adicionalmente, `GET /api/brand` permite resolver `settings/brand` por parámetro `?empresa=<slug>` o por `customDomain` (`hostname`) sin exponer datos privados.
2. **Campos de marca soportados y validados:**
   - `name`, `mark`, `primary`, `accent`, `logoUrl` (`https://...` o `data:image/(png|jpeg|webp|svg+xml);base64,...` ≤ 200 KB), `tagline`, `welcomeTitle`, `welcomeSubtitle` y `customDomain`.
3. **Aplicación continua pre y post login:**
   - `App.tsx` aplica `--brand`, `--accent`, logo y textos tanto en `.login-layout` (resolviendo `?empresa=...` o dominio al cargar, y al cambiar el campo `Empresa`) como en `.app` tras autenticar.
