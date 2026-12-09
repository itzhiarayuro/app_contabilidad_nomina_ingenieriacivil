# Contrato de tarea: SRS para revisión de Gerencia

## Fase 4 — Campos personalizables por empresa (`customFields`) (8 de diciembre de 2026)

**Rama:** `feature/saas-fase-1-tenants`. **Fronteras públicas:** `shared/custom-fields.mjs`, comando `customFields` en `server/commands.mjs`, validación/lectura en `server/payroll-workspace.mjs`, y renderizado dinámico en `apps/web/src/PayrollWorkspace.tsx` + `apps/web/src/CustomFieldsConfig.tsx`.

### Resultado observable

Cada empresa puede definir campos personalizados (`text`, `number`, `date`, `select`) para **Personas**, **Contratos**, **Sedes** y **Proyectos**. Los valores se validan en servidor, se almacenan bajo `customFields` en Firestore y se renderizan dinámicamente en formularios y tablas sin alterar ni acoplar el motor determinista de horas y liquidaciones (`shared/calculation.mjs`, `shared/payroll.mjs`, `shared/rules.mjs`).

### Criterios de aceptación

1. **Definición de esquema por empresa:** `tenants/{companyId}/settings/customFields` almacena las definiciones por entidad (`people`, `contracts`, `sites`, `projects`) mediante el comando `customFields` (`Gerencia` y `Superadministrador`), validando `key`, `label`, `type` (`text|number|date|select`), `options` y `required`.
2. **Validación y persistencia aislada:** `payrollSave` (`person`, `contract`, `catalog` para `sites`/`projects`) y `upsertPerson`/`upsertContract`/`upsertSite`/`upsertProject` validan y sanitizan `record.customFields` según la definición de esa empresa; `payrollRead` retorna `customFields` en `WorkspaceData`.
3. **Motor determinista intacto:** ninguna fórmula de horas, extras, recargos ni liquidaciones lee ni modifica su resultado por la presencia de `customFields`.
4. **UI dinámica:** `Configuración → Campos` permite gestionar las definiciones; los formularios y tablas de Personas, Contratos, Sedes y Proyectos renderizan dinámicamente cada campo y sus valores.
5. **TDD:** `tests/custom-fields.test.mjs` y `apps/web/src/CustomFields.test.tsx` fallan antes de implementar y pasan luego junto con `npm run test:factory`.

---

## Fase 3 — Marca blanca inmersiva antes y después del login (8 de diciembre de 2026)

**Rama:** `feature/saas-fase-1-tenants`. **Fronteras públicas:** `settings/brand` en `firestore.rules`, comando `brand` en `server/commands.mjs`, endpoint público `GET /api/brand` (`server/api-handler.mjs`) y experiencia de marca en `apps/web/src/App.tsx`, `apps/web/src/localIdentity.ts` y `apps/web/src/PayrollWorkspace.tsx`.

### Resultado observable

Cada empresa presenta su identidad visual (logo/imagen, nombre, iniciales, colores primario y de acento, subtítulo y textos de bienvenida) **desde la pantalla de login** y a lo largo de toda la sesión, resolviendo automáticamente la empresa por parámetro `?empresa=<slug>` o dominio configurado (`customDomain`), sin exponer ningún dato laboral antes de autenticarse.

### Criterios de aceptación

1. **Lectura pública segura de `settings/brand`:** `firestore.rules` permite `get` público únicamente en `tenants/{companyId}/settings/brand` (nunca `list` ni otras colecciones); `GET /api/brand?empresa=<slug>&domain=<host>` resuelve la marca pública por slug o dominio personalizado.
2. **Validación en servidor (`brand`):** `server/commands.mjs` valida `name`, `primary`, `accent`, `logoUrl` (`https://...` o `data:image/*` ≤ 200 KB), `welcomeTitle`, `welcomeSubtitle`, `tagline` y `customDomain`.
3. **UI inmersiva:** `App.tsx` lee `?empresa=<slug>` o `window.location.hostname`, prellena el campo `Empresa`, carga y aplica marca blanca (colores CSS `--brand`/`--accent`, logo, nombre y textos de bienvenida) antes del login y la actualiza en vivo al cambiar de empresa o guardar cambios en `Configuración → Marca`.
4. **TDD:** `tests/brand.test.mjs` y `apps/web/src/App.test.tsx` fallan antes de implementar y pasan luego junto con `tests/security.test.mjs`.

