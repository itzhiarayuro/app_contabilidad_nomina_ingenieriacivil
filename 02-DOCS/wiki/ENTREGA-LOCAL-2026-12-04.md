# Entrega local — 4 de diciembre de 2026

## Auditoría inicial

Respaldo de código: `backup/antes-entrega-20261204` (`52f9fb5`). Respaldo privado de la exportación recuperada: `private-data/respaldo-entrega-20261204/`. No hay publicación ni migración cloud.

La exportación disponible corresponde a un estado anterior al último desarrollo. Una colección sin documento padre sigue existiendo: el documento `tenants/alpha` no existe, pero sus subcolecciones sí. El inventario debe enumerar referencias de documentos, incluso padres inexistentes.

Conteos iniciales recuperados, antes de las correcciones (los tenants de pruebas se enumeran por separado en el inventario privado):

| Colección en alpha | Registros |
|---|---:|
| anomalies | 7 |
| audit | 29 |
| consents | 3 |
| corrections | 1 |
| decisions | 1 |
| events | 6 |
| medical | 1 |
| members | 12 |
| obligations | 1 |
| paymentStates | 1 |
| payments | 1 |
| people | 1 |
| peopleCurrent | 1 |
| pilotCases | 1 |
| pilotDocuments | 3 |
| roleProfiles | 1 |
| shiftStates | 2 |

`beta` contiene 4 membresías. `alpha` no contiene contratos, horarios ni reglas laborales versionadas en esta exportación. No se inventan salarios, horarios, divisores ni tarifas para completar esos vacíos.

| Dato | Dónde está | Por qué no se ve | Solución |
|---|---|---|---|
| Expediente histórico | alpha/pilotCases | Superadministrador sin rutas de UI ni permiso de lectura | Navegación y lectura administrativa por empresa |
| Segundo expediente | Fuentes privadas anexa_2 | Ausente en la exportación recuperada | Recuperación aditiva desde las fuentes |
| Marcaciones del Excel/reloj | Dentro de pilotCases.days | No son eventos creados por la app | Consultables en Expediente; explicación en Auditoría de datos |
| Resumen de varias colecciones | Consultas de Operations | Promise.all descartaba todo al fallar una consulta | Recuperación independiente y aviso del área fallida |
| Versions y saldos iniciales | versions/openingBalances | Lista de áreas del cliente incompleta | Habilitar lecturas sujetas a reglas del servidor |
| Datos de beta | Otro tenant | Aislamiento deliberado | Entrar con cuenta y empresa beta; no mezclar empresas |
| Tarifas de alpha | No existen versiones recuperadas | No fueron guardadas en esta exportación | Mostrar pendientes; conservar solo parámetros demostrables del código |
| Personas frente a versiones | people y peopleCurrent | Conteo de entidades versus historial | Mostrar entidades en operación y registros en inventario |
| Pago y decisión históricos | payments/decisions | Los módulos tenían formulario, pero no lista de los registros consultados | Listas de historial de solo lectura con fecha, valor/resultado y referencia |
| Casos de prueba antiguos | Membresías/colecciones recuperadas | Algunas cuentas no son usuarios Auth vigentes | Conservar; no borrar ni presentar como empleados reales |

Pruebas de la primera corrección: UI de Superadministrador con expediente y consulta parcial fallida; comando de inventario permitido al administrador, denegado a empleado y a otra empresa. Resultados aprobados. La validación completa y los conteos finales se registran al cierre.

## Reglas y aprobación

`versions` es la fuente del motor. `baseline-engine-policy` traslada literalmente los parámetros que estaban en `shared/calculation.mjs`: franja 19–06, bases 360/720, interés 12, agrupación semanal, mínimo de días y corte de vencimiento. Esto conserva un comportamiento existente; no declara que esos valores estén jurídicamente aprobados. `baseline-pending-rules` registra las reglas ausentes con valores `null`. No se crean divisores ni tarifas laborales en alpha sin fuente.

