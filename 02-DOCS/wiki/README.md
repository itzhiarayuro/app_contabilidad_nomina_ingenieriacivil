# Wiki del sistema de asistencia y costos laborales

**SaaS Multiempresa (Fase 4, 2026-12-08):** [campos personalizables por empresa (`customFields`)](SAAS-MULTIEMPRESA-FASE-4.md). Permite definir campos `text`, `number`, `date` y `select` en Personas, Contratos, Sedes y Proyectos con validación en servidor y renderizado dinámico sin alterar el motor determinista.

**SaaS Multiempresa (Fase 3, 2026-12-08):** [marca blanca inmersiva pre y post login](SAAS-MULTIEMPRESA-FASE-3.md). Habilita lectura pública acotada de `settings/brand`, resolución por `?empresa=` o `customDomain`, y personalización de logo, colores y textos de bienvenida.

**SaaS Multiempresa (Fase 2, 2026-12-08):** [onboarding autoservicio para clientes nuevos](SAAS-MULTIEMPRESA-FASE-2.md). Habilita `POST /api/onboard` y registro directo en UI creando el espacio con rol `Gerencia` y enlace `?empresa=<slug>`.

**SaaS Multiempresa (Fase 1, 2026-12-08):** [gestión de empresas (Superadmin) y migración de `alpha`](SAAS-MULTIEMPRESA-FASE-1.md). Separa `platformAdmins/{uid}` de los roles por tenant, formaliza `tenants/{companyId}` y agrega `/api/platform` con migración segura (`copy`/`move`) y auditoría en `platformAudit`.

**Cierre de brechas para liquidar a Jonathan:** [cambios, ruta de uso y límites vigentes](CIERRE-BRECHAS-LIQUIDACION-2026-12-04.md). El usuario aportará salario, vigencias, novedades, soportes y almuerzos pendientes; la app conserva como pendientes los datos que faltan.

**Operación vigente de GH/Gerencia:** [Horas y liquidaciones como centro](HORAS-Y-LIQUIDACIONES-CENTRO.md). Seis menús, ficha única, importación revisable, edición múltiple, comparaciones y pronóstico. Incluye límites pendientes; no equivale a cierre integral de nómina.

**Recálculo del caso piloto:** [marcaciones de Jonathan de febrero a junio de 2026](RECALCULO-MARCACIONES-JONATHAN-2026.md). El expediente independiente usa solo fechas y horas marcadas, permite lectura diaria de oficina/campo y conserva pendientes de almuerzo y continuidad a medianoche.

**Entrega local 2026-12-04:** [auditoría de datos, reglas, aprobación legal y roles](ENTREGA-LOCAL-2026-12-04.md). Amplía los perfiles existentes con Superadministrador y Abogado. [Ejecución y demo](../../COMO-EJECUTAR.md).

**Estado vigente:** [experiencia operativa y expediente local](UX-Y-EXPEDIENTE-LOCAL.md). La aplicación autenticada reemplaza la demo duplicada, permite cuatro marcaciones y consulta el caso privado importado. La matriz de cortes anteriores describe el alcance del motor; los cambios de UI, perfiles y fuentes de esta iteración prevalecen sobre descripciones históricas de una demo sin datos.

La [conciliación multifuente privada](CONCILIACION-MULTIFUENTE-PRIVADA.md) documenta la carga local de huellero, control, planillas, alertas y compensatorios, manteniendo separado el expediente histórico.

El [SPEC de lógica de negocio](SPEC.md) es la fuente funcional versionada. Los documentos reales del piloto se conservan fuera de Git y nunca sustituyen una regla aprobada. El [primer corte implementado](IMPLEMENTACION-CORTE-01.md) es una demo local PWA sin servicios ni datos laborales.

El [corte 02](IMPLEMENTACION-CORTE-02.md) incorpora reglas de aislamiento probadas en Auth/Firestore Emulator. La interfaz sigue siendo una demo sin inicio de sesión efectivo.

**Estado actual de esta rama:** [implementación parcial de cortes 3–9](IMPLEMENTACION-CORTES-03-09.md). La autenticación ficticia sí habilita módulos locales y comandos en el emulador cuando se arranca también el servidor; el selector DEMO permanece separado. La matriz enlazada enumera lo pendiente y prevalece sobre afirmaciones anteriores de que todavía no hay comandos.