---

## Fase 2 — Onboarding autoservicio para clientes nuevos (8 de diciembre de 2026)

**Rama:** `feature/saas-fase-1-tenants`. **Fronteras públicas:** `POST /api/onboard` (`server/onboarding.mjs` + `server/api-handler.mjs`) y flujo de registro en `apps/web/src/App.tsx` / `apps/web/src/localIdentity.ts`.

### Resultado observable

Un cliente nuevo puede registrar su empresa desde la pantalla de acceso sin intervención manual del Superadministrador: crea su cuenta (o usa una existente autenticada), define el nombre y código único (`slug`) de su empresa, queda automáticamente como `Gerencia` de ese espacio (aislado de otros tenants y sin permisos de `platformAdmins`), y recibe su código y enlace directo compartible (`?empresa=<slug>`).

### Criterios de aceptación

1. **Endpoint `/api/onboard`:** exige ID token válido de Firebase Auth, valida `companyId` (`^[a-z0-9-]{2,40}$`, rechazando slugs reservados o ya existentes con documentos o subcolecciones), crea `tenants/{companyId}`, `settings/brand`, `employers/principal` y `members/{uid}` con rol `Gerencia` (nunca `platformAdmins` ni `Superadministrador`), y registra `platformAudit`.
2. **UI de registro autoservicio:** `App.tsx` ofrece alternar a «Crear espacio para mi empresa», sugiere el slug desde el nombre, ejecuta el registro y muestra el código generado, enlace `?empresa=<slug>` y acceso inmediato al espacio como `Gerencia`.
3. **TDD:** `tests/onboarding.test.mjs` y `apps/web/src/App.test.tsx` fallan antes de implementar y pasan luego sin romper la suite existente.

---

## Fase 1 — SaaS multiempresa: Gestión de empresas (Superadmin) y migración de `alpha` (8 de diciembre de 2026)

**Rama:** `feature/saas-fase-1-tenants`. **Fronteras públicas:** API de plataforma (`/api/platform` vía `server/tenants.mjs` y `server/api-handler.mjs`), reglas de Firestore (`firestore.rules`), semillas (`seed-local.mjs`, `seed-prod.mjs`) y módulo exclusivo `Empresas SaaS` (`TenantAdmin.tsx` en `PayrollWorkspace.tsx` / `App.tsx`).

### Resultado observable

El Superadministrador de plataforma (`platformAdmins/{uid}`) puede listar todas las empresas (`tenants`), crear empresas nuevas, editar/renombrar empresas existentes, cambiar de empresa activa sin perder sesión, previsualizar y ejecutar de forma segura la migración (`copy` o `move`) de los datos existentes de `alpha` hacia una empresa nueva o existente, y eliminar empresas con confirmación explícita, sin que perfiles ordinarios (`Empleado`, `GH`, `Gerencia`, `Abogado` o `Superadministrador` sin `platformAdmins`) puedan acceder a estas operaciones.

### Criterios de aceptación

