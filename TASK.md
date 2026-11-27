# Contrato de tarea: SRS para revisión de Gerencia

## Ampliación: conciliación multifuente para evaluar la herramienta (26 de noviembre de 2026)

**Rama:** `feature/ux-piloto-local`. **Datos:** exclusivamente emuladores y archivos privados ignorados; el expediente histórico permanece y el nuevo caso se incorpora de forma independiente.

### Resultado observable

Gestión Humana puede contrastar por persona el huellero, las planillas manuales y el control consolidado, identificar jornadas o marcas ausentes sin confundir ausencia de evidencia con ausencia laboral, y registrar tiempos compensatorios como movimientos trazables. La herramienta no decide por sí sola si un tiempo se paga o compensa.

### Fronteras públicas de prueba

1. **Dominio de conciliación:** recibe registros normalizados con origen, persona y fecha; produce cobertura, coincidencias, diferencias, faltantes documentales, posibles duplicados y un saldo compensatorio sin mezclar personas ni periodos.
2. **Expediente UI:** conserva el expediente histórico, permite seleccionar el nuevo caso y muestra por jornada la evidencia de cada fuente, el nivel de certeza y los compensatorios por separado.
3. **Importación privada:** procesa los formatos realmente encontrados, genera identificadores estables y puede repetirse sin duplicar casos ni reemplazar decisiones manuales existentes.
4. **Privacidad:** `docs/documentacion_anexa_2/` queda ignorado por Git y bloqueado por Vite; nombres, documentos y resultados privados no aparecen en fixtures, bundle ni logs.

### Criterios de aceptación

1. El huellero, las planillas y el Excel se conservan como fuentes distintas; cada dato presentado enlaza archivo, página/hoja/fila y fecha cuando el formato lo permita.
2. Una diferencia se clasifica como observada, ambigua o pendiente; no se inventan marcas ni se presume incumplimiento.
3. Los tiempos compensatorios registran fecha de causación, minutos, movimiento de crédito/débito, motivo, fuente y estado; no compensan automáticamente horas pagables.
4. El expediente anterior sigue disponible y sin pérdida de salario, argumentos o decisiones locales ya guardadas.
5. Primero falla una prueba pública por cada corte vertical y luego pasa con la implementación mínima.
6. La interfaz real se valida en escritorio y móvil, además de `npm run test:factory`.

### Fuera de alcance

Dictamen jurídico, aprobación automática de horas extra, modificación de los documentos fuente, nómina oficial, banco, PILA o despliegue cloud.

---

**Fecha:** 24 de noviembre de 2026  
**Rama:** `feature/srs-gerencia-2026`  
**Alcance:** documentación. No se implementa código ni se procesan datos laborales reales.

## Resultado esperado

Entregar una versión del SRS que Gerencia pueda revisar sin contar aún con un contrato individual del piloto. La versión original permanece como antecedente; la versión revisada es el documento de circulación.

## Criterios de aceptación

1. Expresa los objetivos, usuarios, flujos y alcance de MVP 1 y MVP 2.
2. Permite importar contratos y otrosíes, extraer y validar sus cláusulas, y configurar horarios, conceptos y reglas por empresa sin presumir que un PDF valida jurídicamente una cláusula.
3. Conserva la modalidad deseada de acumulación de extras como decisión pendiente de concepto específico del abogado; distingue causación, aprobación, exigibilidad y pago.
4. Especifica monitoreo de presencia durante bloques laborales mediante celulares personales por defecto y corporativos opcionales, con información previa, privacidad, excepciones y límite probatorio.
5. Hace revisables todas las novedades sin imponer revisión manual diaria de jornadas normales a GH o Gerencia.
6. Incluye proyección gerencial de costos por proyecto y separa estimación de pagos efectivamente conciliados.
7. Corrige contradicciones y errores matemáticos evidentes del borrador, e identifica decisiones concretas pendientes de Gerencia y asesoría jurídica.
8. Contiene criterios de aceptación verificables y fuentes primarias para las reglas legales usadas.

## Verificación

