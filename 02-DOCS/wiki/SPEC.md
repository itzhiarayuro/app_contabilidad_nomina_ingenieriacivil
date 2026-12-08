# SRS — Especificación de Requisitos de Software

> Actualización autorizada 2026-12-04: el plan «Horas y liquidaciones como centro» define el recorrido vigente de GH/Gerencia. [Implementación, reglas y pendientes](HORAS-Y-LIQUIDACIONES-CENTRO.md). Prevalece sobre menús/recorridos históricos contradictorios. Las correcciones autorizadas se guardan con motivo e historial; una publicación conocida entra por vigencia y una desconocida requiere seguimiento técnico, no una pregunta bloqueante al usuario. La tabla de pendientes distingue estimados de nómina, comparación de prestaciones y cierre integral aún no implementado.

## Sistema de Control de Asistencia, Horas Extras y Liquidación

**Versión:** 1.0  
**Fecha:** 24 de noviembre de 2026  
**Producto:** SaaS multi-tenant marca blanca  
**Cliente piloto:** Empresa de ingeniería civil y ambiental (3 sedes (una oficina de operación, la oficina de gerencia, oficina de gh todas 3 separadas geográficamente a pocos metros de distancia), ~40 empleados de planta + 78 profesionales)  
**Normativa base:** Código Sustantivo del Trabajo (CST), Ley 2101 de 2021, Ley 2466 de 2025

> **Instrucción para cualquier agente de código:** Lee este documento completo y devuelve un resumen de lo que entendiste y tus dudas antes de escribir una línea de código.

---

## 1. Qué es y por qué existe

### 1.1 El problema de hoy

La empresa maneja contratos, horas trabajadas y liquidaciones en múltiples archivos Excel con errores graves:

- Las horas extras se ingresan a mano sin ningún registro de quién las autorizó.
- El cálculo del pago neto al empleado está equivocado.
- Cada vez que alguien sale de la empresa la liquidación se hace manualmente desde cero.
- No hay control real de quién llegó, a qué hora ni desde dónde.
- El divisor de hora puede estar desactualizado o como se hace manual se hace insostenible en ocasiones.
- se debe revisar con minusiosidad los recargos de cada cambio de ley y de ciclo del gobierno de colombia.

### 1.2 Lo que se construye

Una aplicación web y que sea de fácil uso móvil (o si es posible apk nativa sin muchas modificaciones) donde cada empleado registra su jornada desde el celular con cuatro botones simples. El sistema calcula automáticamente las horas trabajadas y las extras según las políticas, reglas y normas de la empresa acumula todo durante el contrato, y cuando este termina genera el borrador de liquidación para que GH lo revise y apruebe. Todo queda registrado de forma permanente y nadie puede borrar ni modificar el historial, pero si se puede descarga constantemente los excel para hacer alguna revisión manual que no debería pasar pero en gh les gusta.

### 1.3 Visión de negocio

Este sistema se vende a otras empresas como un producto SaaS bajo su propia marca (marca blanca). La empresa de ingeniería civil y ambiental es el primer cliente piloto. Cada empresa tiene su propio espacio, sus propios empleados y sus propios datos, completamente separados entre sí.

---

## 2. Quiénes lo usan y qué pueden hacer

### 2.1 Super Admin — el dueño del SaaS

- Ve todo, de todas las empresas.
- Carga y actualiza la normativa laboral colombiana (tarifas, recargos, festivos, jornadas), pero debería hacerse automáticamente con algún scraping en la normativa colombiana.
- Ve el log completo e inmutable de todo lo que ha pasado.
- Es el único que puede configurar aspectos globales.
- Es el único que ve el análisis de novedades de los Excel importados.
- No puede borrar ni editar registros históricos.

### 2.2 Gerente — uno por empresa

- Ve el dashboard de su empresa: horas de cada empleado, extras acumuladas, alertas abiertas, contratos por vencer y el valor proyectado a pagar en liquidaciones.
- Autoriza trabajo en festivos y fuera del horario.
- Aprueba, aprueba parcialmente o rechaza horas extras.
- Puede corregir marcaciones con justificación obligatoria.
- Genera reportes en Excel y PDF.

### 2.3 GH — Gestión Humana, uno por empresa

- Registra y aprueba permisos, incapacidades, vacaciones y licencias.
- Revisa y resuelve las alertas del día.
- Puede corregir marcaciones con justificación.
- Revisa el borrador de liquidación cuando termina un contrato y, si lo aprueba, el documento queda bloqueado de forma permanente y se genera el PDF.

### 2.4 Empleado — cualquier persona con contrato vigente

- Solo ve lo suyo desde el celular.
- Tiene cuatro botones: Llegué, Salí a almuerzo, Regresé de almuerzo, Salí.
- Ve cuántas horas trabajó hoy y en el mes.
- Ve cuántas extras lleva acumuladas (separadas en aprobadas y pendientes de aprobación).
- Ve una proyección estimada de cuánto le corresponde en la liquidación final.
- Puede solicitar permisos desde la app.

---

## 3. El día a día del empleado

### 3.1 Secuencia normal de un día

El empleado abre la app y ve un botón grande según lo que toca hacer a continuación. El sistema sabe cuál botón habilitar según el estado del día y el contrato.

1. **Llega** y toca **Llegué**: el sistema registra la hora oficial del servidor, el GPS y el dispositivo.
2. **Sale a almorzar** y toca **Salí a almuerzo**: mismo registro.
3. **Regresa** y toca **Regresé de almuerzo**: mismo registro.
4. **Sale al final del día** y toca **Salí**: mismo registro.

Los cuatro botones validan el GPS contra **todas las sedes registradas** de la empresa. Un empleado puede llegar a la sede 1 y almorzar en la sede 2 sin problema.

### 3.2 Lo que el empleado no ve

El GPS. Solo aparece el mensaje "Marcación registrada". Las validaciones de ubicación son silenciosas y solo generan alertas internas para GH y el gerente.

### 3.3 Sin internet

