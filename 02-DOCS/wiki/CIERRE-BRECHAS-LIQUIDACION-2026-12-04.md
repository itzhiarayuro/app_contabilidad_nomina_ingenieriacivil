# Brechas atendidas para preparar la liquidación de Jonathan — 4 de diciembre de 2026

## Alcance operativo

El usuario cargará personalmente salario y vigencia, fecha de ingreso y corte, auxilio de transporte, novedades y pagos previos con sus soportes. Las marcas de almuerzo pendientes también quedan para su revisión. No se editaron datos reales de Jonathan ni se creó una liquidación definitiva.

La ficha permite calcular un **borrador revisable**. Los importes no comprobados permanecen `null` y se muestran como pendientes; un cero documentado es distinto de un dato ausente. Si faltan conceptos, no hay neto integral cerrable.

## Cambios comprobables

1. Los días comerciales cuentan el 28 de febrero aislado y mantienen el total mensual al dividir una vigencia salarial el día 31. El auxilio desconocido no se convierte en cero para cesantías y prima; la base de vacaciones no exige auxilio.
2. El promedio salarial toma la ventana exacta de tres meses, considera variación del auxilio, usa días de causación luego de licencias documentadas y limita el promedio de vacaciones al último año. Un anticipo de cesantías exige capital conciliado para intereses; el sistema ya no presupone que corresponde al principal completo. Los pagos de vacaciones disfrutadas exigen identificar su destino para evitar doble descuento.
3. Una salida `23:59` seguida por entrada `00:00` del día siguiente deja la continuidad pendiente. Un primer par `00:00–00:00` vacío no inventa una pausa. El exceso semanal bruto se etiqueta como tal; no se suma a las extras propuestas.
4. La lectura de nómina oculta importes a perfiles sin área de compensación; las reglas de Firestore reservan información médica y documentos privados a GH. Las correcciones de horas guardan antes/después de toda la semana afectada y usan horarios y políticas aprobadas. Las anomalías resueltas no admiten una segunda decisión.
5. La importación normaliza documento y empresa, comprueba revisión de ficha y expediente, y rechaza fechas repetidas de una persona en el mismo lote. El salario de un contrato posterior prevalece sobre una compensación anterior. Se exige auxilio en la revisión manual. El pronóstico deja pendiente un movimiento sin día exacto y muestra la advertencia por extras diferidas al fin de contrato. La marcación en vivo detecta festivos nacionales sin configuración manual.
6. El tablero no cuenta liquidaciones cerradas como pendientes. Los subtotales incompletos de reportes se marcan como parciales. Las excepciones de horario admiten dos bloques editables.

## Límites que siguen abiertos

- Los almuerzos sin marcas y otros soportes privados deben completarse por el usuario. Una hora pendiente impide valorar la semana como confirmada.
- El motor antiguo de `calculation.mjs` y `domain.ts` aún puede dar cifras distintas del flujo derivado. Para Jonathan se debe usar **Personas → ficha → Pagos y liquidaciones → Calcular desde expediente / Liquidación integral**, con revisión de conceptos, fuentes y faltantes. La ruta antigua es histórica y no sustituye esa revisión.
- La carga de horas importadas recalcula el expediente sin incorporar todavía el horario versionado; la lectura y la corrección autenticada sí lo usan. Las jornadas flexibles requieren acuerdo y vigencia comprobados. No se presume que una plantilla de nueve horas autoriza automáticamente nueve horas ordinarias.
- Falta cruzar incapacidad confirmada con horas importadas, detectar dominical habitual, desagregar las bases de provisiones y aportes, y añadir horas derivadas de otras empresas al consolidado. El pronóstico continúa siendo estimativo y no representa PILA ni nómina electrónica.
- No hay cierre jurídico de todos los regímenes, saldos antiguos y comprobantes sin distribución. Los tres accesos de liquidación todavía requieren selección consciente según la fuente: expediente, integral documentada o comparación histórica.
- Esta rama es una entrega local en revisión. No hay despliegue cloud ni certificación de nómina oficial.

## Verificación

Las regresiones del cálculo y la interfaz se reproducen en `tests/payroll-projection.test.mjs`, `tests/pilot-recalculation.test.mjs`, `apps/web/src/HoursEditor.test.tsx`, `apps/web/src/PayrollWorkspace.test.tsx`, `apps/web/src/PayrollReports.test.tsx` y `apps/web/src/ScheduleCalendar.test.tsx`. La privacidad y concurrencia usan tenant sintético en Firestore Emulator aislado (`tests/payroll-privacy.test.mjs`, `tests/security.test.mjs`). El expediente privado no entra en estas pruebas.