- Revisar que todas las secciones y anexos requeridos existan y estén enlazados.
- Comparar decisiones confirmadas por el usuario con la versión revisada.
- Verificar que no se haya modificado el Excel ni los documentos de origen.

Las pruebas TDD del protocolo aplican a funciones de producción; esta tarea solo cambia documentación.

---

# Ampliación del contrato: dirección UX antes de elegir stack

**Fecha:** 26 de noviembre de 2026  
**Rama:** `feature/srs-gerencia-2026`  
**Alcance:** investigación y diseño documental. No se implementa interfaz ni se elige stack.

## Resultado esperado

Crear `02-DOCS/wiki/DISENO-UX-RECOMENDADO.md` con una dirección de producto
propia para el SaaS, construida a partir de los patrones mejor sustentados del
laboratorio competitivo y de los flujos aprobables de `02-DOCS/wiki/SPEC.md`.

## Criterios de aceptación

1. Recomienda una combinación concreta y justificada; no cambia únicamente colores ni copia una marca completa.
2. Relaciona cada patrón adoptado con una necesidad del SRS para Gerencia.
3. Evalúa los diez proveedores e identifica qué adoptar, adaptar o descartar.
4. Define arquitectura de información por rol, superficies web/móvil/kiosco y pantallas prioritarias.
5. Define principios visuales, componentes, estados, recorridos críticos y criterios responsivos sin imponer tecnología.
6. Distingue evidencia observada, combinación propuesta e inferencia propia.
7. Conserva como pendientes las decisiones de stack, arquitectura, persistencia e integraciones.
8. Actualiza la wiki para que el documento quede enlazado como decisión viva.

## Verificación

- Contrastar la propuesta con `02-DOCS/wiki/SPEC.md` y el laboratorio competitivo.
- Comprobar enlaces y referencias locales.
- Confirmar que no se añadieron archivos de producción ni una selección de stack.

Las pruebas TDD no aplican porque el resultado de esta ampliación es exclusivamente documental.

---

# Ampliación del contrato: respuestas J1–J8 y decisión de Gerencia

**Fecha:** 26 de noviembre de 2026  
**Rama:** `feature/srs-gerencia-2026`  
**Alcance:** reconciliar respuestas de otra IA con decisiones expresas del dueño del producto; documentación únicamente.

## Criterios de aceptación

1. Mantener la opción empresarial de pagar extras al terminar el contrato, separada de la fecha máxima legal y con saldo/alerta de vencimiento visibles.
2. Corregir en el SRS teléfonos personales por defecto, equipo corporativo opcional, revisión de incapacidad por GH y eliminación de la ventana de 48 horas.
3. Registrar las decisiones J1–J8 y las afirmaciones no sustentadas de la respuesta de otra IA sin alterar el archivo fuente.
4. Mantener detenido el desarrollo hasta nueva decisión expresa sobre las alertas pendientes.

**Verificación:** comparar cambios con el mensaje del usuario, revisar enlaces locales y ausencia de código de producción. TDD no aplica a documentación.

---

# Ampliación del contrato: arquitectura Firebase del piloto

**Fecha:** 26 de noviembre de 2026  
**Rama:** `feature/srs-gerencia-2026`  
**Alcance:** documentación de arquitectura; no crear todavía recursos de nube ni escribir código de producción.

## Resultado esperado

Crear `02-DOCS/wiki/ARCHITECTURE.md` a partir del SPEC, el SRS revisado, el diseño UX y las decisiones expresas del dueño del producto. Debe permitir construir una aplicación funcional para Gerencia y GH con un caso piloto real cargado fuera de Git, sin inventar contratos ni dictámenes.

## Criterios de aceptación

1. Define componentes Firebase, cliente móvil Android/iOS, web, aislamiento multiempresa, permisos y ambientes.
2. Modela la secuencia contextual de botones, confirmación de acciones anómalas, modo sin conexión y correcciones sin sobrescribir hechos.
3. Activa ubicación solo en bloques de trabajo; la pausa de almuerzo y la salida final detienen la captura. Explica límites de teléfonos personales y consumo de servidor.
4. Especifica vistas simples de horas/extras/costos para Gerencia y GH con fuente y estado de cada cifra.
5. Separa valores importados, hallazgos del análisis técnico, reglas legales y decisiones pendientes; identifica contradicciones concretas con el concepto jurídico adjunto.
6. Actualiza los enlaces y decisiones vigentes de la wiki y del documento UX.
7. Registra el método `clonacion_os` pedido para la futura implementación y su verificación pendiente.