La app guarda la marcación en el celular y la sincroniza al reconectarse. Queda marcada como "pendiente de revisión" porque la hora del celular no es confiable. GH decide si acepta o rechaza, pero siempre y cuando haya alguna gran diferencia respecto a lo normal estadísticamente de la empresa. Se muestra la diferencia entre la hora del celular y la hora de sincronización como dato para GH.

### 3.4 Marcación olvidada

Si se le olvidó marcar ayer, puede hacerlo desde la app con una justificación obligatoria. Queda marcada como "extemporánea" y GH la revisa, aunque no debería passar nunca.

### 3.5 Con permiso ese día

- Si el permiso es de día completo, los botones no están disponibles, a no ser que haya pedido permiso y se necesito urgente trabajar, entonces luego de aprobación por gerencia o gh se habilita.
- Si es de horas, solo se muestran los botones que correspondan al estado del día.

### 3.6 Protección contra doble toque

El botón se deshabilita tras tocarlo y muestra confirmación visual. Si de todas formas ocurre una doble marcación del mismo tipo, el sistema genera una alerta en vez de bloquear.

---

## 4. Las reglas del tiempo

### 4.1 Horario base

El horario viene del contrato. El horario por defecto es lunes a viernes de 8:00 a 18:00 y sábados de 8:00 a 16:00, pero se puede cambiar en la configuración de cada contrato. Los cambios de horario tienen fecha de vigencia para no alterar el pasado, además se puede hacer cambios regularmente y previamente informado con el equipo, es mas se me ocurre que ellos firmen virtualmente cada cambio de horario grupal o particular

### 4.2 Hora del servidor

La hora del servidor manda siempre. El celular del empleado no cuenta. La hora oficial es la que registra el servidor en el momento de la marcación.

### 4.3 Atrasos

No hay minutos de gracia. Si alguien llega tarde sin permiso aprobado, se genera una alerta de atraso. No se descuenta automáticamente. GH decide, pero la alerta siempre queda registrada.

### 4.4 Llegada temprana

- **Sin permiso previo:** El tiempo empieza a contar desde la hora pactada en el contrato. Si llegó a las 7:30 y el horario es 8:00, el sistema cuenta desde las 8:00. Los 30 minutos anteriores quedan como dato informativo.
- **Con permiso previo aprobado:** El tiempo desde la marcación real cuenta como horas extras.

### 4.5 Apertura tardía de la oficina

GH registra un evento "Retraso de apertura de sede" con justificación. Eso anula la alerta de atraso del empleado, anula cualquier descuento que se hubiera generado, y el tiempo cuenta desde la hora de su contrato.

### 4.6 Almuerzo

Son exactamente 60 minutos en cualquier momento del día. No hay una ventana fija. Si se pasa de los 60 minutos se genera una alerta. Si no saca almuerzo sin un permiso que lo justifique, también se genera una alerta.

### 4.7 Trabajo fuera del horario

Todo lo que se trabaje antes o después del horario pactado entra al cálculo de horas extras según el tipo de recargo que corresponda por normativa. Las horas extras después de la salida también requieren autorización.

### 4.8 Festivos y domingos

Nadie puede marcar en un festivo o domingo sin que el gerente lo haya habilitado previamente en el sistema para esa persona y esa fecha. Si alguien intenta marcar sin autorización, se genera una alerta. El gerente habilita esto desde un panel donde selecciona persona, fecha y motivo.

### 4.9 Jornadas que cruzan la medianoche y turnos extendidos

- **Regla general de turnos:** No existen turnos nocturnos rotativos estándar (ej. 22:00 a 06:00). La operación es de régimen diurno de oficina (ej. L-V 8:00 a 18:00 y sábados de 8:00 a 16:00 o según contrato).
- **Jornadas continuas extendidas (Salidas post-medianoche):** De manera excepcional por necesidades de entrega u operación, un colaborador puede ingresar a las 8:00 a. m. de un día y marcar su salida definitiva pasada la medianoche (en la madrugada del día siguiente, ej. 01:30 a. m.).
  - **Tratamiento en el sistema:** El botón **Salí** cierra esa jornada como una **única jornada continua extendida**.
  - **Cómputo de horas y recargos:** El motor de cálculo computa la jornada completa vinculada a la fecha de inicio. La fracción trabajada a partir de las 19:00 p. m. y durante la madrugada se clasifica automáticamente con los recargos nocturnos correspondientes (recargo nocturno ordinario y/o horas extras nocturnas según normativa vigente).
  - **Inicio del día siguiente:** Si el colaborador debe presentarse nuevamente a las 8:00 a. m. de ese mismo día calendario, podrá pulsar **Llegué** con normalidad, iniciando un nuevo registro diario independiente, ya que la jornada anterior quedó formalmente cerrada con su salida.
- **Jornada que no cierra (Olvido de salida):** Si el colaborador no marcó **Salí** y al día siguiente intenta pulsar **Llegué**, el sistema no bloquea la acción pero genera una alerta prioritaria de **Secuencia/Jornada no cerrada**, requiriendo que GH cierre o valide la hora efectiva de salida del día previo.

### 4.11 Auditoría técnica de fallas del Excel y reglas correctivas del motor

A partir de la auditoría técnica y jurídica realizada a matrices reales del caso piloto restringido:

1. **Eliminación de puntos de corte fijos horarios:**
   - _Falla histórica:_ El Excel medía horas extras solo después de un corte fijo (17:00 L-V o 13:00 sábados). Los ingresos tempranos se sumaban al total diario, pero podían desaparecer del cálculo de extras.
   - _Regla del sistema:_ El motor calcula las horas extras por **exceso de jornada sobre la jornada legal/pactada del día y semana**, sin importar si el exceso ocurrió al inicio (madrugada/mañana) o al final de la jornada.
2. **Franja nocturna temprana (05:00 a 06:00 a. m.):**
   - El trabajo realizado antes de las 06:00 a. m. se clasifica de forma automática como **jornada nocturna** (art. 160 CST / Ley 2466 de 2025).