El motor persistido recibe todas las versiones desde Firestore, selecciona la aplicable por fecha y conserva sus referencias en cada corrida/borrador. Los valores por defecto del módulo puro solo mantienen compatibilidad para pruebas y consumidores sin BD; el servidor siempre pasa las versiones de la base. Las funciones antiguas de demostración de `domain.ts` no son llamadas para calcular obligaciones o liquidaciones persistidas.

GH, Gerencia y Superadministrador consultan y proponen. Abogado consulta para revisar y decide. Superadministrador solo puede decidir si no existe Abogado activo en la empresa. `config` también crea propuestas, por lo que no queda una ruta antigua que publique directamente una regla. La marca visual conserva su comando independiente.

`ruleProposals` conserva valor previo, nuevo, motivo, fuente declarada, autor y vigencia; `ruleReviews` conserva las decisiones; una aprobación agrega un documento a `versions`. El servidor rechaza propuestas obsoletas, decisiones repetidas, calendarios inválidos, vigencias retroactivas y valores fuera de rangos técnicos. Una versión futura no desplaza la regla aplicable hoy. Los rechazos no crean versiones vigentes. La auditoría de comandos registra actor, fecha y resultado.

Los horarios y periodos son datos contractuales versionados por vínculo, se muestran con sus referencias y se administran desde sus módulos existentes. No se alteran salarios, horarios ni modos de pago para completar reglas generales faltantes. Las fórmulas, redondeos y limitaciones existentes se explican en el catálogo; una regla ausente no se presenta como implementada por el simple hecho de mostrarla.

Superadministrador gestiona perfiles con rol base Empleado/GH/Gerencia/Abogado/Superadministrador y alcances menores. Gerencia mantiene la gestión anterior de perfiles ordinarios, sin asignar ni retirar roles legales o de superadministración. Retirar roles deja la cuenta activa y sus datos conservados, pero sin acciones ni áreas. No se permite modificar el propio perfil administrador.

## Defecto heredado identificado y conservado

**Actualización posterior:** el nuevo plan autoriza corregir el cálculo. La entrega [Horas y liquidaciones como centro](HORAS-Y-LIQUIDACIONES-CENTRO.md) elimina el defecto siguiente y cambia su regresión a cero extras en una semana sin exceso. Lo descrito a continuación es antecedente de la entrega anterior.

La instrucción de esta entrega exige que los cálculos no cambien. La regresión detectó `week.slice(-0)`: una semana sin exceso puede clasificarse íntegra como extra. Se conserva y señala expresamente en Cálculo. No debe presentarse como liquidación correcta ni usarse para confirmar pagos.

Los cinco casos de referencia antes/después son: dos semanas con exceso sin duplicación (25 000 COP), jornada de siete horas sin exceso que conserva el defecto (87 500 COP), una extra diurna (12 500 COP), una extra nocturna (17 500 COP), y liquidación de treinta días (cesantías/prima 175 000 COP, intereses 1 750 COP, vacaciones 87 500 COP). Datos completamente sintéticos; no representan salarios del cliente. Una sexta prueba cambia la configuración inyectada y verifica que el resultado responde a ella.

## Arranque local

`npm run start:all` reutiliza el coordinador existente, conserva `dev:local` y añade cuentas ficticias de Abogado y Superadministrador sin reemplazar membresías existentes. La semilla agrega fuentes faltantes y respeta íntegramente expedientes ya existentes. Los servicios nuevos se crean fuera del grupo de señales de la terminal: Ctrl+C se procesa una sola vez y el coordinador espera la exportación, en vez de terminar al cumplir veinte segundos. Los procesos manuales reutilizados conservan su dueño y cierre original.

[Guía corta y demo de dos minutos](../../COMO-EJECUTAR.md). Se explica por qué los cuatro procesos siguen existiendo aunque se coordinen con un comando único.

## Verificación de navegador y datos recuperados