1. **Autorización de plataforma:** `listTenants`, `createTenant`, `updateTenant`, `deleteTenant`, `previewTenantMigration` y `migrateTenant` rechazan cualquier actor que no tenga `platformAdmins/{uid}.active === true`, manteniendo `allow read, write: if false` en `tenants/{companyId}` y `platformAudit/{id}` en `firestore.rules`.
2. **CRUD de empresas (`tenants`):** `listTenants` descubre tanto documentos `tenants/{id}` como subcolecciones heredadas sin documento padre (`alpha`, `beta`); `createTenant` valida ID/slug (`^[a-z0-9-]{2,40}$`), crea `tenants/{id}`, `settings/brand` y membresía del creador; `updateTenant` actualiza `name`, `slug`, `status`, `notes` y opcionalmente sincroniza `settings/brand.value.name`; `deleteTenant` exige confirmación exacta del `companyId` y motivo, impide borrar la empresa de sesión activa y elimina recursivamente subcolecciones anidadas.
3. **Migración segura de `alpha`:** `previewTenantMigration` retorna conteos por subcolección (incluidas subcolecciones anidadas como `importBatches/*/rows` e `importFiles/*/chunks`) y colisiones en destino; `migrateTenant` soporta `mode: 'copy'` y `mode: 'move'` con estrategia de conflictos (`fail` por defecto si hay colisiones, `skip` u `overwrite`), reescribe `companyId` en cada documento migrado (incluidos `members` y `emailBindings`), verifica conteos antes de limpiar origen en `move`, garantiza idempotencia por `eventId` y registra `platformAudit/{eventId}`.
4. **UI exclusiva y cambio de contexto:** Solo usuarios con `isPlatformAdmin === true` ven `Empresas SaaS`; la UI exige previsualizar antes de migrar y escribir el ID para eliminar, y permite cambiar a una empresa destino sin reloguear.
5. **TDD y verificación:** Las pruebas (`tests/tenants.test.mjs`, `apps/web/src/TenantAdmin.test.tsx`, `apps/web/src/App.test.tsx`) fallan antes de implementar el código de producción y pasan luego junto con `npm run test:factory`.

### Fuera de alcance (fases siguientes)

Onboarding autoservicio (Fase 2), marca blanca previa al login / `?empresa=` (Fase 3) y campos personalizados `customFields` (Fase 4).

---

## Despliegue a producción en Firebase (`appgheasy.firebaseapp.com`) y vinculación por correo (7 de diciembre de 2026)

**Rama:** `feature/entrega-local-reglas-auditoria`. **Proyecto Firebase:** `appgheasy` (`https://appgheasy.firebaseapp.com`). **Repositorio:** `https://github.com/itzhiarayuro/app_contabilidad_nomina_ingenieriacivil`.

### Resultado observable

La aplicación web se publica en Firebase Hosting (`appgheasy.firebaseapp.com`), conectada a Cloud Firestore y Firebase Authentication de `appgheasy`, con el backend de comandos publicado en Cloud Functions (`/api/**`) y todos los datos existentes de `alpha` cargados en Firestore. Cuando el administrador crea un usuario en Firebase Auth por correo electrónico (iniciando por `mekanalisis@gmail.com` como `Superadministrador`), al iniciar sesión por primera vez su `uid` se vincula automáticamente a su membresía y registros existentes (`people`, `pilotCases`, `operationalFacts`, etc.).

### Criterios de aceptación

1. `localIdentity.ts` soporta configuración de producción vía variables `VITE_FIREBASE_*` (sin emuladores y con persistencia local) y conserva el modo emulador loopback cuando no hay configuración cloud.
2. El endpoint `/api/claim` (respaldado por `server/claim.mjs`) verifica el ID token de Firebase Auth y vincula automáticamente `tenants/{companyId}/emailBindings/{email}` al nuevo `uid` en `members/{uid}`, actualizando `ownerUid` de los registros asociados cuando corresponda.
3. Cloud Functions (`functions/index.js`) expone `/api/command` y `/api/claim` usando la lógica de `server/commands.mjs` y `server/claim.mjs`, y `firebase.json` enruta `/api/**` y el SPA en Hosting.
4. `scripts/seed-prod.mjs` migra los datos locales existentes de `alpha` a `appgheasy` Firestore y pre-registra `mekanalisis@gmail.com` como `Superadministrador`.
5. Todas las pruebas unitarias, de seguridad y build pasan; la wiki documenta la arquitectura de producción y se abre PR hacia `main`.