3. **Regla de días de Incapacidad Médica y horas legales semanales:**
   - Durante días de incapacidad médica legal (EPS/ARL), el contrato suspende la obligación de prestar el servicio.
   - _Ajuste semanal:_ Las horas legales de los días de incapacidad (ej. 28 horas por 4 días) se **descuentan del total de horas legales exigibles de la semana**, de modo que las horas extras legítimamente causadas en los días trabajados de esa misma semana no sean absorbidas indebidamente como supuestas "horas faltantes".
   - _Incompatibilidad de incapacidad y sobretiempo:_ Si en un día amparado por incapacidad el sistema registra marcaciones físicas, estas no se liquidan como horas extras; se emite una alerta crítica de SST y GH debe gestionar la novedad.
4. **Omisión de descansos y registros en bloque vespertino:**
   - En casos donde todo el horario se marque en un solo bloque (ej. turno continuo sin pausa de almuerzo registrada), el sistema genera la alerta de almuerzo no registrado y evalúa si medió autorización de jornada continua.

### 4.12 Regla de oro de la hora extra (Compensación de jornada ordinaria antes de sobretiempo)

De conformidad con el criterio vinculante del Concepto Jurídico Laboral:

- **Prioridad de cobertura de jornada ordinaria:** Para que se cause una hora extra (trabajo suplementario), es requisito indispensable que primero se haya cumplido la totalidad de la jornada ordinaria diaria pactada (ej. 8 horas) o legal semanal.
- **Caso de déficit horario en la jornada:** Si un trabajador labora menos tiempo en la mañana por causas no imputables a la empresa (llegada tarde injustificada, permiso personal no remunerado, etc.) y posteriormente labora tiempo adicional en la tarde o noche, **dicho tiempo adicional primero entra a cubrir el déficit de la jornada ordinaria adeudada**.
- **Aplicación de recargos nocturnos:** Si el tiempo de cobertura ordinaria se realiza dentro de la franja nocturna (19:00 p. m. a 06:00 a. m.), se remunera como **hora ordinaria con recargo nocturno ordinario (35%)**, pero **en ningún caso como hora extra**, ya que no existe exceso de jornada sino cumplimiento tardío de la jornada base. Solo las horas que superen el tiempo neto pactado del día constituirán trabajo suplementario (extra).

### 4.13 Pausas no autorizadas e interrupciones (Salidas no autorizadas / "Desayunos" > 10 min)

- **Impacto y delimitación:** A diferencia de la pausa de almuerzo (60 minutos, libre de realizarse dentro o fuera de cualquier sede), los tiempos de trabajo ordinario exigen presencia y disponibilidad en el puesto laboral.
- **Detección y registro de salidas temporales:** Si un empleado abandona el perímetro de la sede por más de 10 minutos en horario laboral sin haber tramitado un permiso o salida laboral externa (ej. salidas informales a desayunar o diligencias personales no pactadas):
  - El sistema detecta la salida de la geocerca o permite al supervisor registrar la interrupción.
  - Se genera una alerta de **Interrupción / Salida no autorizada**.
  - El tiempo neto fuera de la sede se descuenta del cómputo de horas efectivamente laboradas de la jornada, requiriendo justificación o aprobación de GH/Gerente para no afectar el salario o la cobertura de la jornada ordinaria diaria.

---

## 5. Contratos y salarios

### 5.1 Un contrato por persona

Cada persona tiene un contrato activo. El sistema soporta todos los tipos:

| Tipo de contrato              | Genera horas extras | Genera liquidación laboral | Cotiza a seguridad social |
| ----------------------------- | ------------------- | -------------------------- | ------------------------- |
| Término indefinido            | Sí                  | Sí                         | Sí                        |
| Término fijo                  | Sí                  | Sí                         | Sí                        |
| Obra o labor                  | Sí                  | Sí                         | Sí                        |
| Prestación de servicios       | No (factura)        | No                         | No (independiente)        |
| Aprendizaje SENA              | Reglas especiales   | Reglas especiales          | Parcial                   |
| Dirección, confianza y manejo | No (Art. 162 CST)   | Sí                         | Sí                        |
| Salario integral              | No (ya incluido)    | Sí (sobre 70%)             | Sí                        |

### 5.2 Lectura del contrato PDF

El contrato se sube como PDF. El sistema lee el PDF automáticamente y extrae los campos principales: nombre, cédula, tipo de contrato, fechas, salarios, horario. Un humano revisa que todo quedó correcto antes de guardar. El PDF queda archivado como fuente de verdad.

### 5.3 Dos salarios por contrato y pagos no salariales (Art. 128 CST)

Cada contrato puede estructurarse con:

- **Salario base de cotización:** el valor sobre el cual se calculan los aportes a seguridad social (salud, pensión, ARL) y parafiscales.
- **Salario pactado / Remuneración total acordada:** el valor total acordado con el trabajador.

**Blindaje jurídico y configuración (Art. 128 CST):**

- La diferencia entre el salario base y el valor total pactado no puede ser arbitraria; en el sistema se desglosa y parametriza mediante **conceptos no constitutivos de salario** expresamente pactados por escrito en el contrato (ej. auxilio de rodamiento, herramientas de trabajo, auxilio no salarial de alimentación o bonificaciones por mera liberalidad).
- **Control del límite legal 60/40 (Ley 1393 de 2010):** El sistema audita que la suma de pagos no salariales no supere el 40% del total de la remuneración mensual del trabajador; cualquier exceso sobre dicho 40% se suma automáticamente a la base de cotización de seguridad social.
- Los paneles de configuración del sistema permiten a GH y al Super Admin tipificar cada concepto como _Salarial_ (base de prestaciones, horas extras y seguridad social) o _No Salarial_. En la colilla o comprobante de pago quincenal se reflejan ambos conceptos de forma transparente y discriminada.

### 5.4 Vigencias