## Verificación

- Revisar rutas y enlaces locales, referencias técnicas y jurídicas, y coherencia con lo confirmado por el usuario.
- Comprobar que no se creó una app ni un proyecto Firebase por presentar la arquitectura.

Las pruebas TDD aplicarán cuando se implemente código; esta ampliación solo cambia documentación.

---

# Ampliación del contrato: cierre de alertas jurídicas previo al desarrollo

**Fecha:** 26 de noviembre de 2026  
**Rama:** `feature/srs-gerencia-2026`  
**Alcance:** identificar y documentar las discrepancias; no desarrollar, crear recursos Firebase ni presentar un dictamen como cerrado.

## Criterios de aceptación

1. Distinguir el conflicto del pago diferido frente al artículo 134 CST de las contradicciones internas del expediente.
2. Registrar cada alerta, fuente primaria, hecho faltante y pregunta resoluble en `02-DOCS/wiki/CONSULTA-JURIDICA-BLOQUEANTE.md`.
3. Entregar un encargo copiable para investigación con otra IA y exigir revisión jurídica del resultado.
4. Marcar explícitamente detenida la implementación hasta el cierre documentado de todas las alertas.

**Verificación:** cotejar la matriz con SPEC, SRS y anexos; comprobar enlaces locales y que solo haya cambios documentales. TDD no aplica porque no se escribe función de producción.

---

# Contrato de implementación: aplicación web PWA end-to-end

**Fecha:** 26 de noviembre de 2026  
**Rama base:** `feature/srs-gerencia-2026`  
**Entrega:** aplicación web instalable en iOS/Android y usable desde escritorio, desarrollada por cortes verticales verificables.

## Decisiones cerradas

1. Una sola aplicación React + TypeScript, responsiva y PWA; no se mantiene un cliente Flutter separado.
2. La aplicación se instala desde el navegador mediante manifiesto y service worker. La ubicación periódica solo se declara verificable mientras la plataforma web pueda observarla.
3. Firebase Emulator Suite es el entorno inicial. No se despliega ni se crean recursos productivos sin una autorización posterior.
4. Los datos y documentos reales de clientes viven exclusivamente en bases y almacenamiento interno; nunca en Git, fixtures, logs ni prompts de agentes.
5. La empresa configura pago de extras quincenal o al finalizar el contrato. El producto conserva causación, vencimiento, pagos y saldo sin bloquear el desarrollo.
6. Nombre, logo, colores, textos y políticas son configuración de marca blanca administrable dentro de la aplicación.
7. El desarrollo queda habilitado. Las revisiones jurídicas pendientes se representan como estados y advertencias específicas, no como un bloqueo general del producto.

## Cortes de entrega

1. Línea base Git segura, monorepo, calidad y ejecución local.
2. Design system, PWA instalable y configuración de marca blanca.
3. Multiempresa, autenticación, invitaciones, roles y aislamiento.
4. Personas, contratos, horarios, sedes y proyectos.
5. Libro de eventos, cuatro marcaciones, modo offline y evidencia de ubicación.
6. Anomalías, correcciones, bandejas de Supervisor/GH/Gerencia y auditoría.
7. Motor temporal y económico versionado, extras, modalidades de pago y saldos.
8. Importación protegida, costos por proyecto, reportes y borrador de liquidación.
9. Accesibilidad, seguridad, rendimiento, exportación, respaldo y recorridos E2E.

## Interfaces públicas de prueba

- **PWA/UI:** recorridos observables de Empleado, Supervisor, GH, Gerencia y Super Admin mediante navegador.
- **Dominio:** comandos y resultados puros para jornadas, intervalos, anomalías, obligaciones y pagos.
- **Seguridad:** reglas Firebase verificadas contra accesos entre empresas y roles.
- **Sistema:** `npm run test:factory` ejecuta formato, lint, tipos, unitarias, reglas, build y smoke/E2E definidos para el corte.