---

## Entrega de liquidación de Jonathan con revisión manual de almuerzos (4 de diciembre de 2026)

**Rama:** `feature/entrega-local-reglas-auditoria`. **Fronteras públicas ya acordadas:** cálculo puro de liquidación, comando autenticado de liquidación y pantalla de GH/Gerencia. **Datos:** pruebas sintéticas; el expediente privado y las marcaciones originales no se modifican.

### Resultado observable

GH abre la ficha de Jonathan, registra salario, fechas, auxilio, novedades y pagos con sus soportes, y obtiene un borrador por concepto y período. La app calcula con los datos aportados y señala cualquier faltante. Las nueve pausas de almuerzo sin marcas siguen pendientes para corrección manual del usuario y no se convierten en horas netas confirmadas.

### Criterios de aceptación

1. Un período que abarque solo el 28 de febrero cuenta un día; un cambio salarial vigente el día 31 no bloquea ni aumenta el total comercial de un mes completo.
2. Un auxilio de transporte desconocido deja pendientes las bases que lo requieren, con motivo visible; un auxilio documentado como cero se admite sin confundirlo con dato faltante.
3. Ningún salario ingresado hoy se aplica retroactivamente a horas o prestaciones sin fecha de vigencia y fuente documentada.
4. El borrador distingue prestaciones calculables, extras pendientes por almuerzos y pagos previos sin soporte. No habilita un neto final ni cierre con datos incompletos.
5. Prueba pública fallando antes de cada corrección del motor, luego pasando; validación del recorrido local sin mutar datos reales y actualización de la wiki.

---

## Cerrar almuerzos pendientes de Jonathan desde Personas → Horas (4 de diciembre de 2026)

**Frontera pública:** fila pendiente del recálculo de Jonathan → formulario de corrección → comando `correctHours` y lectura de la semana recalculada.

**Criterios de aceptación:** cada día de Jonathan con `Revisar almuerzo` ofrece una acción directa para registrar la salida y el regreso; el formulario muestra las cuatro horas para resolver también filas cuyo Excel guardó `00:00–00:00` antes del único bloque real. Requiere motivo y orden cronológico, conserva las marcas originales en el historial y no declara cerrado el día si continúa pendiente. Al guardar, vuelve a cargar la ficha y actualiza trabajado, extras, semana y comparación. No agrega este atajo a otras personas.

## Corrección: columnas de Jonathan en Personas → Horas (4 de diciembre de 2026)

**Frontera pública de prueba:** ficha de persona → pestaña Horas → selector del recálculo enlazado a su expediente histórico.

**Criterios de aceptación:** al seleccionar el recálculo de Jonathan, la tabla muestra `Cálculo según Jhonatan`, `Cálculo app`, argumento/fuente, diferencia, conclusión y motivo por fecha usando el expediente histórico enlazado. La ficha de cualquier otra persona conserva la tabla general. La comparación debe funcionar aunque la respuesta del servidor omita el campo derivado `jonathanComparison`, siempre que incluya ambos expedientes y los argumentos de origen.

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
# Entrega local: auditoría, reglas y arranque — 2026-12-04

Orden: auditoría de datos → reglas y permisos → arranque y demo.

Respaldo previo: rama `backup/antes-entrega-20261204` desde `52f9fb5` y copia privada `private-data/respaldo-entrega-20261204/` de la exportación local existente. Trabajo en `feature/entrega-local-reglas-auditoria`.

## Criterios de aceptación

