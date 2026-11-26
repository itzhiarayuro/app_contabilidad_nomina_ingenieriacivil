# Diseño UX recomendado para asistencia y costos laborales

**Estado:** recomendación de producto, no especificación técnica ni selección de stack  
**Base funcional:** [SPEC versionado](SPEC.md)  
**Base comparativa:** `competitive-ui-lab.html`, consulta del 25 de noviembre de 2026  
**Verificación complementaria de fuentes:** 26 de noviembre de 2026  
**Alcance:** MVP 1 del SRS; el MVP 2 aparece únicamente como continuidad de información, no como diseño de nómina definitiva. Teléfonos personales por defecto, equipos corporativos opcionales, pausa de ubicación en almuerzo y revisión sin plazo de 48 horas constan en las [decisiones vigentes](DECISIONES-MVP-Y-REVISION-JURIDICA.md).

## 1. Decisión ejecutiva

Se recomienda una experiencia propia, sobria y explicable, denominada
conceptualmente **Operación verificable**. Se construye como mezcla de patrones
verificados en varios productos, no como clon visual de uno de ellos:

1. **Móvil de empleado:** la entrada orientada a una acción de Connecteam, la lectura inmediata del estado y la cronología de Jibble, la claridad de políticas/ubicación de Factorial y la baja fricción de Sesame.
2. **Web operativa:** la planificación estructurada de Buk y Timesoft, la vigilancia operacional de Falcon Cloud y Kronoss, y la lectura por proyecto de Clockify.
3. **Web de decisión:** una bandeja propia de excepciones, derivada del SRS, que separe hecho, evidencia, clasificación propuesta, decisión humana y efecto económico.
4. **Kiosco:** patrón de identificación y fichaje de Clockify/Jibble/Sesame, pero solo como canal complementario. El teléfono personal del empleado es el canal principal confirmado posteriormente; ningún patrón de kiosco debe introducir biometría, sustitución del GPS ni decisiones de ausencia sin una decisión funcional, jurídica y de datos previa.

La personalidad visual recomendada no debe heredar los colores ni la marca de un competidor. Debe priorizar jerarquía, legibilidad, estados textuales, trazabilidad y una densidad distinta según el rol. Las pantallas administrativas pueden ser compactas; la marcación del empleado debe ser deliberadamente simple.

> **Inferencia de diseño:** ningún competidor observado resuelve por sí solo la separación exigida por el SRS entre trabajo registrado, trabajo reconocido, autorización, valor causado y valor pagado. Esa cadena debe ser un rasgo propio del producto.

## 2. Método y límites de la evidencia

El laboratorio clasifica sus reconstrucciones como **observadas**, **compuestas** o **inferidas**. Esta recomendación mantiene esa distinción:

- **Observado:** el patrón o capacidad aparece en la fuente institucional enlazada por el laboratorio.
- **Compuesto:** la recomendación combina patrones observados en más de una fuente o los adapta al SRS.
- **Inferido:** es una decisión propuesta para este producto; no se atribuye a un competidor.

Las capturas reconstruidas del laboratorio tienen datos y microcopy ficticios. Sirven para estudiar jerarquía, densidad y flujo, no para afirmar paridad funcional ni cumplimiento jurídico. En particular, el laboratorio declara insuficiente la evidencia visual pública de Intrasic y marca como inferidas varias configuraciones y vistas de kiosco.

## 3. Matriz de aportes y rechazos de los diez competidores