## Criterios de aceptación globales

1. La aplicación funciona sin Docker y se ejecuta desde este repositorio.
2. Es instalable como PWA en navegadores compatibles y degrada de forma explícita cuando una capacidad móvil no está disponible.
3. Ninguna empresa puede leer, buscar, exportar o modificar datos de otra.
4. Los eventos originales no se sobrescriben; correcciones y decisiones quedan enlazadas y auditadas.
5. Datos reales del piloto se cargan por un proceso privado, reproducible y excluido de Git.
6. Cada corte empieza con una prueba roja y termina con `npm run test:factory` verde.
7. La documentación viva refleja la arquitectura realmente implementada.

## Corte vertical 1 — demo PWA local (26 de noviembre de 2026)

**Alcance de esta entrega:** únicamente una interfaz demostrativa local, sin autenticación, persistencia, GPS, cálculo laboral, Firebase ni datos de clientes. Las decisiones de arquitectura de los cortes posteriores no son capacidades implementadas.

**Interfaces de prueba:** UI accesible observada por rol y configuración de marca; comandos npm (`dev`, `build`, `test:factory`) y respuesta HTTP del sitio compilado.

**Criterios de aceptación del corte:**

1. Workspace npm con aplicación React/TypeScript/Vite, arranque y compilación locales.
2. Selector demo de los cinco roles; cada selección presenta su pregunta principal y contenido propio sin afirmar operaciones aún inexistentes.
3. Nombre, monograma y dos colores editables en memoria; el cambio afecta encabezado, navegación y dashboard, sin alterar colores semánticos.
4. Manifiesto, iconos locales y service worker ofrecen instalación en navegadores compatibles y shell offline tras una visita; las pruebas no requieren servicios remotos.
5. `npm run test:factory` ejecuta lint, typecheck, unitarias de UI, build y smoke HTTP de los artefactos PWA.
6. Solo fixtures ficticios y anónimos; README y wiki distinguen demo de arquitectura futura.

---

# Corte vertical 2 — identidad multiempresa local (26 de noviembre de 2026)

**Rama:** `feature/identity-tenant-corte-02`. Solo este worktree; sin cloud, deploy, Docker, push ni datos reales.

**Interfaces de prueba acordadas por el contrato global:** reglas Firestore ejecutadas en Emulator Suite (capturan accesos cruzados y cambios de rol, no sustituyen controles de SDK servidor); UI observable de acceso/invitación y selector DEMO (captura claridad del estado, no autentica en producción); `npm run test:factory` y smoke PWA (capturan reproducibilidad local, no instalación física).

**Criterios de aceptación exactos:**

1. `npm run emulators` inicia solo Auth y Firestore con proyecto ficticio; `npm run test:security` los arranca y detiene automáticamente para probar reglas sin credenciales ni red de Firebase productivo.
2. Membresías `tenants/{companyId}/members/{uid}` con rol Empleado, Supervisor, GH o Gerencia; invitaciones `tenants/{companyId}/invitations/{id}` solo de lectura para destinatario autenticado, y administración de identidad del SaaS separada. Ningún cliente puede crear, cambiar o borrar membresías, invitaciones ni privilegios; el alta/aceptación efectiva queda reservada a backend futuro.
3. Reglas cerradas por defecto: empleado solo su ficha y hechos propios; Supervisor ve hechos operativos de su empresa, no compensación ni salud; GH ve su empresa, incluida salud y compensación; Gerencia ve hechos y compensación, no soportes de salud; Super Admin no lee datos laborales sin mecanismo excepcional futuro. Ningún rol cruza empresas ni adquiere permisos cambiando campos del documento.
4. UI conserva diseño y marca del corte 1, añade acceso local e invitación informativa, selector de identidad DEMO marcado como simulación sin otorgar permisos; no afirma que se enviaron invitaciones ni que inició sesión.
5. Pruebas contra lectura/lista/escritura cruzada, escalamiento de rol, suplantación y acceso anónimo. Fixtures enteramente ficticios.
6. `npm run test:factory` pasa lint, tipos, UI, reglas/emulador, build y smoke PWA; README y wiki documentan comandos y límites verificados.