Los horarios y los salarios tienen fecha de vigencia. Cuando se modifica un horario o salario, el nuevo valor aplica desde la fecha indicada. Los cálculos anteriores a esa fecha usan el valor vigente en ese momento. Nunca se altera el pasado.

### 5.5 Normativa versionada

Todos los porcentajes, recargos, festivos, jornadas máximas y tarifas de cotización viven en una tabla de configuración con fecha de vigencia. Cuando la ley cambia, se agrega la nueva versión con su fecha y el sistema usa automáticamente la versión correcta según la fecha de cada evento calculado.

**Tabla de normativa vigente desde julio 2026 (Ley 2101/2021 + Ley 2466/2025):**

| Concepto                            | Recargo sobre hora ordinaria | Factor total | Franja               |
| ----------------------------------- | ---------------------------- | ------------ | -------------------- |
| Recargo nocturno ordinario          | 35%                          | 1.35         | 19:00 – 06:00        |
| Hora extra diurna                   | 25%                          | 1.25         | 06:00 – 19:00        |
| Hora extra nocturna                 | 75%                          | 1.75         | 19:00 – 06:00        |
| Recargo dominical/festivo ordinario | 90% (100% desde jul-2027)    | 1.90         | Diurno en dom/fest   |
| Recargo nocturno dom/fest           | 125%                         | 2.25         | Nocturno en dom/fest |
| Extra diurna dom/fest               | 115%                         | 2.15         | Diurno en dom/fest   |
| Extra nocturna dom/fest             | 165%                         | 2.65         | Nocturno en dom/fest |

**Jornada máxima:** 42 horas semanales.  
**Divisor mensual:** 210 horas/mes.  
**Valor hora ordinaria:** Salario pactado ÷ 210.

### 5.6 Festivos por sede

Si las dos oficinas están en ciudades distintas, cada ciudad tiene su propio calendario de festivos locales.

### 5.7 Alerta de contrato por vencer

El sistema avisa con una anticipación configurable cuando un contrato está próximo a terminar.

### 5.8 Contrato término fijo renovado

Es un contrato nuevo con acumulado de extras en cero. GH y el gerente tienen un panel para decidir si el contrato que termina genera liquidación o se renueva directamente. Reglas de renovación (Ley 2466/2025): los contratos inferiores a un año solo se renuevan hasta 4 veces; la siguiente prórroga debe ser de mínimo un año.

### 5.9 Cargos excluidos de extras

Los empleados con cargos de dirección, confianza y manejo (Art. 162 CST) y los de salario integral no generan horas extras. Este atributo se configura en el contrato.

---

## 6. Horas extras y liquidación quincenal vs diferida

### 6.1 Regla central y esquema de liquidación

El sistema soporta dos modalidades de liquidación de horas extras según la parametrización de cada contrato:

1. **Liquidación quincenal ordinaria (Estándar Legal):**
   - Las horas extras aprobadas se liquidan y pagan en la colilla quincenal correspondiente al período en que se causaron.
   - Es la opción recomendada jurídicamente para mitigar riesgos por salarios insolutos o sanciones moratorias (Art. 65 CST).

2. **Acumulación diferida con pacto contractual expreso:**
   - Para contratos donde existe un acuerdo o pacto expreso firmado con el trabajador para acumular las horas extras y liquidarlas al vencimiento/terminación del contrato, el sistema permite activar este modo.
   - El ledger acumula día a día las horas aprobadas y su valorización con base en la normativa de la fecha en que se causaron.
   - El empleado y GH visualizan en todo momento en su app el saldo acumulado en pesos y el desglose de horas causadas.
   - El sistema almacena como soporte el anexo o cláusula contractual del pacto firmado.

### 6.2 Autorización de extras

El gerente puede autorizar de tres formas equivalentes:

1. **El día anterior:** programa las extras con anticipación.
2. **La mañana del mismo día:** indica que habrá extras ese día.
3. **Durante la jornada:** decide sobre la marcha que se trabajen extras.

También puede **ratificarlas al día siguiente** si se trabajaron sin autorización previa. En todos los casos queda registrado quién autorizó y cuándo.

Los tres modos producen el mismo resultado: **extra aprobada**.

### 6.3 Aprobación del gerente — el Jarvis de 5 minutos

Cada mañana el gerente abre la app y encuentra una bandeja con todo lo que necesita resolver del día anterior. El objetivo es que no le tome más de 5 minutos.

**Lo que muestra la bandeja:**

- Quién trabajó horas extra ayer.
- Cuántas horas de cada tipo.
- El valor estimado.

**Lo que puede hacer:**

- **Aprobar todo en bloque:** un solo toque.
- **Aprobar persona por persona:** puede hacer aprobación parcial (menos horas de las que se trabajaron) o reclasificar el tipo de hora.
- **Rechazar con motivo:** las horas no aprobadas quedan permanentemente registradas en el historial pero no se pagan.

### 6.4 Visibilidad del empleado

El empleado siempre ve su acumulado separado en dos columnas:

- **Extras aprobadas** (con valor estimado).
- **Extras pendientes de aprobación** (sin valor).

### 6.5 Recordatorio automático

Si pasan 48 horas sin decisión sobre unas extras registradas, el sistema envía un recordatorio dentro de la app. Nunca se auto-aprueba nada sin intervención humana.

### 6.6 El ledger de extras

Por cada día y tipo de recargo el sistema guarda una fila inmutable:

| Campo                | Descripción                             |
| -------------------- | --------------------------------------- |
| Fecha                | Día trabajado                           |
| Empleado             | ID del empleado                         |
| Contrato             | ID del contrato vigente ese día         |
| Tipo de recargo      | Diurna, nocturna, dom/fest diurna, etc. |
| Horas                | Cantidad de horas de ese tipo           |
| Valor hora ordinaria | Salario pactado ÷ 210 ese día           |
| Recargo aplicado     | Porcentaje según normativa vigente      |
| Valor total          | Horas × valor hora × factor             |
| Versión de normativa | Referencia a la versión usada           |
| Estado               | Aprobada / Rechazada / Pendiente        |
| Autorizado por       | Quién aprobó                            |
| Fecha autorización   | Cuándo se aprobó                        |