- Inventario recursivo de todas las colecciones locales, conteos y diferencias de visibilidad documentados, sin borrar ni sobrescribir expedientes.
- Superadministrador accede a datos de su empresa y gestiona perfiles/asignaciones/retiros con auditoría; no hay acceso cruzado entre empresas.
- Reglas y configuración solo accesible a GH, Gerencia, Superadministrador y al Abogado para su función de revisión legal. Empleado y otros roles quedan bloqueados también en servidor/Firestore.
- Catálogo de reglas existentes conserva valores y vigencias originales. Reglas sin evidencia o no implementadas muestran «Pendiente de validación legal», sin inventar tarifas.
- Ediciones crean propuestas; aprobación legal genera versión con fecha y auditoría. Superadministrador solo aprueba si no existe abogado activo. Se conservan versiones y se rechazan propuestas obsoletas.
- El motor lee parámetros versionados de configuración; cinco ejemplos de regresión conservan resultados anteriores.
- Un comando `npm run start:all`, guía corta con cuentas por rol y guion de demo de dos minutos.
- Pruebas de cada tarea y recorrido real local, sin exponer fuentes privadas en Git.

## Fronteras de prueba autorizadas por la solicitud

Comandos autenticados y lecturas Firestore (permisos y visibilidad); funciones públicas de cálculo (paridad de resultados); pantallas operativas (navegación, propuestas y roles); proceso local (arranque y cierre). TDD en ciclos por comportamiento, conservando los tests existentes.

## Recálculo independiente de marcaciones de Jonathan — 4 de diciembre de 2026

Las marcaciones del archivo de control son registros de la empresa. El recálculo no usa las columnas de horas totales, referencias legales ni extras del Excel, ni las conclusiones del análisis aportado. El expediente anterior se conserva como antecedente. El nuevo resultado se importa como una revisión independiente de la misma fuente privada.

### Criterios de aceptación

1. Cada fecha con marcaciones conserva las cuatro horas originales y la referencia de hoja/fila; el tiempo observado se obtiene exclusivamente de intervalos cronológicos de esas marcaciones, en minutos enteros.
2. Una pausa registrada inferior a una hora conserva su duración real. Si un intervalo de más de seis horas carece de pausa comprobable, la jornada neta queda pendiente y se presenta el intervalo marcado; no se inventa un descuento. Los días breves sin pausa se calculan con las horas marcadas.
3. La vista diaria muestra dos escenarios: horario conocido de oficina 1 y horario variable de campo. Ninguno asigna retroactivamente la sede efectiva de Jonathan. El escenario de campo no activa todavía banco de horas entre meses, reservado para V2.
4. La jornada legal se determina por la fecha del trabajo, con semanas de lunes a domingo que atraviesan los cambios de mes; los excesos diario y semanal se presentan sin sumarlos dos veces. Trabajo nocturno y en domingo/festivo queda identificado por su intervalo y fecha.
5. El trabajo registrado durante una incapacidad permanece en la jornada; la novedad médica se evalúa por separado. Las salidas a las 23:59 se conservan como últimas marcas comprobables y cualquier continuación se incorpora solo con evidencia/corrección posterior.
6. La importación privada es aditiva e idempotente; no sobrescribe el expediente anterior ni los datos salariales documentados. No se crea una deuda monetaria sin salario, contrato, asignación histórica de oficina/campo y demás datos de pago.
7. La pantalla permite filtrar por mes y pendientes, abrir una fecha, ver fórmula y fuentes y exportar la revisión. Pruebas de importación y de vista cubren casos normales, pausa corta, pausa faltante, límite legal histórico y 23:59.

### Fronteras de prueba

Importador OOXML → caso recalculado trazable; caso recalculado → vista diaria pública. La carga visual de la nueva revisión espera la respuesta sobre pausas sin marcar y salidas 23:59 solicitada al dueño del producto.

## Implementación autorizada: horas y liquidaciones como centro

### Finalización: cálculo compartido y liquidación integral

Fronteras ya acordadas: cálculo puro, comandos autenticados con persistencia y pantalla de GH/Gerencia. Criterios: vigencias legales por fecha en todas las rutas, reglas aprobadas compartidas y trazables, sin cambiar liquidaciones cerradas; cálculo por concepto con días y bases independientes, pagos previos y deducciones documentados, neto pendiente cuando falte información; comprobantes y ajustes sin duplicación; conservar historia y evitar cambios a datos reales durante pruebas. TDD por comportamiento y documentación viva.