| Referencia y fuente institucional | Evidencia útil del laboratorio/fuente | Aporte que se recomienda | Qué se rechaza o limita para este producto |
|---|---|---|---|
| [Falcon Cloud — Proware](https://www.proware.com.co/software-control-horarios/) | Dashboard y reportes observados; la fuente describe marcación biométrica/móvil, turnos, alertas y reportes. | Resumen operativo con pocos indicadores accionables; visibilidad de unidades/canales de marcación; alertas antes del corte. | Rechazar un tablero dominado por métricas decorativas o la equivalencia “biometría = trabajo probado”. El SRS exige que cada señal conserve límites probatorios. |
| [Timesoft — Sibo Avance](https://siboavance.com.co/software/timesoft-control-de-tiempos/) | Marcaciones y turnos observados; la fuente reúne programación, novedades, ausentismo, extras, reportes y prenómina. | Planificador semanal tabular, lectura por sede/equipo y continuidad visible entre programación, marcación, novedad y preparación del corte. | No llamar “nómina” al cálculo del MVP 1 ni mezclar una novedad operativa con una decisión económica definitiva. Rechazar una navegación que exponga al empleado a la densidad administrativa. |
| [Intrasic](https://intrasic.com/software-de-control-de-horario-en-medellin/) | El laboratorio no encontró una pantalla operativa pública suficiente; la reconstrucción completa está marcada como inferida. | Solo tomar como hipótesis a validar la agrupación personal de jornada, ausencias y calendario. | No usar su reconstrucción como evidencia visual, benchmark de usabilidad ni base de identidad. No atribuirle patrones que la fuente pública no demuestra. |
| [Buk — Gestión de turnos](https://supportcenter.buk.co/hc/es-419/articles/41825147378075-Gesti%C3%B3n-de-turnos) | Turnos observados; la documentación muestra navegación lateral y creación de turnos permanentes, rotativos y flexibles. | Flujo explícito “listado → crear tipo → definir vigencia/bloques → revisar → publicar”; calendario y edición masiva con vista previa. | Rechazar un formulario que permita publicar horarios incompatibles con los límites versionados o que oculte vigencia, fuente y responsable. |
| [Kronoss — Inpro Global](https://biometricosbogota.com/software-reloj-control-de-asistencia/) | Dashboard observado; la fuente muestra centralización de marcaciones, dispositivos, horarios, novedades y alertas. | Estado de canales y dispositivos, sincronización, última recepción y feed de eventos para soporte operativo. | No convertir “en línea”, rostro, huella o georreferencia en certeza de prestación del servicio. No llevar datos biométricos al MVP por imitación visual. |
| [Jibble — formas de registrar tiempo](https://www.jibble.io/help/different-ways-to-track-time) | Marcación web, móvil y kiosco observada; la guía distingue acciones de iniciar, pausar y terminar. | Cronómetro/estado de jornada persistente, acción primaria inequívoca, actividad de hoy y confirmación inmediata del evento. | Rechazar la codificación solo por color y el temporizador genérico por “proyecto” como sustituto de las cuatro acciones del SRS: llegada, salida a almuerzo, regreso y salida final. |
| [Factorial — políticas de control horario](https://help.factorialhr.com/es_ES/control-horario/sobre-las-politicas-de-control-horario) y [geolocalización](https://help.factorialhr.com/es_ES/control-horario/como-utilizar-la-geolocalizacion-en-el-control-horario) | Documenta políticas con fecha efectiva, métodos de fichaje, descansos, horas especiales, geolocalización y geocercas. La ubicación se captura en cada marcación, no como seguimiento continuo. | Separar políticas de fichaje, horarios, geocercas, aprobaciones y balance; mostrar planificado frente a registrado; historial de cambios. | No importar compensaciones, balances, bloqueos ni automatismos como reglas legales para Colombia. Cada regla debe tener vigencia, alcance y aprobación propias. El monitoreo periódico del SRS es una necesidad distinta. |
| [Clockify — Kiosk](https://clockify.me/features/kiosk) | Kiosco observado; la fuente documenta fichaje en dispositivo compartido mediante PIN, QR o captura fotográfica y usuarios sin correo. El laboratorio también observa lectura compacta por proyecto. | Kiosco con identificación breve, estado actual, confirmación y recuperación; tabla compacta de tiempo por proyecto para Gerencia. | No usar kiosco como superficie administrativa ni como sustituto silencioso del teléfono del empleado. Evitar selección visible de personas sin mitigación de suplantación y privacidad. |
| [Sesame HR — control horario](https://www.sesamehr.es/software-control-horario/) | Dashboard y marcación observados; la fuente publica registro desde móvil, ordenador o kiosco, presencia, ausencias, retrasos e informes. | Marcación de baja fricción; bloque “mi jornada” destacado; resumen de presencia para roles autorizados; bandeja compacta de pendientes. | Rechazar mensajes absolutos como “datos 100 % fiables” para GPS, identidad o trabajo efectivo. No mezclar en una sola vista presencia, rendimiento y datos sensibles sin necesidad por rol. |
| [Connecteam — Time Clock](https://help.connecteam.com/en/articles/3310664-starting-guide-to-the-time-clock) | Experiencia de empleado y manager observada; la guía documenta inicio de turno por trabajo/proyecto, vistas Today y Timesheets, mapa, geolocalización, geocercas, conflictos y exportación. | Inicio de jornada contextualizado por proyecto autorizado; home móvil por tareas; vista “Hoy” para supervisor; conflictos y revisión antes de exportar. | Rechazar un mapa como tablero de vigilancia permanente o una edición de timesheet que reemplace el evento original. El SRS exige corrección enlazada, finalidad limitada y monitoreo solo durante bloques abiertos. |

### Síntesis del mix

| Necesidad del SRS | Patrón recomendado | Certeza |
|---|---|---|
| Marcar con pocos pasos y entender el estado actual | Sesame + Jibble + Connecteam | Compuesta |
| Programar horarios, turnos y vigencias | Buk + Timesoft + Factorial | Compuesta |
| Vigilar canales, sincronización y operación diaria | Kronoss + Falcon Cloud | Compuesta |
| Imputar y leer tiempo/costo por proyecto | Clockify + Connecteam | Compuesta |
| Revisar anomalías sin aprobar cada jornada normal | Bandeja priorizada propia | Inferida desde el SRS |
| Explicar cálculos, decisiones y saldo | Línea de trazabilidad propia | Inferida desde el SRS |
| Fichar en dispositivo compartido | Clockify + Jibble + Sesame | Compuesta y condicionada |

## 4. Arquitectura de información por rol

La navegación debe responder a la pregunta principal de cada rol, no exponer un menú universal con permisos ocultos.

### 4.1 Empleado

**Pregunta principal:** “¿Cuál es mi estado ahora y qué debo hacer?”

- **Hoy:** estado de jornada, próxima acción válida, proyecto/sede actual, estado de ubicación y sincronización.
- **Mi semana:** programado, registrado, justificado, no trabajado y clasificación propuesta, siempre separados.
- **Novedades:** olvido de marcación, salida temporal, trabajo externo, permiso e incapacidad, según facultad.
- **Mis casos:** anomalías, explicaciones, evidencia aportada, controversias y resolución.
- **Mis datos:** eventos propios, ubicación pertinente, documentos/políticas informadas y canal de consulta.

### 4.2 Supervisor

**Pregunta principal:** “¿Qué hechos de mi equipo requieren validación operativa hoy?”

- **Hoy:** personas programadas, jornadas abiertas, eventos incompletos y trabajo externo autorizado.
- **Excepciones asignadas:** cola priorizada sin salarios ni salud no necesarios.
- **Equipo:** horarios, permisos operativos, cobertura por proyecto/sede.
- **Casos:** evidencia, declaración del empleado y decisión operativa con motivo.

### 4.3 Gestión Humana

**Pregunta principal:** “¿Qué novedad, contrato o corte necesita intervención?”

- **Bandeja GH:** anomalías laborales, novedades e incapacidades con acceso restringido.
- **Personas y vínculos:** ficha, contrato, otrosíes, vigencias y continuidad.
- **Documentos por confirmar:** extracción, texto fuente, confianza, corrección y aprobaciones.
- **Jornadas y cortes:** planificado/registrado/reconocido, ajustes y cierres.
- **Liquidación preliminar:** conceptos, bases, saldo, pagos documentados y alertas; nunca “nómina oficial” en MVP 1.
- **Políticas operativas:** horarios, pausas, calendarios y flujos dentro de su competencia.

### 4.4 Gerencia

**Pregunta principal:** “¿Dónde está el riesgo operativo/económico y qué decisión me corresponde?”

- **Resumen ejecutivo:** excepciones críticas, jornadas excesivas, corte y calidad de datos.
- **Proyectos y presupuesto:** horas y costo proyectado, presupuesto, desviación y cobertura.
- **Decisiones escaladas:** autorizaciones excepcionales y controversias, con impacto previo y evidencia.
- **Saldos y proyecciones:** causado proyectado, pagos documentados y saldo, sin presentarlos como caja ni contabilidad.
- **Configuración de empresa:** sedes, proyectos, responsables y parámetros que le competen.

### 4.5 Abogado o revisor jurídico

**Pregunta principal:** “¿Qué regla sensible, redacción y vigencia debo validar?”

- **Pendientes jurídicos:** base especial, oportunidad de pago, geolocalización y cláusulas sensibles.
- **Comparador de versiones:** texto fuente, extracción, corrección GH y efecto propuesto.
- **Reglas y vigencias:** mínimo legal, beneficio superior, alcance y empresas afectadas.
- **Decisiones emitidas:** aprobación/rechazo, condición, fecha, responsable y documento soporte.

### 4.6 Super Admin del SaaS

**Pregunta principal:** “¿Qué debo operar sin invadir la decisión de la empresa?”

- **Empresas:** alta, aislamiento, marca blanca y estado de configuración.
- **Catálogo global:** parámetros normativos versionados y plantillas.
- **Soporte auditado:** acceso excepcional con justificación, duración y bitácora.
- **Integridad y operación:** exportaciones, restauración, fallas y alertas entre empresas sin revelar contenido innecesario.

## 5. Pantallas prioritarias

### P0 — necesarias para validar el núcleo del MVP 1

1. **Hoy del empleado:** cuatro acciones contextuales, estado actual, proyecto/sede, GPS, conexión y cronología.
2. **Confirmación de evento:** hora del servidor, hora declarada cuando aplique, canal, ubicación/evidencia y resultado de sincronización.
3. **Modo sin conexión y sincronización:** cola local visible, eventos recibidos, conflictos y orden real de recepción.
4. **Bandeja de excepciones:** prioridad, persona, fecha, causa, antigüedad, responsable y efecto potencial.
5. **Detalle de caso:** hechos inmutables, evidencia, propuesta del motor, intervenciones, decisión y efecto; sin sobrescribir el original.
6. **Planificador de horario/turno:** bloques, pausas, descanso, vigencia, total semanal, alertas y publicación controlada.
7. **Mi día / mi semana:** resumen controvertible para el empleado, con diferencias y cambios visibles.
8. **Importación y revisión contractual:** documento, campo extraído, texto fuente, confianza, edición motivada y doble validación cuando corresponda.
9. **Trazabilidad de cálculo:** intervalos, clasificación, base, regla/versiones, redondeo, obligación, pago parcial y saldo.
10. **Costo por proyecto:** presupuesto, horas registradas o asignadas, costo proyectado y desviación, con etiqueta de estimación.

### P1 — necesarias antes de una operación ampliada

11. **Configuración de geocerca y privacidad:** finalidad, horario de captura, frecuencia, precisión, radio, tolerancia, retención y versión informada.
12. **Estado de dispositivos/canales:** último contacto, sincronización, fallas y eventos pendientes.
13. **Incapacidades y alerta SST:** soporte restringido, período, tramo y trabajo simultáneo para revisión.
14. **Borrador de liquidación final:** conceptos y bases separados, soporte, saldo y pendientes jurídicos.
15. **Exportación probatoria:** alcance, datos incluidos, integridad, responsable y registro de descarga.
16. **Administración de roles, suplencias y segregación:** quién origina, revisa y aprueba; conflicto de interés visible.

### P2 — condicionadas por decisiones pendientes

- Kiosco compartido.
- Biometría o fotografía de identidad.
- Mapa operativo agregado.
- Nómina, PILA, nómina electrónica, pagos y conciliación del MVP 2.
- Automatizaciones masivas que produzcan efectos económicos.

## 6. Design system conceptual

### 6.1 Principios

1. **Explicar antes que decorar.** Todo total sensible abre su composición, fuentes y vigencias.
2. **Estado textual antes que color.** Color, icono y posición refuerzan; nunca son la única señal.
3. **Una acción primaria por momento.** En móvil y kiosco se muestra solo la siguiente acción válida, con alternativas accesibles pero subordinadas.
4. **Densidad por rol.** Empleado: baja. Supervisor: media. GH/Gerencia/Legal: alta y filtrable.
5. **Corrección sin borrado.** La interfaz habla de “proponer corrección” o “registrar ajuste”, no de editar el pasado.
6. **Privacidad visible.** Ubicación, salud, salario y soporte muestran finalidad, alcance y audiencia.
7. **Certeza explícita.** Hechos, inferencias, estimaciones, propuestas y decisiones humanas usan componentes distintos.

### 6.2 Componentes semánticos

- **Barra de contexto:** empresa, rol activo, sede/proyecto y período. Evita decisiones en el contexto equivocado.
- **Tarjeta de estado actual:** “Jornada cerrada”, “En trabajo”, “En almuerzo”, “Salida autorizada”, “Pendiente de sincronizar”.
- **Acción de jornada:** verbo + consecuencia + hora; confirmación inmediata y protección contra doble toque.
- **Chip de certeza:** `Registrado`, `No verificable`, `Propuesto`, `Confirmado`, `Estimado`, `Pendiente jurídico`.
- **Chip de vigencia:** fecha inicial/final y versión; indispensable en reglas, contratos, horarios y proyectos.
- **Línea de hechos:** secuencia cronológica con evento original, recepción, corrección enlazada y decisión.
- **Panel de explicación:** fórmula legible, entradas, segmentos, reglas, versión y redondeo.
- **Panel de evidencia:** tipo, origen, fecha, integridad, acceso y limitación probatoria.
- **Tabla de excepciones:** agrupación, filtros guardados, selección masiva con vista previa y exclusiones.
- **Comparador:** antes/después para documento, regla, horario o decisión; nunca solo el valor final.
- **Bloque de impacto:** antes de aprobar, muestra personas/períodos/proyectos y si cambia obligación o pago.

### 6.3 Lenguaje visual

- **Base neutral:** superficies claras, texto de alto contraste y navegación estable; color de marca configurable sin cambiar la semántica.
- **Semántica reservada:** rojo para bloqueo/riesgo alto, ámbar para revisión, verde para cierre confirmado, azul para información/propuesta y gris para no disponible. Cada uso lleva texto.
- **Tipografía:** prioridad a números tabulares para tiempos y valores; etiquetas breves; no depender de mayúsculas sostenidas.
- **Espaciado:** controles táctiles amplios en móvil/kiosco; filas compactas pero escaneables en web.
- **Gráficos:** solo cuando responden una decisión; todo gráfico tiene tabla o detalle accesible y diferencia estimado, causado y pagado.
- **Movimiento:** limitado a confirmación, sincronización y cambio de estado; nunca animar cifras sensibles sin necesidad.

### 6.4 Microcopy recomendado

| Evitar | Preferir |
|---|---|
| “Ausente” por pérdida de GPS | “Ubicación no verificable; requiere contexto” |
| “Horas aprobadas” como único estado | “Registro confirmado / obligación propuesta / pago pendiente” |
| “Editar marcación” | “Proponer corrección” |
| “Costo real” en MVP 1 | “Costo proyectado con datos conocidos” |
| “Trabajando” por un punto en el mapa | “Dispositivo detectado durante jornada abierta” |
| “Aceptado por silencio” | “Plazo operativo de revisión vencido; la controversia sigue disponible” |
| “Nómina lista” | “Borrador para revisión; no constituye nómina oficial” |

## 7. Móvil, web y kiosco

### 7.1 Móvil del empleado

Es la superficie principal del empleado, en su Android o iPhone personal. Debe funcionar con conectividad intermitente, hacer visible qué está confirmado por el servidor y qué sigue pendiente, y pausar la captura de ubicación en almuerzo y al terminar la jornada. La pantalla inicial debe resolver en segundos:

- estado actual y duración;
- próxima acción válida;
- proyecto/sede o trabajo externo autorizado;
- ubicación: verificable, imprecisa, sin permiso, sin señal o fuera de zona;
- conexión/sincronización;
- acceso a explicar un caso sin bloquear la marcación.

> **Inferencia de diseño:** “offline” no debe ser una pantalla de error, sino un estado operativo con cola, hora declarada, posterior hora de recepción y resultado de conciliación.

### 7.2 Web

Debe concentrar planificación, excepciones, documentos, decisiones, costos y auditoría. Se recomienda navegación lateral por dominios para roles administrativos, encabezado con empresa/período y un centro de trabajo basado en bandejas. El dashboard abre el trabajo; no lo reemplaza.

La vista de Gerencia debe evitar el mapa individual por defecto. Es preferible mostrar cobertura agregada, calidad de evidencia, anomalías críticas y desviación por proyecto. El detalle individual se abre solo cuando la función y el caso lo justifican.

### 7.3 Kiosco

Debe tratarse como producto/canal independiente, no como simple modo responsivo. Si se aprueba, su alcance mínimo es: identificar, mostrar estado actual, ofrecer la acción válida, confirmar y cerrar sesión automáticamente. Debe contemplar suplantación, cola, accesibilidad, privacidad frente a terceros, indisponibilidad del dispositivo y recuperación.

No se recomienda incluir biometría en el diseño base. PIN, QR, fotografía o rostro son decisiones distintas de identidad y tratamiento de datos; deben evaluarse por separado. Un evento de kiosco tampoco sustituye la evidencia de ubicación periódica definida para el teléfono del empleado.

## 8. Flujos críticos

### 8.1 Alta de empresa y publicación de una regla

`Borrador → validación de rango legal → revisión por responsable → vista previa de impacto → aprobación requerida → vigencia futura/activa → historial`

- Operativos y económico/jurídicos se presentan como categorías diferentes.
- La interfaz impide publicar un horario general de 52 horas o un recargo inferior al mínimo aplicable.
- Una regla pendiente no se oculta: queda visible como no activa y con el responsable siguiente.

### 8.2 Importación de contrato u otrosí

`Documento recibido → extracción propuesta → campo + texto fuente + confianza → corrección GH con motivo → revisión jurídica si es sensible → activación por vigencia`

- El silencio documental se muestra como `No encontrado`, no como un valor predeterminado.
- Las versiones anteriores siguen accesibles.
- Una renovación enlaza continuidad, antigüedad y saldo.

### 8.3 Jornada del empleado

`Llegada → trabajo → salida a almuerzo → regreso → trabajo → salida final`

- Salida temporal, trabajo externo, permiso y marcación olvidada son ramas explícitas.
- El evento se recibe aunque sea irregular; la anomalía no bloquea ni borra la evidencia.
- Cada confirmación distingue hora del dispositivo y hora del servidor cuando no coinciden.

### 8.4 GPS o conectividad insuficientes

`Falla detectada → estado no verificable → conservar intervalos/precisión/falla → aceptar evento → solicitar o recibir evidencia alternativa → caso priorizado según contexto`

Nunca desemboca automáticamente en ausencia, descuento o sanción.

### 8.5 Revisión de anomalía

`Detección → prioridad → asignación → lectura de hechos → explicación/evidencia → propuesta de decisión → vista previa de impacto → resolución motivada → notificación → posible controversia`

Las decisiones masivas solo aplican a casos homogéneos y deben mostrar inclusiones, exclusiones e impacto antes de confirmar.

### 8.6 Clasificación y obligación

`Eventos → bloques reconstruidos → segmentos por vigencia/franja → clasificación propuesta → revisión si aplica → valor causado → pagos parciales → saldo`

La pantalla debe permitir seguir un minuto desde el evento hasta la regla y evitar que el total oculte un doble conteo diario/semanal.

### 8.7 Controversia del empleado

`Resumen notificado → consulta de hechos y clasificación → objeción/aporte → acuse de recibo → responsable/plazo operativo → resolución → ajuste enlazado si procede`

No hay vencimiento automático para objetar ni aceptación por silencio. GH puede revisar un caso tras vacaciones, festivos, incapacidad o corte; un ajuste posterior se enlaza al período original.

### 8.8 Cierre y corrección posterior

`Jornada sin anomalías → cierre automático documentado`  
`Período cerrado + nueva evidencia → ajuste compensatorio → recálculo trazable → notificación/exportación`

El usuario no “reabre y edita” silenciosamente el pasado.

## 9. Estados y anomalías

### 9.1 Estados que no deben colapsarse

| Objeto | Estados recomendados |
|---|---|
| Evento | Pendiente local, recibido, duplicado detectado, enlazado a corrección |
| Ubicación | Verificable, imprecisa, fuera de zona, no verificable, no aplicable |
| Jornada | No iniciada, abierta, en pausa/almuerzo, cerrada, incompleta, cerrada automáticamente, ajustada |
| Anomalía | Abierta, asignada, en revisión, resuelta, descartada, controvertida |
| Clasificación | Propuesta, confirmada, controvertida, ajustada |
| Obligación | Proyectada, causada, controvertida, parcialmente pagada, pagada, con saldo |
| Regla | Borrador, pendiente operativa, pendiente jurídica, aprobada futura, activa, vencida, reemplazada |
| Documento | Recibido, extracción en curso, propuesto, corregido, pendiente de aprobación, vigente, reemplazado |
| Proyecto/costo | Registrado, asignado por porcentaje, estimado, conciliado —este último reservado al alcance que lo soporte— |

### 9.2 Catálogo inicial de anomalías

| Prioridad | Casos | Tratamiento UX |
|---|---|---|
| Alta | Trabajo durante incapacidad; jornada excesiva; posible ausencia sin respaldo; disputa de tiempo/pago; corrección de período cerrado; acceso entre empresas | Interrupción visible para el rol responsable, SLA operativo, evidencia y escalamiento; nunca decisión automática irreversible. |
| Media | GPS no verificable; salida de geocerca >10 min; evento offline; duplicado; pausa anómala; trabajo no programado | Agrupación por causa/persona/fecha, resolución por lote solo con vista previa. |
| Informativa | Contrato por vencer; variación menor justificada; recordatorio de aprobación | Centro de notificaciones y digest; no competir visualmente con riesgos altos. |

El detalle debe cubrir además entradas/salidas múltiples, secuencia incorrecta, jornada sin cierre, traslado, permiso superpuesto, trabajo externo, dispositivo compartido, GPS impreciso y eventos offline fuera de orden.

## 10. Trazabilidad y certeza

### 10.1 Cadena explicable

Cada caso sensible debe poder recorrerse en ambas direcciones:

`Documento/regla vigente → horario → evento → evidencia → corrección → intervalo → clasificación → decisión → obligación → pago parcial/saldo → exportación`

La interfaz debe mostrar identificadores legibles, versiones, fechas de vigencia, autor/actor, hora del servidor, motivo y relaciones. No se recomienda exponer hashes u otros detalles técnicos como sustituto de una explicación; pueden formar parte de una vista técnica de integridad o de la exportación.

### 10.2 Taxonomía de certeza

| Etiqueta | Significado | Ejemplo |
|---|---|---|
| `Registrado` | Hecho recibido por el sistema | Entrada recibida a las 08:01 |
| `Verificable / no verificable` | Calidad de una evidencia concreta | GPS con precisión suficiente / permiso desactivado |
| `Extraído` | Dato propuesto desde documento, no confirmado | Horario detectado en cláusula |
| `Propuesto` | Resultado reproducible del motor, sujeto a revisión | 30 min extra nocturna |
| `Confirmado` | Decisión del rol autorizado | Corrección aceptada por GH |
| `Estimado` | Aproximación con límites explícitos | Costo por porcentaje de asignación |
| `Pendiente jurídico` | No habilitado para efecto económico | Pago de extras al terminar contrato |
| `Pagado documentado` | Pago con soporte registrado | Abono parcial enlazado a obligación |

> **Inferencia de diseño:** se recomienda mostrar la etiqueta de certeza junto al valor, no en una leyenda distante. Un total puede contener componentes con certezas distintas y debe desglosarlas.

### 10.3 Exportación de caso

Antes de exportar, el usuario elige propósito, alcance, período y destinatario. La vista previa indica datos sensibles y exclusiones. El resultado debe permitir reconstruir evento, regla, decisión y pago/saldo sin incluir datos de otra empresa ni salud/salario ajenos al caso. La descarga queda auditada.

## 11. Riesgos de UX y mitigaciones

| Riesgo | Consecuencia | Mitigación de diseño |
|---|---|---|
| Copiar un competidor completo | Heredar supuestos ajenos a Colombia y al SRS | Mix documentado por problema; pruebas con cada rol. |
| Dashboard como producto | Oculta casos y trabajo pendiente | Cada indicador abre la bandeja o evidencia que lo explica. |
| Color como única señal | Errores y barreras de accesibilidad | Texto, icono, posición y resumen accesible. |
| GPS presentado como verdad | Decisiones salariales/disciplinarias indebidas | Mostrar calidad, intervalo y limitación; `no verificable` no equivale a ausencia. |
| Corrección presentada como edición | Pérdida de historia y defensa | Nuevo evento enlazado, comparación y motivo obligatorio. |
| Exceso de aprobación manual | GH/Gerencia se convierten en cuello de botella | Cierre automático normal y bandeja solo de excepciones. |
| Automatización masiva opaca | Daño multiplicado | Casos homogéneos, vista previa, exclusiones, responsable y reversión por ajuste. |
| Mezclar proyección, causado y pagado | Decisión financiera equivocada | Columnas, colores y totales separados; definiciones junto al dato. |
| Mapa individual por defecto | Vigilancia desproporcionada | Agregación primero; acceso individual justificado y auditado. |
| Datos de salud visibles al supervisor | Violación de mínimo acceso | Vistas separadas; el supervisor recibe solo la restricción operativa necesaria. |
| Kiosco con lista pública o sesión abierta | Suplantación y exposición | Identificación privada, cierre automático, recuperación y registro de canal. |
| Marca blanca altera semántica | Estados incoherentes entre clientes | Tokens de marca separados de los colores semánticos reservados. |
| Lenguaje de “nómina lista” en MVP 1 | Falsa certeza jurídica/contable | Etiquetas persistentes de borrador, proyección y pendiente. |

## 12. Decisiones consideradas al elegir stack

Esta lista se redactó antes de [ARCHITECTURE.md](ARCHITECTURE.md), que ya selecciona los componentes base. Los contratos de experiencia siguientes todavía deben probarse en dispositivos y flujos reales:

1. **Aplicación móvil:** requisitos mínimos de uso sin conexión, captura permitida durante el bloque, sincronización, Android/iPhone personales soportados y actualización administrada.
2. **Web responsiva o cliente móvil dedicado:** decisión basada en capacidades verificadas de ubicación, segundo plano, almacenamiento seguro, accesibilidad y operación offline; no en preferencia de framework.
3. **Modelo de sincronización:** identidad del evento, orden, idempotencia, duplicados, correcciones y conflictos entre hora declarada/servidor.
4. **Ubicación:** precisión, frecuencia, geocercas, consumo, permisos, fallas, retención y prueba visible de detención fuera de jornada.
5. **Kiosco:** dispositivos/sistemas operativos, modo administrado, autenticación, accesibilidad, privacidad física y continuidad sin red.
6. **Identidad y biometría:** si realmente entra al alcance, qué problema resuelve, base jurídica, proveedor, almacenamiento, alternativa no biométrica y proceso ante falso rechazo.
7. **Documentos y extracción:** formatos, OCR/extracción, confianza, anclaje al texto fuente, revisión y versionado.
8. **Motor explicable:** cómo representar segmentos, reglas/versiones, precisión, redondeos y reproducción histórica sin acoplar la UX a una implementación concreta.
9. **Multiempresa y marca blanca:** aislamiento de sesión/búsqueda/exportación, contexto visible, soporte excepcional y límites configurables de tema.
10. **Tiempo real:** qué estados necesitan actualización inmediata y cuáles toleran refresco; degradación cuando el canal falla.
11. **Notificaciones:** canales, entrega, acuse, prioridad, silencio operativo y evidencia de contenido enviado.
12. **Exportación e integridad:** formatos probatorios, firma/sello si aplica, tamaño, datos sensibles, restauración y verificación.
13. **Accesibilidad y localización:** objetivo medible, lectores de pantalla, contraste, teclado, tamaño táctil, formatos COP/fecha/hora y lenguaje colombiano.
14. **Analítica de producto:** eventos mínimos para medir éxito sin convertir la telemetría en vigilancia laboral adicional.
15. **Estrategia de componentes:** cómo materializar tokens, estados, tablas densas, líneas de hechos y paneles de explicación sin condicionar ahora una librería.

## 13. Validaciones de diseño antes de construir

1. Probar en prototipo el flujo completo de jornada con empleado de campo, incluyendo sin señal, GPS impreciso y marcación olvidada.
2. Probar con supervisor una bandeja de 20 casos mezclados y medir si prioriza correctamente sin ver salario ni salud.
3. Probar con GH la extracción de un contrato silencioso y uno con cláusula sensible; verificar que no active reglas por accidente.
4. Probar con Gerencia si distingue costo estimado, causado y pagado y si puede explicar una desviación por proyecto.
5. Probar con abogado el comparador de cláusula/regla/vigencia y el bloqueo de activación.
6. Probar una corrección posterior al cierre y reconstruir la historia sin explicación oral del diseñador.
7. Probar la exportación de un caso y verificar que no mezcle otra empresa ni datos fuera del propósito.
8. Solo si el kiosco se aprueba, probar suplantación, privacidad de pantalla, accesibilidad, pérdida de red y recuperación.

## 14. Resultado recomendado

El producto debe sentirse menos como un “reloj con dashboard” y más como un sistema de **hechos laborales explicables**. La rapidez de marcación viene de Jibble, Sesame y Connecteam; la planificación de Buk, Timesoft y Factorial; la salud operativa de Kronoss y Falcon Cloud; y la lectura por proyecto de Clockify. La ventaja propia no es el color ni un gráfico: es que cada rol puede actuar sin confundir evidencia, inferencia, aprobación, obligación y pago.

Esta recomendación puede orientar wireframes y pruebas de usabilidad. No autoriza reglas jurídicas pendientes, biometría, monitoreo en producción ni nómina del MVP 2. La selección técnica posterior está en [ARCHITECTURE.md](ARCHITECTURE.md).