**Orden TDD:** contrato → prueba roja de reglas/UI → implementación mínima → factory verde.

---

# Contrato consolidado — Cortes 3–9 (MVP local, 26 de noviembre de 2026)

**Rama de entrega:** `feature/mvp-local-complete`. Solo Firebase Emulator Suite, fixtures alpha/beta `.invalid`; sin cloud, datos privados, Docker ni despliegue.

## Seams públicos y criterios observables

| Seam | Contrato observable |
|---|---|
| UI React/PWA | La identidad autenticada en Auth Emulator y membresía activa gobiernan navegación y consultas; empleado marca cuatro estados con confirmación final, cola offline visible y consentimiento previo a solicitar ubicación. GH resuelve casos; Gerencia decide extras; marca de tenant persiste. No se presenta GPS de fondo como garantizado. |
| Dominio puro | Entrada explícita de reloj, zona America/Bogota, contratos/reglas vigentes, eventos y pagos. Intervalos cruzan medianoche, franjas, semana y vigencia sin doble contabilización; COP/minutos enteros y redondeo documentado. Prima proporcional incluso en vínculos menores a seis meses; incertidumbre jurídica bloquea la afirmación de valor definitivo. |
| Reglas Firebase | Lectura por tenant/rol/propietario y categoría; ninguna escritura sensible de cliente, incluidas auditoría y liquidación aprobada. Pruebas alpha/beta y escalamiento. |
| Comandos servidor | Auth Emulator autentica; cada comando valida membresía, tenant, rol, secuencia, `eventId`, justificación y bloqueo histórico en transacción. `receivedAt` lo asigna servidor; auditoría append-only. Ninguna aprobación propia. |
| Sistema | Instalación limpia `npm ci`; `test:factory` cubre lint, tipos, unitarias, seguridad/integración con emuladores, build, smoke HTTP/DOM y auditoría de dependencias de producción. |

## Capacidades mínimas

1. Configuración versionada y tipos validados: personas, contratos, horarios, sedes, proyectos, consentimiento, jornadas, eventos, anomalías, correcciones, decisiones, reglas, corridas, obligaciones, pagos, asignaciones, importaciones y liquidaciones.
2. Comandos locales para configuración, jornada, corrección, resolución, extras, pago, importación y borrador/aprobación/reversión de liquidación; hechos originales no editables.
3. Evidencia de ubicación limitada: cálculo puro de radio y precisión, informativo/restrictivo, no verificable nunca equiparado a ausencia.
4. Cálculo propuesto y trazable; separar registrado, reconocido, ordinario, extra propuesta/aprobada, causado, pagado y saldo. FIN_CONTRATO conserva vencimiento y alerta.
5. CSV/JSON anónimo con preview y errores por fila; confirmación de saldo inicial; CSV de asistencia/extras/saldos/costos; PDF/Excel completos expresamente pendientes.
6. Pruebas rojas registradas por capacidad antes de escribir la función de producción correspondiente y pruebas verdes posteriores. No snapshots ni pruebas de privados.

**Exclusiones:** nómina completa, PILA, nómina electrónica, banca, biometría, cloud. Las funciones de servidor equivalentes corren únicamente con emuladores locales; no se afirma idoneidad jurídica ni verificación física de GPS/instalación móvil.

---

# Cierre del MVP local — contrato de aceptación (26 de noviembre de 2026)

**Rama:** `feature/mvp-local-complete`. **Seams confirmados:** comando HTTP autenticado y documentos Firestore observables; UI React por rol; dominio puro compartido; reglas del emulador; `test:factory`. Sin navegador físico, cloud ni datos personales reales.