Este registro nadie puede modificarlo.

### 6.7 La proyección

La proyección que ve el empleado y GH es claramente una estimación, no un valor oficial. Se muestra con una etiqueta explícita: "Estimación — no es un valor contable".

### 6.8 Validación diaria y notificación al empleado (Blindaje legal)

Conforme al dictamen del Concepto Jurídico Laboral para evitar controversias y reclamaciones tardías:

- **Flujo de validación diaria:** Al cierre de cada jornada (o en la bandeja matutina del supervisor/gerente), las marcaciones, excesos, permisos e incidencias son aprobados, observados o rechazados.
- **Notificación automática al trabajador:** Una vez el supervisor valida o modifica la jornada del día, el sistema genera automáticamente una notificación al empleado (vía alerta push en la app móvil y/o correo electrónico) indicando:
  - Estado del día: Validado / Con observaciones / Rechazado.
  - Horas ordinarias efectivas computadas.
  - Horas extras reconocidas (diurnas, nocturnas, festivas) y concepto aplicado.
  - Deducciones por ausencias o interrupciones injustificadas con su respectivo motivo.
- **Trazabilidad y conformidad:** Si el trabajador no presenta objeción sustentada dentro de las 48 horas siguientes a la notificación, el registro adquiere carácter de aceptación formal para efectos del archivo de auditoría laboral y colilla quincenal.

---

## 7. Permisos y ausencias — sin burocracia

### 7.1 Dos categorías según la legislación colombiana

**Legales obligatorios** — el empleador no puede negarlos:

| Permiso                   | Remunerado     | Base legal                    |
| ------------------------- | -------------- | ----------------------------- |
| Cita médica               | Sí             | Ley 2466/2025                 |
| Calamidad doméstica grave | Sí             | Art. 57 CST                   |
| Luto                      | Sí             | Ley 1280/2009 + Ley 2466/2025 |
| Licencia de maternidad    | Sí             | Ley 1822/2017                 |
| Licencia de paternidad    | Sí             | Ley 2114/2021                 |
| Sufragio (votar)          | Sí (medio día) | Art. 258 C.P.                 |
| Comisión sindical         | Sí             | Art. 57 CST                   |
| Acompañamiento escolar    | Sí             | Ley 2466/2025                 |
| Endometriosis             | Sí             | Ley 2466/2025                 |

El sistema los registra automáticamente como aprobados en cuanto GH los recibe. GH solo gestiona la documentación de soporte cuando aplica.

**Por acuerdo** — GH o el gerente decide:

| Permiso             | Remunerado    | Notas                            |
| ------------------- | ------------- | -------------------------------- |
| Diligencia personal | Según acuerdo | Puede ser remunerado o no        |
| Compensatorio       | Sí            | Descanso por trabajo en dom/fest |

Se aprueban o rechazan con un toque.

### 7.2 El flujo completo

1. Empleado abre la app.
2. Toca "Solicitar permiso".
3. Elige el tipo.
4. Indica fecha y rango de horas (o día completo).
5. Agrega una nota opcional.
6. Envía.
7. GH recibe y aprueba o rechaza con un toque.

El proceso completo toma menos de 2 minutos.

### 7.3 Efecto en el cálculo

Cuando un permiso queda aprobado, el sistema ajusta automáticamente el cálculo del día:

- Las horas de permiso remunerado cuentan como ordinarias trabajadas.
- Las no remuneradas se descuentan según la normativa.

### 7.4 Permiso retroactivo

Si se aprueba hoy un permiso de ayer, las anomalías de ese día se cierran automáticamente.

### 7.5 Vacaciones

El sistema lleva el saldo de días causados (15 días hábiles por año) y días tomados. El empleado puede solicitarlas desde la app con el mismo flujo de permisos.

### 7.6 Liquidación de incapacidades y afectación de conceptos

Siguiendo las directrices del Concepto Jurídico y la normativa de seguridad social en Colombia:

- **Incapacidad por enfermedad general:**
  - Días 1 y 2: A cargo del empleador, remunerados al 66.67% del salario base de cotización (nunca inferior al SMMLV proporcional).
  - Día 3 en adelante: Reconocidos por la EPS conforme al trámite de transcripción gestionado por GH.
- **Incapacidad por accidente de trabajo o enfermedad laboral (ARL):**
  - Remuneradas al 100% del IBC desde el día 1 con cargo a la ARL.
- **Afectación del auxilio de transporte:**
  - El auxilio de transporte solo se causa por días efectivamente laborados con desplazamiento al puesto de trabajo. El sistema descuenta proporcionalmente el auxilio de transporte en los días amparados por incapacidad médica, licencias y ausencias.
- **Impacto en jornada semanal (Blindaje contra absorción de extras):**
  - Los días de incapacidad médica no pueden tratarse como "tiempo en deuda". El sistema deduce las horas legales de los días incapacitados (ej. 28 horas por 4 días) de la jornada semanal legal exigible, impidiendo que absorban o anulen las horas extras ganadas en los días efectivamente laborados de esa misma semana.
- **Prohibición de trabajo en incapacidad:**
  - Durante un período amparado por incapacidad médica legal, queda terminantemente prohibida la prestación de servicios. Si un trabajador registra marcaciones en días de incapacidad, el sistema genera una alerta crítica de SST y bloquea la liquidación de dicho tiempo como hora extra.

---

## 8. El resumen diario del gerente

Cada mañana el gerente abre la app y encuentra una bandeja con todo lo que necesita resolver del día anterior. El objetivo es que no le tome más de 5 minutos.

### 8.1 Lo que muestra la bandeja

- Quién trabajó horas extra ayer.
- Cuántas horas de cada tipo.
- El valor estimado.
- Alertas nuevas agrupadas por empleado y día.
- Pendientes de días anteriores (no solo "hoy").

### 8.2 Acciones