Avance: formulario integral con datos explícitos y revisión por concepto, neto pendiente para ausencias de datos, vacaciones negativas en conciliación, cambios en versión enlazada y control de versiones de reglas al cierre. Franjas históricas y divisor compartidos en ruta heredada e interfaz; horarios y tarifas aprobadas se aplican en el expediente. Siguen pendientes promedios variables automáticos, fechas y novedades que construyen cada período, conciliación automática por concepto, y unificación exhaustiva de todas las rutas/regímenes. Consultar el estado detallado en la wiki antes de declarar completada esta tarea.

### Continuación: derivación verificable desde el expediente

Fronteras públicas autorizadas: `shared/payroll.mjs` (cálculo puro), `payrollSave`/`payrollRead` (persistencia y permisos) y ficha de Personas (recorrido GH/Gerencia). Criterios: períodos separados por concepto desde contratos vigentes y novedades confirmadas; bases variables desde devengos identificados y cobertura explícita; pagos previos asignados por concepto y período, nunca por parecido de importe; datos sin cobertura quedan pendientes; snapshots conservan fuentes y versiones y se invalidan antes del cierre cuando cambian. La ruta heredada usa el mismo núcleo de conceptos y parámetros aprobados. Primero se observa prueba roja por cada corte.

Resultado verificado: períodos separados de prestaciones, promedio de devengos confirmados, selección del último sueldo fijo donde corresponde, novedades de vacaciones/licencias, pago previo por concepto/período, distribución de pagos de liquidación y control de versión del expediente antes de cerrar. GH confirma cobertura con casillas; lo desconocido queda pendiente. Las rutas de marcaciones en vivo e importadas comparten la tarifa aprobada por fecha; el expediente aplica límite diario de plantillas flexibles versionadas. Siguen pendientes el banco intermensual de campo (V2), la ruta heredada de liquidación y expedientes con novedades/saldos históricos sin clasificación. Se mantiene el cierre técnico abierto para esos casos; ver wiki.

El plan aceptado el 4 de diciembre de 2026 prevalece para esta entrega. Criterios: ficha única por persona con alta sin cuenta; importación XLSX/CSV revisable e idempotente; corrección múltiple de marcaciones con historial y control de versión; cierre importado 23:59 a 24:00; tres plantillas generales; revisión de liquidaciones históricas sin crear pagos supuestos; reportes gráficos y pronóstico de costo/desembolso a 12 meses; consolidado limitado a empresas autorizadas; actualización de vigencias y vigilancia diaria de fuentes oficiales. Mantener apariencia, datos y cambios existentes; facilidad de uso en menús y textos.

Fronteras aprobadas en el plan: comandos autenticados y resultados persistidos; archivos → filas revisables; cálculo puro de jornadas/liquidación/pronóstico; recorridos públicos de Gerencia/GH. Cada corte tendrá prueba de comportamiento antes de implementación y documentación de resultado. No publicar ni enviar fuentes privadas a servicios externos.

### Resultado de este corte

### Continuación: comprobantes y saldo de liquidaciones

### Correcciones de la revisión técnica

Prioridad: una revisión contractual sustituye la anterior antes de evaluar vigencias; los cambios salariales documentados alimentan horas y pronóstico desde su fecha, conservando fechas y condiciones del contrato. Reproducir además importaciones vacías/IDs de hojas y cierres a medianoche. No suponer salarios, almuerzos ni pagos. Las fronteras de prueba siguen siendo cálculo público, importación y comandos autenticados.

Resultado de la continuación: corregidos esos casos, protegida la importación contra revisión obsoleta y conservado antes/después; deduplicación de previsualización consulta el registro independiente. Comprobantes con referencia única y vínculo a liquidación; saldos comparados y movimientos visibles en la vista general. Pago parcial sin distribución no elimina extras del pronóstico: queda conciliación pendiente. Persisten los pendientes expresos de motor unificado, régimen diario y liquidación integral; no declarar completa la revisión técnica.