1. `calculateRun` usa contrato, horario, eventos y regla versionada del tenant; registra corrida y obligación COP append-only, vencimiento independiente del modo y anomalías, sin doble cómputo diario/semanal.
2. CRUD de personas, contratos, horarios, sedes y proyectos por versiones enlazadas, validación de tenant, fechas, COP, porcentajes, roles y bloqueo de contratos liquidados; formularios funcionales por módulo.
3. CSV y JSON anónimos se previsualizan, validan, guardan y confirman desde UI; saldo inicial append-only e idempotente.
4. Reportes CSV distintos de asistencia, extras/saldos y costos; evidencia SHA-256 del servidor; autorización por rol y selector UI.
5. Borrador de liquidación calcula conceptos del contrato/obligaciones; prima proporcional; aprobación por otro actor; bloqueo histórico; reversión crea versión motivada.
6. Anomalías de secuencia, offline, ubicación, festivo, cierre e incapacidad conservan hechos sin sanción automática.
7. E2E HTTP de emuladores, servidor, Auth empleado/GH y Firestore final integrado a `test:factory`; suite limpia con `npm ci`, diff check y auditoría.
8. Cola mínima sin coordenadas y con vencimiento; README/wiki distinguen implementado y límites físicos reales.

**Orden TDD:** una prueba pública roja, implementación mínima verde, siguiente corte vertical; evidencia registrada en wiki. No push ni deploy.

## Corrección operativa: seed local repetible

1. `npm run seed:local` puede ejecutarse más de una vez contra los mismos emuladores sin fallar por correos existentes.
2. Una repetición conserva el mismo usuario por correo, renueva una clave efímera y repara su membresía ficticia mediante escritura idempotente.
3. Una prueba de integración ejecuta dos semillas consecutivas y comprueba ocho usuarios únicos y ocho membresías activas.
4. Solo la clave impresa por la última ejecución permanece vigente.

## Corrección operativa: acceso real desde navegador y arranque único

1. La app y las herramientas usan una sola versión compatible del SDK Firebase; un navegador real puede registrar Auth, iniciar sesión y leer la membresía.
2. `npm run dev:local` comprueba puertos, reutiliza servicios activos, levanta únicamente los faltantes y ejecuta una sola semilla visible.
3. El comando informa `http://localhost:5173`, empresa/correo y que solo la última clave impresa es válida.
4. Una prueba automatizada cubre la detección de puertos abiertos/cerrados; la evidencia de navegador comprueba que aparece `Operación local` y el módulo `Hoy`.

## Experiencia operativa y caso privado local — 26 de noviembre

Decisiones confirmadas: sin tour; perfiles iniciales Empleado, Gestión Humana y Gerencia; cuatro acciones visibles de jornada, con advertencia/confirmación cuando sean atípicas; configuración de perfiles para marca blanca. El caso real se importa a la BD local desde fuentes ignoradas por Git.

1. El ingreso abre una sola aplicación funcional, sin selector de rol que simule permisos ni paneles antiguos de demo.
2. Empleado puede registrar llegada, almuerzo, regreso y salida final sin imponer almuerzo. Las acciones irregulares conservan el hecho y abren alerta; la salida se confirma. Ubicación detenida durante almuerzo/salida.
3. Navegación agrupada, controles alineados y adaptables a 390/1440 px; empleado consulta horas, pagos y pendientes; GH y Gerencia usan sus módulos autorizados.
4. Importador XLSX/DOCX local conserva archivo, SHA-256, hoja/celda, valores guardados, fórmulas y texto de análisis. No introduce datos reales en código, fixtures, bundle, capturas versionadas ni documentación pública.
5. Caso precargado con filtros mensuales, detalle de marcaciones, comparación matemática contra el Excel y fuentes. Reclamaciones de un análisis se identifican como tales; la carta original no se inventa.
6. Salario y pagos sin fuente se muestran pendientes, nunca cero ni dinero adeudado confirmado. GH puede documentar base salarial y procedencia localmente.
7. Gerencia crea perfiles con alcances y los asigna a cuentas existentes; servidor y lecturas aplican límites además del rol base. No hay autoescalamiento desde empleado.
8. Interfaces de prueba ya acordadas: UI accesible de Empleado/GH/Gerencia; importador de archivos → registros trazables; comandos autenticados → resultado/denegación; comparación por día → cifras de referencia reproducibles. Se mantienen pruebas de aislamiento y e2e HTTP.
9. Validación en navegador real del ingreso y caso privado, más capturas privadas en tamaños móvil/escritorio. Documentación viva y resultados explícitos.