- Aprobar todo en bloque.
- Revisar persona por persona para hacer aprobación parcial o rechazo con motivo.

Las horas extras no aprobadas quedan permanentemente registradas en el historial pero no se pagan.

---

## 9. Alertas y anomalías

### 9.1 Regla general

El sistema detecta situaciones irregulares automáticamente y las pone en una bandeja visible para GH, el gerente y el super admin. **Nunca bloquea al empleado. Siempre registra.**

### 9.2 Catálogo de anomalías

| Anomalía                       | Descripción                                         | Quién resuelve |
| ------------------------------ | --------------------------------------------------- | -------------- |
| Doble entrada o doble salida   | Dos marcaciones del mismo tipo seguidas             | GH             |
| Secuencia incorrecta           | Ej: salida sin haber registrado entrada             | GH             |
| Salida sin marcar              | Pasó la hora de salida y no hay marcación           | GH             |
| Almuerzo sin justificación     | No se marcó el almuerzo sin permiso que lo explique | GH             |
| Almuerzo excedido              | Se pasó de 60 minutos                               | GH             |
| Atraso sin permiso             | Llegó después del horario sin permiso aprobado      | GH             |
| Fuera de sede                  | Marcación desde fuera de las sedes registradas      | GH             |
| Offline                        | Hora puede no ser confiable (muestra diferencia)    | GH             |
| Día de permiso con marcación   | Marcó estando con permiso de día completo           | GH             |
| Festivo sin autorización       | Marcó en festivo sin que el gerente lo habilitara   | GH / Gerente   |
| Extras sin autorización        | Horas fuera del horario sin aprobación previa       | Gerente        |
| Contrato por vencer            | Anticipación configurable                           | GH / Gerente   |
| Marcación extemporánea         | De un día anterior                                  | GH             |
| Jornada sin cerrar             | El día anterior no se cerró                         | GH             |
| Dos cuentas, mismo dispositivo | Dos personas marcaron desde el mismo celular        | GH             |

### 9.3 Estados de una alerta

Cada alerta tiene un estado: **Abierta → En revisión → Resuelta o Descartada**. Cuando se resuelve queda registrado quién la resolvió, cuándo y con qué justificación.

### 9.4 Revisión programada al cierre del día

El sistema ejecuta una revisión automática al cierre de cada jornada (no solo cuando se tocan botones) para detectar: ausencias sin registro, jornadas sin cerrar, contratos por vencer. Esto genera las anomalías correspondientes sin necesidad de que el empleado haya interactuado con la app.

---

## 10. Lo que ve cada rol

### 10.1 El empleado en el celular

- El botón que toca marcar en este momento.
- Estado del día: horas trabajadas, si tiene alertas pendientes.
- **Mi mes:** horas acumuladas en el mes.
- **Mi contrato:** extras acumuladas separadas en aprobadas y pendientes.
- Proyección estimada de liquidación (etiquetada como estimación).
- Sus permisos y solicitudes pendientes.

### 10.2 GH y el gerente

- Dashboard con todos los empleados: horas del día, del mes, extras, valor proyectado, alertas abiertas.
- Bandeja de alertas con estado, acciones disponibles y pendientes de días anteriores.
- Panel de aprobación de extras: total, parcial o rechazo con motivo.
- Panel de permisos, incapacidades y novedades.
- Panel de contratos y fechas de vencimiento.
- **Proyección de provisión (caja de ahorro):** cuánto debe reservar por cada empleado para cubrir su liquidación futura. Es una herramienta de análisis visual, no es un valor contable.
- **Asignación de personas a proyectos:** define qué porcentaje del costo de nómina de cada persona se carga a cada proyecto (opción avanzada para gerencia y GH).
- Tarjeta de asistencia por empleado: información personal, filtro de período, resumen de horas (ordinarias, no trabajadas, exceso, permisos), detalle diario con turnos, registro de marcajes con dispositivo, cálculos desglosados de jornada.
- Exportar reportes en Excel y PDF.
- Generación y aprobación de liquidaciones.

### 10.3 El super admin además

- Lo mismo que GH y gerente, de todas las empresas.
- Administración de la normativa con historial de versiones.
- Log completo e inmutable de todo lo que ha pasado en el sistema.
- Análisis de novedades de las importaciones de Excel.
- Gestión de empresas y su configuración de marca.

---

## 11. Correcciones y auditoría

### 11.1 Quién puede corregir

Gerente, super admin y GH pueden forzar o corregir marcaciones con **justificación obligatoria**. La solicitud se envía desde la app y el gerente la aprueba.

### 11.2 Log inmutable (append-only)

Cada acción del sistema genera una entrada con:

| Campo          | Descripción                         |
| -------------- | ----------------------------------- |
| Quién          | Usuario que realizó la acción       |
| Qué            | Tipo de acción                      |
| Cuándo         | Timestamp del servidor              |
| Dispositivo    | Identificador del dispositivo       |
| IP             | Dirección IP                        |
| Valor anterior | El dato antes del cambio            |
| Valor nuevo    | El dato después del cambio          |
| Justificación  | Texto obligatorio para correcciones |

Nadie puede eliminar ni editar entradas del log. IP, dispositivo y detalles del log son visibles solo para el super admin.

### 11.3 Protección post-liquidación

Una vez aprobada una liquidación, el contrato asociado se bloquea. No se pueden modificar marcaciones, extras ni datos del contrato que ya alimentaron una liquidación aprobada. Si hay un error después de aprobar, se genera una nueva liquidación que referencia la anterior. Nunca se borra ni edita la original.

---

## 12. Liquidación

### 12.1 Cuándo se dispara

Cuando termina un contrato, el sistema genera automáticamente un borrador de liquidación.

### 12.2 Tipos de terminación y sus efectos