En las fronteras ya autorizadas (comandos autenticados y pantalla): vincular comprobantes a una liquidación de la misma persona/empresa; rechazar referencias repetidas y liquidaciones inexistentes; mostrar total calculado, pagos documentados y saldo sin convertir comparaciones en obligaciones. Conservar versiones cerradas, distinguir pagos sin conciliar y reunir movimientos nuevos e históricos en la vista general. Pruebas antes de producción; no modificar marcaciones reales.

Implementados ficha/alta sin cuenta, importación revisable parcial e idempotente, correcciones múltiples con revisión optimista e historial, cierre 23:59→24:00, plantillas semanales con vigencias, comparación de prestaciones/horas, versiones cerradas y ajustes, gráficos y estimación mensual/quincenal. Se corrigió el defecto heredado de semana sin exceso. El componente de tabla también se aplica al expediente histórico.

Ver [alcance implementado, verificaciones y pendientes explícitos](02-DOCS/wiki/HORAS-Y-LIQUIDACIONES-CENTRO.md). No marcar como terminado el plan completo: faltan liquidación integral, conciliación exhaustiva de saldos y unificación persistida del catálogo de reglas, entre otros límites enumerados allí. Los faltantes se muestran pendientes; no se sustituyen por cero ni generan pagos ficticios.

## Tabla semanal de horas y contraste exclusivo de Jonathan — 4 de diciembre de 2026

### Resultado observable

Todas las vistas tabulares de horas agrupan sus filas por semana legal de lunes a domingo y permiten plegar o desplegar cada grupo. Las filas muestran fecha, día, semana del mes, semana ISO del año, tipo de día, marcaciones, trabajo calculado, extras diurnas/nocturnas, tiempo dominical o festivo, total de extras, total semanal y límite legal. La numeración mensual es solo una etiqueta: nunca reinicia el cálculo de una semana que atraviesa dos meses.

El expediente de recálculo enlazado al control histórico de Jonathan incorpora además, por fecha, las horas que él reporta, su fuente/argumento, la diferencia contra el recálculo y una conclusión `Correcto`, `Incorrecto` o `Pendiente de evidencia` con motivo. Ninguna otra persona o caso recibe esas columnas de controversia. La sección separada «Lo que plantea el documento» deja de ser necesaria.

### Criterios de aceptación

1. Cada semana tiene un resumen plegable y sus filas diarias conservan orden cronológico, filtros, selección y detalle.
2. `Semana del mes` y `Semana del año` son columnas distintas. La primera usa calendario mensual con lunes como inicio; la segunda usa semana ISO.
3. Si una fecha tiene una marca, pausa o continuidad pendiente, el estado y total de toda la semana quedan pendientes; se muestra por separado el subtotal conocido y nunca se completa lo desconocido con cero.
4. El total de extras usa minutos clasificados una sola vez. Extra diurna y extra nocturna son mutuamente excluyentes; dominical/festivo es una etiqueta de tiempo que puede superponerse y no se vuelve a sumar al total de extras.
5. Los casos sin recálculo completo muestran `Pendiente` en las columnas no demostrables, no una cifra inferida desde el nombre, el salario actual o una fórmula de Excel.
6. Solo el recálculo enlazado al expediente histórico con argumentos de Jonathan muestra las columnas de controversia: `Cálculo según Jhonatan`, `Cálculo app`, `Argumento y fuente`, `Diferencia`, `Conclusión` y la explicación final por día.
7. Una coincidencia matemática se marca `Correcto`; una diferencia demostrable, `Incorrecto`; datos o hechos incompletos, `Pendiente de evidencia`. La conclusión no decide por sí sola autorización ni pago laboral.

### Fronteras públicas de prueba confirmadas

