# Estado real de cortes 3–9 — 26 de noviembre de 2026

**Estado al cierre de esta iteración:** MVP local ejecutable con recorrido HTTP conjunto, **no producto laboral listo para operar con datos reales**. La matriz siguiente marca evidencia concreta y conserva límites que no desaparecen por pasar la suite. No hay recursos cloud.

## Decisión arquitectónica implementada

`server/commands.mjs` es la frontera de escritura; usa Auth Emulator, membresía del tenant y transacciones Firestore. `shared/calculation.mjs` es el motor puro invocado por el servidor para corrida y liquidación: las reglas se toman de versiones Firestore y los minutos de eventos oficiales. La UI conserva algunas funciones de demostración en `apps/web/src/domain.ts`, pero **no calcula obligaciones ni liquidaciones persistidas**. Una corrida guarda IDs y versiones; una obligación guarda vencimiento independiente de `FIN_CONTRATO`. Repetir la misma entrada devuelve la corrida existente; cambios crean otra enlazada. La proyección no constituye dictamen jurídico.

## Arquitectura ejecutable

- `apps/web/src/domain.ts`: tipos TypeScript para entidades principales y funciones puras de secuencia, geocerca con precisión, intervalos de minutos en `America/Bogota`, segmentación por día/franja y fechas de versión, exceso diario/semanal sin doble conteo, saldo de pagos, asignación de proyectos, preview CSV, proyección proporcional y hash SHA-256. La moneda se valida como COP entero seguro. Redondeo de proyecciones: `Math.round` por concepto; asignación de remanente al último proyecto. Son **propuestas matemáticas**, no dictamen ni ledger contable.
- `server/commands.mjs`: servidor HTTP en `127.0.0.1:8787`, Auth/Firestore Emulator obligatorios. El Admin SDK valida token, membresía activa y rol; transacciones idempotentes usan `eventId` y crean auditoría. El servidor asigna `receivedAt`. Añade versiones CRUD, corrida, obligación, reportes y hash, saldos iniciales, borrador/aprobación/reversión y marca. Es un **equivalente local** de Functions, no Cloud Functions desplegada.
- `firestore.rules`: lecturas por empresa/propietario/categoría, escrituras de clientes denegadas; incluye eventos, anomalías, consentimientos, decisiones, pagos, liquidaciones y configuración. Los registros de auditoría no son legibles por cliente. SDK servidor **elude reglas** y requiere controles adicionales antes de producción.
- `apps/web/src/Operations.tsx`: módulo cargado perezosamente tras autenticación ficticia y membresía; acción contextual, consentimiento antes de `watchPosition`, pausa en almuerzo, detención al salir, cola mínima con sincronización explícita y vencimiento, bandeja de casos, formularios de entidades/versiones, cálculo, importación, liquidación y selector de reportes CSV del servidor. `localIdentity.ts` carga Firebase por módulo y solo conecta a loopback. El selector DEMO **no** concede permisos.
- `scripts/seed-local.mjs`: crea usuarios efímeros alpha/beta con correo `.invalid` y claves aleatorias impresas solo en consola. No persistirlas. Ejecutar con ambos emuladores activos.

## Matriz implementado / pendiente

| Área | Implementado/verificado | Pendiente o límite |
|---|---|---|
| Identidad | Auth Emulator, membresías y reglas por empresa/rol; token HTTP | Invitaciones efectivas, recuperación y provisionamiento controlado |
| Jornada | Secuencia normal y excepcional, hora de servidor, offline/ubicación, festivo dominical sin autorización, incapacidad basada en registro médico, jornada abierta detectada al calcular, corrección y resolución; `tests/e2e-http.test.mjs`, `tests/mvp.test.mjs` | Revisión programada sin interacción/cálculo, calendario festivo regional y autorizaciones de festivo desde UI |
| Ubicación | Geocerca pura y permiso foreground tras aceptación demo | Política jurídica real, precisión temporal de trayectorias, tope automático, captura en segundo plano o dispositivo real |
| Cálculo | Corrida `calculateRun`, regla Firestore por fecha del minuto, exceso diario/semanal sin doble conteo, obligación COP/vencimiento independiente del modo, prima proporcional; `tests/calculation.test.mjs`, `tests/mvp.test.mjs` | Recargos de descanso completos, contratos/salarios que cambian dentro de una misma corrida, bases prestacionales jurídicas, ajustes negativos de obligaciones |
| Administración | Formularios y comandos de alta/nueva versión/baja lógica enlazada de personas, contratos, horarios, sedes, proyectos y asignación porcentual por persona; validación básica de tenant, vigencia, COP, porcentaje y roles; bloqueo de contratos aprobados; `Operations.test.tsx`, `tests/mvp.test.mjs` | Edición de cada campo avanzado y validación jurídica de contratos |
| Importación | CSV/JSON anónimos con persona existente, preview con errores, guardado y confirmación UI, saldos iniciales idempotentes y rechazo de vínculo aprobado; `Operations.test.tsx`, `tests/mvp.test.mjs` | Excel/PDF fuera de alcance; conciliación jurídica del saldo importado |
| Liquidación | Borrador de contrato/obligaciones, prima proporcional, aprobación por otro actor, bloqueo de jornada/corrección/resolución/extras/pago/versiones/corrida/importación, reversión motivada enlazada; `tests/mvp.test.mjs`, `tests/e2e-http.test.mjs` | Indemnización/deducciones/documentos y bases legales completas; PDF fuera de alcance |
| Auditoría/exportación | CSV de asistencia, extras/causado/pagado/saldo/vencido, costo por proyecto y evidencia desde servidor con SHA-256; selector UI; `tests/mvp.test.mjs` | Respaldo, restauración, sello externo y garantía externa de inmutabilidad |
| Pruebas | Unitarias, UI, reglas, comandos, integración/e2e HTTP con Auth empleado/GH/revisor y Firestore final, build, smoke HTTP/PWA, auditoría y `git diff --check` en `test:factory` | No es Playwright ni prueba navegador/dispositivo; iOS/Android, GPS real, accesibilidad instrumentada, carga/rendimiento |

