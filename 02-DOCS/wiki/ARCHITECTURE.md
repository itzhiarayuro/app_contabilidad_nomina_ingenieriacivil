# Arquitectura del SaaS de asistencia y costos laborales

**Estado:** diseño aprobado para implementación incremental. Las decisiones pendientes se controlan por estado y fuente; no bloquean el desarrollo general ni convierten una proyección en liquidación definitiva.  
**Fecha:** 26 de noviembre de 2026  
**Alcance:** MVP 1 funcional con un caso histórico real cargado en un ambiente privado; el MVP 2 de nómina completa queda previsto, sin declararlo implementado.

## 1. Fuentes y decisiones vigentes

El [SPEC de lógica de negocio](SPEC.md) es la fuente funcional versionada y el [diseño UX](DISENO-UX-RECOMENDADO.md) define la experiencia. Los documentos privados importados son **evidencias del caso**, no reglas de cálculo ejecutables por sí solos. La norma con vigencia aplicable fija los mínimos; las configuraciones de empresa y el contrato requieren fuente, fecha y aprobación cuando afectan dinero o derechos.

Decisiones confirmadas por el dueño del producto:

- Se construye desde cero en Firebase, como SaaS multiempresa y marca blanca. El piloto es la primera empresa, pero el aislamiento existe desde el primer dato.
- Cada empleado usa su propio Android o iPhone por defecto; una empresa puede asignar equipo corporativo, por ejemplo en campo. Entra con su cuenta individual de Gmail. El número personal es un dato de contacto opcional, no el identificador del registro laboral.
- Se informa y registra la aceptación aplicable **antes** de activar ubicación. «Silencioso» significa sin interrupciones repetidas durante una jornada autorizada; el trabajador puede consultar el estado de ubicación y sus datos. El sistema no intenta ocultar indicadores o permisos del sistema operativo.
- La ubicación está activa durante bloques de trabajo, **se pausa al salir a almuerzo**, se reanuda al regresar y se detiene en la salida final confirmada. El empleado puede almorzar donde quiera. No se interpreta la pausa de GPS como abandono del trabajo.
- Una jornada normal se cierra automáticamente. Gerencia y GH atienden excepciones y ven horas, extras y costos en una vista simple, siempre con su fuente y estado.
- En el piloto restringido se usan datos reales cargados desde almacenamiento privado para Gerencia y GH. Git, los entornos de desarrollo y las pruebas usan datos anonimizados. No se inventan contrato, horario, salario, fórmula ni aprobación faltantes.

## 2. Componentes

```mermaid
flowchart LR
  W["PWA React + TypeScript<br/>escritorio, Android e iOS"] --> A["Firebase Authentication<br/>Google, invitación individual"]
  W --> F["Cloud Functions 2nd gen<br/>comandos validados"]
  W --> R[Firestore\nlecturas autorizadas]
  F --> R
  F --> S["Cloud Storage<br/>documentos originales y exportaciones"]
  F --> N["Firebase Cloud Messaging<br/>avisos sin decisión jurídica automática"]
  F --> C["Motor de cálculo puro y versionado<br/>intervalos, bases, recargos, costos"]
  C --> R
```

| Componente | Responsabilidad y límite |
|---|---|
| PWA React/TypeScript | Una interfaz responsiva para escritorio, Android e iOS: marcación, cola offline, vistas por rol, importación, excepciones, explicaciones y costos. Firebase Hosting publica la interfaz; los datos sensibles no se incrustan en el sitio estático. La instalación usa manifiesto y service worker. |
| Firebase Auth | Inicio con Google, ingreso solo por invitación; UID estable vinculado a persona y empresa. Ningún correo Gmail que se autentique recibe acceso por ese solo hecho. |
| Firestore | Hechos, estados, proyecciones y lecturas por empresa. Las reglas de seguridad limitan rol, empresa, persona y consulta; los cálculos y aprobaciones no se escriben directamente desde el cliente. |
| Cloud Functions 2nd gen | Recibe comandos, comprueba permisos y vigencias, estampa hora de recepción, escribe transacciones y dispara recálculos idempotentes. El SDK servidor elude reglas de Firestore: sus cuentas de servicio e IAM se limitan y auditan. |
| Cloud Storage | Excel/PDF originales, otrosíes, soportes y exportaciones; acceso por empresa y categoría de sensibilidad. Cada carga conserva hash, versión, autor y fecha. |
| Cloud Messaging | Avisos de pendientes y resoluciones. Una notificación enviada no prueba aceptación ni lectura. |