Chrome real, cinco perfiles de alpha: Empleado 6 módulos/1 expediente; GH 16/2; Gerencia 15/2; Superadministrador 19/2; Abogado 1/0. Total: 57 módulos recorridos. Sin excepciones de ejecución, sin respuestas HTTP fallidas y sin desbordamiento horizontal a 1440 px y 390 px. Capturas privadas e informe en `private-data/ui-evidence/`, nunca en Git. Script reproducible: `node scripts/verify-ui-local.mjs`, con Chrome local escuchando en 9222 y la app iniciada.

El inventario completo se regenera con `npm run audit:local` y queda en `private-data/inventario-local.json`. Incluye todas las colecciones descendientes, también bajo padres inexistentes, y un resumen de filas embebidas en expedientes. Tras recuperar fuentes: alpha contiene 2 personas, 2 expedientes, 3 documentos, 14 membresías; beta contiene 6 membresías. Se conservan todos los registros históricos. Hay 14 cuentas Auth en total y 6 membresías de alpha sin cuenta Auth asociada, procedentes de fixtures anteriores: no se borraron ni se fabricaron accesos para ellas.

El expediente multifuente conserva 291 días, 545 marcas crudas y 23 compensatorios sin cuantificar; el histórico conserva 210 filas, de las que 98 tienen marcaciones. La UI muestra días con evidencia o alertas, mientras el inventario cuenta todas las filas importadas. Es una diferencia de presentación, no pérdida de datos.

## Pruebas y archivos

- 22 pruebas UI; 12 pruebas Node de dominio/importación/arranque; semilla repetible y 28 pruebas de seguridad/comandos/HTTP: aprobadas. El último ensayo UI reprodujo primero la ausencia de historial en Pagos y Decisiones y verifica ambas listas después de la corrección.
- Lint, TypeScript/build, smoke de HTML/PWA y `git diff --check`: aprobados.
- Se detectaron timeouts reales por carga del host: el envoltorio `scripts/firebase-local.cjs` extiende la espera de inicio de Java de 60 a 180 segundos, sin modificar dependencias instaladas. Está acoplado al CLI 15.37.0 del lockfile y debe revisarse al actualizarlo. También se amplió la espera de importaciones diferidas en pruebas UI; no se cambió la lógica funcional para ocultar fallos.
- `websocket-driver` se actualizó de 0.8.0 a 0.8.3; auditoría de dependencias de producción: cero vulnerabilidades. La auditoría completa de herramientas de desarrollo mantiene 23 avisos (19 moderados, 1 alto y 3 críticos); su actualización global queda pendiente para no introducir cambios mayores en la entrega local.
- Permanece el aviso del chunk Firebase de unos 512 kB. No impide construir ni navegar.

Archivos principales: `shared/rules.mjs`, `shared/calculation.mjs`, `shared/access.mjs` (catálogo, parámetros y roles); `server/commands.mjs`, `server/rule-storage.mjs`, `server/private-import.mjs` (aprobación, auditoría y carga aditiva); `firestore.rules` (lecturas y protección); `apps/web/src/Rules.tsx`, `Profiles.tsx`, `Operations.tsx`, `PilotCase.tsx`, `localIdentity.ts`, `style.css` (pantallas); `scripts/dev-local.mjs`, `firebase-local.cjs`, `seed-local.mjs`, `seed-pilot.mjs`, `seed-reconciliation.mjs`, `audit-local.mjs`, `verify-ui-local.mjs`; `package.json`, `package-lock.json`; pruebas y configuración de espera; `TASK.md`, `README.md`, `COMO-EJECUTAR.md` y esta wiki.

Persistencia comprobada: cierre con exportación completa, arranque con `start:all` y comparación de conteos y SHA-256 de siete colecciones (personas, punteros, expedientes, documentos, versiones, propuestas y revisiones). Coinciden íntegramente antes y después. Evidencia privada: `durability-before.json` y `durability-after.json`.