**Desarrollo habilitado:** las decisiones laborales pendientes se implementan como estados, fuentes, advertencias y controles específicos. No bloquean la construcción general de la aplicación. Los documentos y datos reales del piloto permanecen fuera de Git y se cargan únicamente en el ambiente privado correspondiente.

Las [decisiones del dueño del producto y la revisión de la respuesta de otra IA](DECISIONES-MVP-Y-REVISION-JURIDICA.md) precisan el alcance del MVP y señalan qué sigue sin respaldo jurídico o documental.

## Arquitectura

**Despliegue a producción (2026-12-07):** `appgheasy.firebaseapp.com` (`appgheasy.web.app`). El frontend ([localIdentity.ts](../../apps/web/src/localIdentity.ts)) soporta configuración cloud vía `VITE_FIREBASE_*` y conserva el modo emulador loopback cuando no hay variables cloud. Las escrituras y la vinculación automática por correo (`/api/command` y `/api/claim`, implementadas en [server/api-handler.mjs](../../server/api-handler.mjs) y [server/claim.mjs](../../server/claim.mjs)) se publican en Cloud Functions 2nd Gen (`functions/index.mjs`), con `tenants/{companyId}/emailBindings/{email}` protegido para Admin SDK en [firestore.rules](../../firestore.rules) y migración de datos locales mediante [scripts/export-alpha-for-prod.mjs](../../scripts/export-alpha-for-prod.mjs) y [scripts/seed-prod.mjs](../../scripts/seed-prod.mjs).

La [arquitectura Firebase del piloto](ARCHITECTURE.md) fija componentes, aislamiento multiempresa, flujo de marcación, tratamiento de ubicación en Android/iPhone personales, cálculo trazable y presentación del caso piloto para Gerencia y GH. Es una decisión de diseño; todavía no existe una aplicación desplegada de este proyecto.

La arquitectura **real** está descrita por [corte 01](IMPLEMENTACION-CORTE-01.md) y [corte 02](IMPLEMENTACION-CORTE-02.md). Solo Auth/Firestore Emulator y las reglas locales de identidad forman parte del objetivo Firebase implementado.

## Dirección de experiencia

La recomendación vigente para iniciar el diseño es
[Operación verificable](DISENO-UX-RECOMENDADO.md): una experiencia propia que
combina patrones del laboratorio competitivo según cada problema del SRS. El
documento define arquitectura de información, pantallas, componentes, estados y
recorridos, pero deja deliberadamente pendiente la selección del stack.

## Decisiones vigentes para revisión

- MVP 1: asistencia, ubicación durante bloques de trabajo en teléfonos personales Android/iPhone con aceptación inicial y pausa durante el almuerzo, novedades, extras, proyección por proyecto y borrador de liquidación.
- MVP 2: nómina completa, PILA, nómina electrónica, pagos y conciliación de costos por proyecto.
- Los contratos y otrosíes se importan con extracción asistida y revisión humana. Las cláusulas jurídicas sensibles requieren validación específica antes de aplicarse.
- El saldo de extras se conserva y proyecta. La empresa puede seleccionar pago quincenal, mensual o al terminar el contrato; en esta última opción se mantiene visible el vencimiento del art. 134 CST y no se presenta como jurídicamente conforme.
- Las jornadas normales se cierran con reglas automáticas. GH y Gerencia atienden excepciones priorizadas.
- La verificación GPS durante el trabajo indica la ubicación del equipo y no prueba por sí sola la prestación del servicio.
- Los datos, contratos y horarios reales se cargan fuera de Git. La aplicación distingue siempre fuentes, datos confirmados y valores pendientes.

## Fuente y antecedentes

- Los conceptos, análisis, Excel, contratos y soportes reales son fuentes privadas de importación. No se versionan ni se convierten automáticamente en saldos definitivos.
- [Contrato de esta tarea](../../TASK.md).

Las decisiones y pendientes detallados para Gerencia y abogados están en la sección 12 del SRS revisado.