| Motivo                                         | Indemnización                                                                   | Conceptos legales |
| ---------------------------------------------- | ------------------------------------------------------------------------------- | ----------------- |
| Vencimiento de término fijo                    | No                                                                              | Todos pro-rata    |
| Renuncia voluntaria                            | No                                                                              | Todos pro-rata    |
| Despido con justa causa                        | No                                                                              | Todos pro-rata    |
| Despido sin justa causa (indefinido)           | Sí — Art. 64 CST: 30 días primer año + 20 días por año adicional o proporcional | Todos pro-rata    |
| Terminación anticipada de fijo sin justa causa | Sí — salarios del tiempo restante                                               | Todos pro-rata    |
| Terminación de obra o labor (natural)          | No                                                                              | Todos pro-rata    |
| Contrato de un día o pocas horas               | No                                                                              | Todo proporcional |

### 12.3 Conceptos del borrador

El borrador incluye:

| Concepto                  | Fórmula                                                | Base                                      |
| ------------------------- | ------------------------------------------------------ | ----------------------------------------- |
| Salarios pendientes       | (Salario mensual ÷ 30) × días pendientes               | Salario pactado                           |
| Horas extras acumuladas   | Sumatoria del ledger de extras aprobadas               | Desglose por tipo                         |
| Cesantías                 | (Base salarial × días trabajados en el año) ÷ 360      | Salario + auxilio transporte              |
| Intereses sobre cesantías | (Cesantías × días trabajados × 0.12) ÷ 360             | 12% anual                                 |
| Prima de servicios        | (Base salarial × días trabajados en el semestre) ÷ 360 | Salario + auxilio transporte              |
| Vacaciones                | (Salario básico × días trabajados) ÷ 720               | Solo salario básico (sin aux. transporte) |
| Indemnización (si aplica) | Según tipo de terminación y Art. 64 CST                | Salario pactado                           |

> **Nota:** La prima de servicios no aplica si el contrato fue menor a 6 meses en el semestre. Las cesantías y las vacaciones se calculan siempre pro-rata sin importar cuánto dure el contrato.

### 12.4 Flujo de aprobación

1. El sistema genera el borrador con todos los cálculos desglosados.
2. GH lo revisa.
3. GH puede ajustarlo antes de aprobarlo.
4. Si aprueba: el documento queda **bloqueado para siempre** y se genera el PDF listo para firmar.
5. Si hay error después de aprobar: se genera una nueva liquidación que referencia la anterior.

### 12.5 Contrato renovado

Es un contrato nuevo con acumulado de extras en cero. GH y el gerente tienen un panel para decidir:

- Si el contrato que termina genera liquidación completa.
- O si se renueva directamente (nuevo contrato, acumulado en cero).

---

## 13. Importación del Excel histórico

### 13.1 Qué se importa

El Excel actual tiene 32 empleados activos de planta más 78 profesionales. Tiene registros mensuales de nómina con dos salarios por persona, horas extras sin aprobación, y asignación de horas por proyecto.

### 13.2 Cómo se importa

Los datos de empleados activos se convierten en un **saldo inicial de extras acumuladas** para que la proyección sea correcta desde el día 1. GH revisa y confirma ese saldo antes de que entre al sistema.

### 13.3 Análisis de novedades

El super admin ve un análisis de novedades del Excel importado como casos particulares para retroalimentar el sistema. Esto incluye los errores detectados (ARL al mínimo, divisor incorrecto, recargos faltantes).

### 13.4 Errores activos del Excel que el sistema nuevo reemplaza

| Lo que hace el Excel                                         | Lo que hace el sistema nuevo                                                               |
| ------------------------------------------------------------ | ------------------------------------------------------------------------------------------ |
| Registro manual de horas                                     | Marcaciones desde el celular                                                               |
| Cálculo manual de extras con cortes fijos (17:00 / 13:00)    | Motor automático por exceso de jornada efectiva y clasificación automática nocturna/diurna |
| Omisión de horas extras por ingreso temprano (< 08:00 a. m.) | Reconocimiento automático de horas tempranas autorizadas como sobretiempo                  |
| Liquidación en Excel                                         | Módulo con aprobación de GH                                                                |
| ARL siempre al nivel mínimo                                  | Nivel real según contrato                                                                  |
| Sin aprobación de extras                                     | Flujo formal de aprobación (Jarvis de 5 min)                                               |
| Horas de incapacidad absorbiendo extras semanales            | Descuento automático de horas legales en semanas con incapacidad                           |
| Divisor fijo 220                                             | Divisor legal 210 (actualizado automáticamente)                                            |

---

## 14. Configuración del sistema

### 14.1 Panel de configuración

Hay un panel de configuración para que el super admin y, en algunas cosas, el gerente y GH ajusten comportamientos sin necesidad de código.

| Configuración                                                             | Quién la controla                       |
| ------------------------------------------------------------------------- | --------------------------------------- |
| Quién aprueba qué en cada empresa (cadena de aprobación)                  | Super admin                             |
| Si la geocerca es informativa (solo alerta) o restrictiva (impide marcar) | Super admin                             |
| Anticipación de las alertas de contrato por vencer                        | Gerente / GH                            |
| Si las extras requieren autorización previa o se pueden ratificar después | Super admin / Gerente                   |
| Los tipos de evento y novedad disponibles para cada empresa               | Super admin                             |
| Los horarios estándar por tipo de contrato                                | GH                                      |
| El branding de cada empresa: nombre, logo y colores                       | Super admin                             |
| La normativa y sus vigencias                                              | Solo super admin                        |
| Pago de extras: mensual vs. al liquidar                                   | Super admin (requiere validación legal) |

### 14.2 Configuration Engine (Fase futura)

En fases posteriores este panel se expande para permitir agregar campos personalizados, cambiar formularios y configurar flujos de aprobación sin tocar el código, similar al módulo Studio de Odoo. Para el MVP, el super admin configura desde un panel fijo.

---

## 15. Datos personales y cumplimiento legal

### 15.1 GPS sin avisarle al empleado

Debe estar en el contrato de trabajo y en la política de tratamiento de datos (Ley 1581 de 2012). El sistema genera la plantilla, el abogado la revisa.

### 15.2 Consentimiento