El motor de tiempo y dinero será una biblioteca de dominio determinista, con pruebas de casos, invocada por el servidor. Recibe hechos y versiones explícitas; no consulta el reloj ni reglas globales implícitas dentro de una fórmula. Las funciones de importación y reportes pueden pasar a trabajos de Cloud Run si el tamaño real lo exige, sin cambiar los contratos del dominio.

## 3. Identidad, aislamiento y seguridad

Cada ambiente tendrá su propio proyecto Firebase: **desarrollo** y **producción**, con Emulator Suite para pruebas locales; preproducción se agrega antes del primer despliegue con datos reales si el proceso de liberación la necesita. La región propuesta para Firestore, Functions y Storage es `southamerica-east1` (São Paulo), sujeta a revisión de tratamiento de datos y costo **antes de crear** recursos cuya ubicación no puede cambiarse. Cloud Functions requiere plan Blaze y alertas de presupuesto. No existe todavía un proyecto Firebase de esta aplicación ni código productivo en este repositorio; el CLI autenticado solo confirmó acceso a la cuenta.

Ruta principal: `tenants/{tenantId}/...`. Hay colecciones separadas de personas, vínculos/contratos, horarios, sedes, proyectos, jornadas, eventos, evidencias de ubicación, anomalías, decisiones, corridas de cálculo, obligaciones, pagos documentados, consentimientos y documentos. El catálogo normativo global es versionado y solo el Super Admin puede proponer una versión; activarla exige el control jurídico definido. Ninguna vista, búsqueda, exportación, respaldo de autoservicio o proceso de soporte mezcla empresas. El acceso excepcional del Super Admin a datos laborales requiere caso, motivo, duración y bitácora.

Gerencia ve su empresa y sus proyectos; GH ve los datos laborales necesarios; el supervisor ve hechos operativos sin salarios ni diagnósticos; el empleado solo sus datos. Soportes médicos se guardan y autorizan por una ruta restringida. Los cambios de rol, suplencias y aprobaciones sensibles se validan en servidor, incluyendo prohibición de aprobar una corrección propia. Firebase App Check complementa autenticación y reglas, sin sustituirlas.

## 4. Marcación, estado y errores de toque

La pantalla ofrece **una acción principal válida** y, cuando corresponda, acciones secundarias explícitas (salida temporal, trabajo externo, permiso o corrección). La matriz mínima es:

| Estado | Acción normal siguiente | Ubicación | Acción anómala |
|---|---|---|---|
| Sin jornada abierta | Llegué | Apagada | Acción sin llegada: pedir confirmación y explicación; registrar intento/caso. |
| Trabajando | Salí a almuerzo o Salí al finalizar | Activa | Repetir Llegué: botón deshabilitado; doble toque usa la misma identidad de evento. Salida anticipada o atípica: confirmación contextual. |
| En almuerzo | Regresé de almuerzo | Pausada | Salida final desde almuerzo: confirmación y caso de revisión. |
| Trabajando tras almuerzo | Salí al finalizar | Activa | Segundo almuerzo o regreso repetido: explicar la anomalía, permitir declaración excepcional y conservar evidencia. |
| Finalizada | Nueva jornada según horario o solicitud de corrección | Apagada | Reapertura del mismo turno: nuevo evento con motivo y revisión; nunca modifica la salida original. |

**Salí al finalizar** siempre pide confirmación antes de registrar y detener ubicación. Las acciones fuera de secuencia no se transforman silenciosamente en otra acción. Si el empleado confirma por error, podrá solicitar «reanudar jornada»; esto crea un evento nuevo, reanuda ubicación desde ese momento y abre revisión de GH. No se fabrican ubicaciones del intervalo sin captura. Una jornada continua autorizada puede omitir almuerzo; el sistema lo muestra como excepción documentada, no como pausa inventada. Si la jornada cruza medianoche, conserva su identidad pero divide el cálculo por fecha y franja. Si la anterior no cerró, se permite declarar la nueva llegada y se abre anomalía prioritaria.

Cada comando móvil lleva `eventId` único, `shiftId`, tipo, secuencia local y hora declarada. El servidor conserva `receivedAt` propio y decide una sola vez por `eventId`. Sin conexión, la app encola hechos cifrados y muestra «pendiente»; al sincronizar conserva ambas horas, orden y diferencia para revisión. No se usa el comportamiento «última escritura gana» de Firestore para reemplazar marcaciones. La duplicidad, el orden cambiado y la pérdida de señal crean casos trazables.

## 5. Ubicación durante el trabajo