## Certeza y decisiones jurídicas

`FIN_CONTRATO` no cambia `dueAt`; `balance()` puede señalar vencimiento al consultarlo, pero aún no existe alerta persistente automática por mora. Ninguna firma o modo operativo se presenta como excepción al art. 134 CST. `Ubicación no verificable` no significa ausencia; un punto GPS no prueba trabajo. No se infiere aceptación por silencio. La prima es proporcional **también** antes de seis meses; prevalece la [decisión jurídica vigente](DECISIONES-MVP-Y-REVISION-JURIDICA.md) sobre la nota errónea de SPEC 12.3. La obligación y la liquidación son **proyecciones**, no pagos aprobados ni valores definitivos.

La cola `localStorage` **no está cifrada**: solo guarda IDs, tipo y horas mínimas de marcación (no coordenadas), descarta registros vencidos a las 24 h al reabrir y muestra el vencimiento. No utilizar con datos reales. El servidor se limita a `localhost`; un móvil externo no puede conectar. `npm run test:smoke` verifica HTML, assets y service worker simulado, **no Playwright ni instalación física**. El chunk Firebase supera 500 kB minificado; carga perezosa evita descargarlo al entrar a la demo. Los avisos `PERMISSION_DENIED` del Emulator son esperados en pruebas negativas.

**Límites técnicos que impiden presentar esto como liquidación legal definitiva:** el cálculo usa el contrato/horario vigente del vínculo y no prorratea cambios contractuales dentro de una corrida; solo proyecta extras diurnas/nocturnas, no toda la matriz dominical/festiva; un ajuste negativo posterior requiere conciliación manual. El costo por proyecto usa asignaciones por persona que deben sumar 100 %; si no existen, aparece `SIN_ASIGNAR`. Las marcas de ubicación son declaraciones del cliente, no GPS verificado por servidor. La cola mínima no cifra horas/IDs. No hay revisión jurídica ni operación real autorizada.

**Fuera de alcance:** cloud, GPS background, dispositivos físicos, PDF/Excel, nómina, PILA y bancos.

**Evidencia de esta iteración:** `tests/mvp.test.mjs` falló inicialmente en `upsertPerson` inexistente y luego pasó la vertical; `Operations.test.tsx` falló por formulario ausente y luego pasó; la prueba de festivo/incapacidad falló por anomalía ausente y luego pasó; la asignación por proyecto falló al faltar `assignProject` y luego pasó; la baja lógica falló al faltar `archiveEntity` y luego pasó conservando la versión original. `tests/e2e-http.test.mjs` recorre HTTP y verifica Firestore final. `npm run test:factory` termina verde después de `npm ci` y `git diff --check`.

## Evidencia TDD y verificación

1. Dominio: `domain.test.ts` primero falló por importación inexistente de `./domain`; después 7 casos verdes, incluidos noche/medianoche, divisor, semanal, saldos, proyecto, prima, reconstrucción/hash. La prueba de reconstrucción/hash fue roja antes de añadir esas dos exportaciones.
2. Comandos: `commands.test.mjs` primero falló por `ERR_MODULE_NOT_FOUND` de `server/commands.mjs`; pasó después sobre Firestore Emulator. La prueba adicional de sobrepago falló por `ERR_ASSERTION` antes del contador transaccional; ahora es verde. HTTP también prueba token de Auth Emulator y negación entre empresas.
3. UI: `Operations.test.tsx` primero falló por módulo ausente; luego pasa recorrido de cuatro marcas/consentimiento/salida y resolución motivada. No prueba un navegador físico ni la conexión conjunta completa.
4. Seguridad: `security.test.mjs` prueba rechazo de escritura directa, lectura cruzada y separación por rol. `npm run test:factory` termina verde desde `npm ci` y `npm audit --omit=dev` informa cero vulnerabilidades de producción en esta instalación. El smoke es HTTP/DOM, no Playwright.