Cada empleado debe firmar el consentimiento de tratamiento de datos antes de usar la app. Este consentimiento incluye explícitamente la captura de GPS.

### 15.3 Retención de datos

El log inmutable y los datos de auditoría se retienen por el tiempo que defina la normativa laboral. Los datos personales están sujetos al derecho de supresión (Ley 1581), pero los registros laborales con efectos legales se conservan.

---

## 16. Fases de construcción

| Fase                            | Qué incluye                                                                                                                                                                                                                         |
| ------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Fase 0** (antes de programar) | Modelo de datos, reglas de seguridad, lista de tipos de evento, confirmación de normativa con el abogado. Se entrega para revisión antes de tocar código.                                                                           |
| **Fase 1** (el corazón)         | Autenticación y aislamiento por empresa. Contratos con vigencias. Marcación desde el celular, validación de secuencia, GPS silencioso, modo offline, alertas, bandeja de GH, log de auditoría inmutable, vista básica del empleado. |
| **Fase 2** (el dinero)          | Normativa versionada, cálculo de horas y recargos, ledger de extras, proyección para el empleado, aprobación del gerente, lectura de PDF de contratos.                                                                              |
| **Fase 3** (los datos viejos)   | Importación del Excel histórico, saldo inicial de extras, análisis de novedades para el super admin.                                                                                                                                |
| **Fase 4** (reportes y control) | Dashboard completo, filtros, exportación a Excel y PDF, asignación de costo de nómina por proyecto, tarjeta de asistencia.                                                                                                          |
| **Fase 5** (liquidación)        | Borrador automático, aprobación de GH, inmutabilidad, PDF con firma.                                                                                                                                                                |
| **Fase 6** (SaaS completo)      | Marca blanca completa, Configuration Engine avanzado, onboarding de nuevas empresas.                                                                                                                                                |
| **Fase 7** (campo)              | Personal en obras y proyectos externos.                                                                                                                                                                                             |

Cada fase tiene pruebas antes de pasar a la siguiente. El agente de código no avanza sin confirmación humana.

---

## 17. Lo que está pendiente para el abogado

Antes de salir a producción, el abogado debe validar:

1. **Pago de extras al final del contrato.** En Colombia las horas extras son salario y normalmente se pagan en el periodo en que se causan. Diferirlas puede generar indemnización por mora. El sistema lo hace configurable, pero necesita validación legal.
2. **Contratos de prestación de servicios.** El abogado confirma cuáles personas son realmente independientes y cuáles tienen relación laboral encubierta. Esto define qué genera extras y qué genera liquidación.
3. **La tabla de normativa versionada.** El super admin cargará los valores de jornada, recargos y festivos. El abogado revisa y firma esa tabla antes de que el sistema la use en producción.
4. **GPS sin avisarle al empleado.** Debe estar en el contrato de trabajo y en la política de tratamiento de datos (Ley 1581 de 2012). El sistema genera la plantilla, el abogado la revisa.
5. **Los dos salarios.** Validar para cada tipo de contrato si tener una base de cotización diferente al salario pactado es legal.
6. **Los cálculos de liquidación.** Revisar las fórmulas de prima, cesantías, intereses, vacaciones e indemnización antes de que se usen con datos reales.
7. **El recargo dominical/festivo.** Confirmar la transición del 90% al 100% (julio 2027) y que el sistema cambie automáticamente.

---

## 18. Glosario

| Término                        | Significado                                                                            |
| ------------------------------ | -------------------------------------------------------------------------------------- |
| **Tenant**                     | Una empresa dentro del SaaS. Cada tenant tiene datos completamente separados.          |
| **Marcación**                  | El acto de un empleado tocando uno de los 4 botones.                                   |
| **Ledger**                     | Registro contable inmutable de horas extras por día, tipo y estado.                    |
| **Normativa versionada**       | Tabla de configuración con porcentajes, recargos y festivos con fecha de vigencia.     |
| **Proyección**                 | Estimación de lo que recibiría el empleado en su liquidación. No es un valor contable. |
| **Provisión (caja de ahorro)** | Simulación para GH y gerencia de cuánto dinero apartar por cada empleado.              |
| **Geocerca**                   | Perímetro virtual alrededor de una sede para validar ubicación de marcación.           |
| **GH**                         | Gestión Humana.                                                                        |
| **CST**                        | Código Sustantivo del Trabajo de Colombia.                                             |
| **Configuration Engine**       | Motor de personalización sin código (fase futura).                                     |
| **Extemporánea**               | Marcación de un día anterior con justificación.                                        |

---

## 19. Reglas que el sistema nunca rompe

1. La hora del servidor es la fuente de verdad. Siempre.
2. Ningún registro del log de auditoría se puede borrar ni editar.
3. Ninguna liquidación aprobada se puede borrar ni editar.
4. Ninguna hora extra se aprueba sola. Siempre interviene un humano.
5. Ningún empleado marca en festivo/domingo sin autorización previa del gerente.
6. Todo cambio en marcaciones o datos requiere justificación escrita.
7. La normativa se lee de la configuración versionada, nunca del código.
8. Los datos de cada empresa están completamente separados de las demás.
9. El empleado nunca ve el GPS ni los datos de auditoría.
10. Todo proceso completo del empleado toma menos de 30 segundos; todo proceso del gerente menos de 5 minutos.

## Continuación de implementación: revisión técnica y conciliación

El recorrido autorizado conserva las reglas de facilidad de uso. Las referencias únicas de comprobantes evitan duplicados; la relación pago/liquidación se valida por persona y empresa. El saldo por versión es una comparación, no una nueva obligación; un dato sin comprobar permanece pendiente. La importación debe detectar cambios del expediente desde la previsualización y conservar el antes/después al reemplazar horas. Las revisiones contractuales no pueden reactivar fechas retiradas y los cambios salariales alimentan los cálculos desde su vigencia. Estado y pruebas en [Horas y liquidaciones como centro](HORAS-Y-LIQUIDACIONES-CENTRO.md).