La app verifica localmente pertenencia a sedes o zonas autorizadas, con precisión, momento y calidad de señal. Envía transiciones o muestras necesarias para explicar una excepción; no transmite una ruta continua segundo a segundo. Usa geocercas y muestreo adaptativo configurado por empresa, con límites de batería, red, costo y retención. La comprobación de salida superior a diez minutos exige evidencia temporal suficiente; si el sistema operativo retrasa muestras, el resultado es **no verificable**, no un descuento o una ausencia cierta. Almuerzo, salida temporal autorizada y trabajo externo son estados distintos. La salida final detiene la captura. Si se olvida esa salida, se envía recordatorio y la captura se corta por un límite automático definido para el turno, sujeto a política y revisión jurídica. La jornada queda pendiente de cierre por GH; apagar GPS no equivale a afirmar que terminó el trabajo.

La aceptación inicial guarda versión de política, finalidades, horario de captura, fecha, identidad y prueba consultable. Retirar permisos, apagar el teléfono o cerrar por fuerza la app puede interrumpir la captura: se registra la falta de verificabilidad y se permite evidencia alternativa. En teléfonos personales, la empresa no obtiene acceso a fotos, llamadas ni ubicación fuera de los bloques definidos por esta aplicación. El abogado de datos y Gerencia deben aprobar texto de política/RIT/otrosí, frecuencia, retención y tratamiento de la pausa antes de activar monitoreo real. [Ley 1581 de 2012, arts. 9 y 12](https://www.funcionpublica.gov.co/eva/gestornormativo/norma.php?i=49981).

## 6. Cálculo, evidencia y pantallas simples

El motor recibe intervalos reconstruidos y contratos/horarios/reglas con vigencia. Segmenta en medianoche, inicio y fin de jornada, 06:00, 19:00, descanso, festivo y cambio de versión. Separa tiempo **registrado**, **reconocido**, **ordinario**, **extra propuesta/aprobada**, **obligación causada**, **pago documentado** y **saldo**. Evita contar dos veces un minuto por exceso diario y semanal; conserva base salarial por concepto y usa aritmética decimal y política de redondeo versionada. Un cálculo guarda IDs de entrada, versión contractual, regla legal, versión del motor y resultado reproducible. Una nueva interpretación crea otra corrida enlazada, nunca reescribe la anterior.

En MVP 1, Gerencia y GH abren una vista por persona con cuatro números principales: **horas registradas, horas clasificadas como extras, valor proyectado y casos pendientes**. Cada número se puede desplegar por fecha, fuente, estado y proyecto. La vista de Gerencia agrega presupuesto y desviación estimada por proyecto; GH agrega documentos, jornada, incapacidad y decisiones. Los totales se etiquetan «del Excel», «propuesto», «confirmado» o «pagado documentado» según corresponda. Ninguna cifra provisional se presenta como nómina ni liquidación oficial.

La empresa puede seleccionar pago de extras quincenal, mensual o al finalizar el contrato. El modo elegido se guarda separado de la fecha máxima legal calculada para cada hora; seleccionar fin de contrato no altera la exigibilidad. Si el modo provoca obligaciones vencidas, Gerencia y GH ven el saldo y una alerta persistente. El modo no cambia clasificación, base ni valor de las horas. La consulta de empleados conserva sus registros y saldo; la explicación detallada de cálculo se ofrece a GH, Gerencia y Super Admin dentro de sus permisos. La opción y sus límites están descritos en las [decisiones J1–J8](DECISIONES-MVP-Y-REVISION-JURIDICA.md).

La importación del caso piloto conserva las hojas, celdas/fórmulas relevantes, archivo original y hash dentro del almacenamiento privado. Los análisis anexos se muestran como **hallazgos atribuidos al documento**, no como deuda aprobada. Los campos de salario, horario, vínculo y autorización que falten quedan `pendientes`. Un recálculo solo produce resultado habilitado para decisión cuando estén documentados los datos de entrada y vigencias. Los fixtures de pruebas son anónimos.

## 7. Alertas jurídicas que la arquitectura no debe ocultar

En oportunidad de pago, el documento denominado «Concepto jurídico» y el artículo 134 del CST apuntan al mismo sentido: pago periódico de extras. La contradicción es con la modalidad de acumularlas hasta la terminación del contrato que se desea configurar. En cambio, dentro de los documentos anexos sí hay formulaciones incompatibles sobre compensación de déficits y trabajo durante incapacidad; deben aclararse antes de convertirlas en fórmulas.

| Conflicto o incertidumbre | Comportamiento del sistema |
|---|---|
| Pago de extras al finalizar contrato: el piloto solicita esta opción; el documento llamado «Concepto jurídico» recomienda corte quincenal; el [art. 134 CST](https://www.funcionpublica.gov.co/eva/gestornormativo/norma.php?i=199983) exige pagar extras y recargo nocturno con el salario del período de causación o, a más tardar, el siguiente. | Permitir guardar la elección **como configuración operativa** y proyectar el saldo final; conservar fecha máxima legal independiente y mostrar incumplimiento y saldo vencido. No mostrarla como legalmente aprobada ni usarla para borrar alertas. La firma no cambia el plazo legal. |
| El concepto adjunto dice primero que no hay cruce automático de tiempo faltante sin acuerdo y luego que horas nocturnas posteriores deben cubrir déficit ordinario. El SPEC adopta el segundo enunciado como regla universal. | No compensar automáticamente. Mostrar ambos tramos y pedir regla de redistribución válida, vigente y revisada para ese caso; así lo exige el SRS revisado. [Art. 159 CST](https://www.funcionpublica.gov.co/eva/gestornormativo/norma.php?i=199983). |
| Un análisis técnico puede negar de forma absoluta extras durante una incapacidad y a la vez identificar posible trabajo real. | Mantener hechos, incapacidad y posible trabajo como entidades separadas. Abrir caso SST/GH; nunca imponer cero, borrar marcas ni autorizar pago automático. |
| El caso cruza cambios legales: [Ley 2101](https://www.funcionpublica.gov.co/eva/gestornormativo/norma.php?i=166506) reduce el máximo de 44 a 42 h/semana el 15-07-2026; [Ley 2466](https://www.funcionpublica.gov.co/eva/gestornormativo/norma.php?i=260676) eleva el recargo de descanso obligatorio de 80% a 90% el 01-07-2026. | Partir cada cálculo por fecha de trabajo y versión aplicable; no usar la tabla «desde julio 2026» del SPEC para febrero-junio ni convertir la hoja histórica directamente en deuda. |

Si una norma y una interpretación contractual o del concepto adjunto producen resultados incompatibles, la interfaz muestra **«conflicto jurídico: cálculo no habilitado»**, las dos fuentes y sus efectos; solicita decisión documentada del abogado. El Super Admin configura parámetros y conserva versiones, pero no puede aprobar unilateralmente una excepción a mínimos legales.

## 8. Integridad, operación y entrega

Eventos y decisiones son de solo creación para clientes; las correcciones son nuevos eventos enlazados. Un rol privilegiado del servidor todavía podría alterar Firestore: por eso se requiere separación de cuentas de servicio, registros de acceso, hash de artefactos, exportaciones periódicas verificables, respaldo y prueba de restauración. La política de retención por tipo de dato la valida asesoría jurídica. «Append-only» por sí solo no se declarará inmutabilidad probatoria.

Los cálculos y vistas agregadas se actualizan con jobs idempotentes; los disparadores de Firestore pueden repetirse o llegar fuera de orden. La app no escribe cada posición GPS al servidor. Se medirán lecturas/escrituras, latencia, fallas de sincronización, precisión y consumo de batería; habrá alertas de presupuesto y límites de uso. El monitoreo de salud del sistema no expone datos médicos ni trayectorias a Gerencia.

La implementación seguirá el [método de clonacion_os](../../../clonacion_os/implementation_complete.md) ya solicitado: ingesta, plan, ejecución aislada, pruebas, evidencia y entrega. Es un método de construcción, separado de los componentes que ejecutan la app. Su `test-drive` documenta 13 de 15 pruebas aprobadas; antes de usarlo como control de entrega hay que verificar y corregir esas dos fallas.

Antes de mostrar el piloto como funcional a Gerencia: (1) configurar ambientes, región y presupuesto; (2) probar reglas de aislamiento y estados de marcación en Emulator Suite; (3) probar instalación, ubicación y pausa en Android e iPhone reales; (4) importar el caso real desde almacenamiento privado con trazabilidad; (5) verificar las vistas de Gerencia y GH con fuentes y estados; (6) comparar el motor contra casos de frontera; (7) desplegar y validar el artefacto servido. El MVP 2 agrega nómina, PILA, nómina electrónica, pagos e integraciones con contratos de datos nuevos, sin reinterpretar registros originales.

**Fuentes técnicas:** [reglas y consultas Firestore](https://firebase.google.com/docs/firestore/security/rules-query), [sincronización offline](https://firebase.google.com/docs/firestore/manage-data/enable-offline), [entrega de disparadores](https://firebase.google.com/docs/functions/firestore-events), [ubicaciones Firestore](https://firebase.google.com/docs/firestore/locations), [Cloud Functions/Blaze](https://firebase.google.com/docs/functions/faq-and-troubleshooting), [PWA offline](https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Guides/Offline_and_background_operation) y [Geolocation API](https://developer.mozilla.org/en-US/docs/Web/API/Geolocation_API).