1. Clasificación y resumen puros por día/semana.
2. Reconciliación por fecha entre el control histórico y el recálculo independiente.
3. Tabla accesible que pliega y despliega semanas y conserva sus controles.
4. Presencia de las columnas generales en todos los casos y ausencia de la controversia especial fuera del expediente enlazado de Jonathan.

### Ajuste de lectura de la controversia solicitado por el usuario

En el recálculo enlazado de Jonathan, las columnas de contraste se llaman `Cálculo según Jhonatan` (extras reportadas en la fuente) y `Cálculo app` (extras clasificadas desde marcaciones). La última columna explica por cada fecha las marcaciones/neto, el criterio de clasificación, las dos cifras y la diferencia, o indica el dato faltante que impide concluir. Las columnas auxiliares `Exceso diario de referencia` y `Diferencia de la fuente` dejan de mostrarse en la tabla del Excel histórico para no confundirse con ese contraste; los datos originales permanecen en el expediente. Otros casos siguen mostrando solo las columnas generales.

---

## Ajuste de horario semanal, segundos, permisos y columnas de recargos (7 de diciembre de 2026)

**Rama:** `feature/entrega-local-reglas-auditoria`.
**Fronteras públicas:** `shared/pilot-recalculation.mjs` (lectura con segundos), `shared/payroll.mjs` (clasificación por segundo, tope semanal, permisos remunerados/no remunerados, festivos Ley Emiliani y 8 tipos de hora/recargo), `server/payroll-workspace.mjs` (`schedulePolicyForCase`, `correctHours`, `commitImport`) y `apps/web/src/WeeklyHoursTable.tsx` / `HoursEditor.tsx` / `RecalculatedCase.tsx`.

### Criterios de aceptación

1. Horario base fijo de la empresa: L–V `08:00–12:00` y `13:00–18:00` (rango `08:00–18:00`); sábado `08:00–12:00` y `13:00–16:00` (rango `08:00–16:00`, 7 h con 1 h de almuerzo). En el modo semanal (`weeklyOnly`), las `44 h / 42 h` ordinarias de la semana se cubren primero con horas dentro del horario habitual L–S (completándose en semana normal el viernes), de modo que el tiempo fuera de horario (`< 08:00` o `> 18:00` L–V; `< 08:00` o `> 16:00` Sáb) y lo restante tras completar las `44 h / 42 h` quedan como extras en su día, **si y solo si** la semana cumple las `44 h / 42 h` (incluidos permisos remunerados y festivos L–V). Si la semana no alcanza `44 h / 42 h`, causa `0` extras.
2. Precisión de segundos (`HH:MM:SS`): la lectura de Excel/CSV y el recálculo conservan segundos exactos en marcaciones, intervalos, neto, recargos y extras; `HoursEditor` permite editar segundos (`step="1"`).
3. Permiso remunerado vs. no remunerado y festivos (Ley Emiliani): los permisos remunerados (ej. `2026-02-23`, 8 h) y festivos oficiales L–V no trabajados cuentan como jornada ordinaria cumplida en el tope semanal; los permisos no remunerados aportan `0` horas al cumplimiento semanal. Ambos escenarios se pueden registrar y alternar con motivo desde `Horas`.
4. Las tablas de horas (`WeeklyHoursTable`) muestran los 8 tipos de hora/recargo definidos en `02-DOCS/wiki/HORAS_EXTRA.md` (ordinaria diurna, nocturna ordinaria, extra diurna, extra nocturna, dom/fest diurna, dom/fest nocturna, extra dom/fest diurna y extra dom/fest nocturna), conservando intacta la comparación de Jonathan y las columnas existentes.
5. TDD obligatorio: primero pruebas fallando en `tests/pilot-recalculation.test.mjs`, `tests/payroll-projection.test.mjs`, `apps/web/src/WeeklyHoursTable.test.tsx` y `apps/web/src/HoursEditor.test.tsx`, luego implementación mínima y verificación completa.
