# Estado real de cortes 3–9 — 26 de noviembre de 2026

**Estado:** prototipo local ampliado, **no MVP completo de cortes 3–9**. Este registro distingue lo ejecutable de interfaces y decisiones aún sin implementación. La arquitectura objetivo sigue en [ARCHITECTURE.md](ARCHITECTURE.md); no hay recursos cloud.

## Arquitectura ejecutable

- `apps/web/src/domain.ts`: tipos TypeScript para entidades principales y funciones puras de secuencia, geocerca con precisión, intervalos de minutos en `America/Bogota`, segmentación por día/franja y fechas de versión, exceso diario/semanal sin doble conteo, saldo de pagos, asignación de proyectos, preview CSV, proyección proporcional y hash SHA-256. La moneda se valida como COP entero seguro. Redondeo de proyecciones: `Math.round` por concepto; asignación de remanente al último proyecto. Son **propuestas matemáticas**, no dictamen ni ledger contable.
- `server/commands.mjs`: servidor HTTP en `127.0.0.1:8787`, Auth/Firestore Emulator obligatorios. El Admin SDK valida token, membresía activa y rol; transacciones idempotentes usan `eventId` y crean auditoría por comando. El servidor asigna `receivedAt`. Implementa consentimiento, cuatro marcaciones, corrección enlazada, resolución, decisión de extras, configuración versionada, registro de pago, importación de preview y confirmación, borrador/aprobación/versión de reversión, marca. Es un **equivalente local** de Functions, no Cloud Functions desplegada.
- `firestore.rules`: lecturas por empresa/propietario/categoría, escrituras de clientes denegadas; incluye eventos, anomalías, consentimientos, decisiones, pagos, liquidaciones y configuración. Los registros de auditoría no son legibles por cliente. SDK servidor **elude reglas** y requiere controles adicionales antes de producción.
- `apps/web/src/Operations.tsx`: módulo cargado perezosamente solo tras autenticación ficticia y membresía; una acción contextual, consentimiento antes de `watchPosition`, pausa de observación en almuerzo y detención al salir, cola `localStorage` con sincronización explícita, confirmación de salida, bandeja de casos, formularios básicos y CSV de la vista. `localIdentity.ts` carga Firebase por módulo y solo conecta a loopback. El selector de rol DEMO **no** concede permisos.
- `scripts/seed-local.mjs`: crea usuarios efímeros alpha/beta con correo `.invalid` y claves aleatorias impresas solo en consola. No persistirlas. Ejecutar con ambos emuladores activos.

## Matriz implementado / pendiente

| Área | Implementado/verificado | Pendiente o límite |
|---|---|---|
| Identidad | Auth Emulator, membresías y reglas por empresa/rol; token HTTP | Invitaciones efectivas, recuperación y provisionamiento controlado |
| Jornada | Secuencia normal, idempotencia, hora de servidor, anomalía offline/ubicación, corrección y resolución motivada | Secuencia excepcional sin bloquear, jornada sin cerrar, festivo, incapacidad y reglas de horario/contrato integradas |
| Ubicación | Geocerca pura y permiso foreground tras aceptación demo | Política jurídica real, precisión temporal de trayectorias, tope automático, captura en segundo plano o dispositivo real |
| Cálculo | Funciones puras de frontera, divisor 220/210 por fecha, prima proporcional, pago/saldo, asignación 100 % | Versiones normativas leídas de repositorio, recargos monetarios completos, incapacidades, corrida/obligación conectada end-to-end y bases contractuales verificadas |
| Administración | Menú por rol y tablas con consulta local, formularios de decisión/pago/importación/liquidación/marca | Formularios CRUD completos de personas, contratos, horarios, sedes y proyectos; informes detallados y configuración validada por esquema |
| Importación | CSV anónimo con errores de fila y preview local; comando de preview/confirmación | JSON, enlace de confirmación desde UI, saldos iniciales integrados y archivos Excel/PDF |
| Liquidación | Función de proyección proporcional; versiones append-only y bloqueo del comando draft tras aprobación | Cálculo completo conectado a contrato/obligaciones, control del contrato bloqueado en *todos* los demás comandos, PDF y validación jurídica |
| Auditoría/exportación | Registros por comando, función de hash SHA-256 reproducible | Descarga probatoria integrada con autorización, respaldo, prueba de restauración y garantía externa de inmutabilidad |
| Pruebas | Unitarias de dominio y recorridos UI, reglas/emulador, comando directo + HTTP autenticado, build, smoke HTTP/DOM/PWA, `npm audit --omit=dev` | E2E de navegador empleado/GH con emulador; iOS/Android, GPS real, accesibilidad instrumentada, carga/rendimiento |

## Certeza y decisiones jurídicas

`FIN_CONTRATO` no cambia `dueAt` ni su alerta de vencimiento. Ninguna firma o modo operativo se presenta como excepción al art. 134 CST. `Ubicación no verificable` no significa ausencia; un punto GPS no prueba trabajo. No se infiere aceptación por silencio. La prima es proporcional **también** antes de seis meses; prevalece la [decisión jurídica vigente](DECISIONES-MVP-Y-REVISION-JURIDICA.md) sobre la nota errónea de SPEC 12.3. Todo resultado de liquidación es `PROYECCIÓN` y `requiresLegalReview`; no es asesoría, nómina ni valor definitivo.

La cola `localStorage` guarda información ficticia **sin cifrado**. No utilizar con datos reales. El servidor se limita a `localhost`; un móvil externo no puede conectar con esta configuración. `npm run test:smoke` verifica HTML, assets y service worker simulado, **no Playwright ni instalación física**. El chunk Firebase supera 500 kB minificado (advertencia de Vite); carga perezosa evita descargarlo al entrar a la demo, pero falta dividirlo más. Los avisos del Emulator sobre `PERMISSION_DENIED` son esperados en pruebas negativas.

## Evidencia TDD y verificación

1. Dominio: `domain.test.ts` primero falló por importación inexistente de `./domain`; después 7 casos verdes, incluidos noche/medianoche, divisor, semanal, saldos, proyecto, prima, reconstrucción/hash. La prueba de reconstrucción/hash fue roja antes de añadir esas dos exportaciones.
2. Comandos: `commands.test.mjs` primero falló por `ERR_MODULE_NOT_FOUND` de `server/commands.mjs`; pasó después sobre Firestore Emulator. La prueba adicional de sobrepago falló por `ERR_ASSERTION` antes del contador transaccional; ahora es verde. HTTP también prueba token de Auth Emulator y negación entre empresas.
3. UI: `Operations.test.tsx` primero falló por módulo ausente; luego pasa recorrido de cuatro marcas/consentimiento/salida y resolución motivada. No prueba un navegador físico ni la conexión conjunta completa.
4. Seguridad: `security.test.mjs` prueba rechazo de escritura directa, lectura cruzada y separación por rol. `npm run test:factory` termina verde desde `npm ci` y `npm audit --omit=dev` informa cero vulnerabilidades de producción en esta instalación. El smoke es HTTP/DOM, no Playwright.
