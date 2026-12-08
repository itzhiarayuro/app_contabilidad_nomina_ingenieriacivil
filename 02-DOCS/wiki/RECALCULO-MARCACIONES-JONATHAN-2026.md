# Recálculo del control de marcaciones 2026

> La entrega [Horas y liquidaciones como centro](HORAS-Y-LIQUIDACIONES-CENTRO.md) actualiza el cálculo visible para GH/Gerencia: 23:59 cierra a 24:00 conservando el original, hay edición múltiple auditada y las semanas/valores se recalculan. Las referencias posteriores a continuidad pendiente describen el corte anterior, no la regla vigente de esa pantalla.

**Fecha:** 4 de diciembre de 2026. **Estado:** revisión independiente del Excel privado, disponible como expediente local adicional. El control de horas contiene marcaciones de la empresa; sus columnas de totales, referencias y extras y el análisis redactado por Jonathan no intervienen en este recálculo.

## Fuente y fórmula

`scripts/read-pilot.py` extrae el Excel privado sin cambiarlo. `shared/pilot-recalculation.mjs` toma por fila la fecha A y las marcas E (entrada), F (salida a almuerzo), H (regreso) e I (salida). Por cada par completo y cronológico calcula minutos enteros: `neto = (F − E) + (I − H)`. Si solo hay un par y dura hasta seis horas, usa ese intervalo. Los valores `00:00–00:00` del primer par se tratan como casillas vacías cuando existe un segundo par real. Las columnas G, J, K y L–S no se usan. No se ejecutan fórmulas de Excel.

Si un intervalo supera seis horas sin pausa comprobable, se conserva el intervalo marcado y el neto queda pendiente bajo **Revisar almuerzo**. Una pausa real inferior a 60 minutos se conserva tal como está marcada. Las salidas 23:59 se computan hasta esa marca y quedan señaladas como posible cierre a medianoche o continuidad no cuantificable. Nunca se añade automáticamente tiempo del día siguiente.

El nuevo caso tiene ID propio derivado del hash del Excel; la importación es aditiva e idempotente. El expediente previo, sus argumentos y el salario que GH haya documentado permanecen sin sustitución. El nuevo expediente enlaza la revisión anterior y el mismo propietario; no se crea una persona duplicada.

## Lectura diaria

La vista ofrece dos escenarios: **Oficina 1**, con las ventanas 08:00–12:00 y 13:00–18:00 de lunes a viernes, y 08:00–12:00 y 13:00–16:00 el sábado; **Campo**, sin hora diaria fija. El selector cambia la lectura, pero no asigna retroactivamente la sede real de Jonathan. El banco de horas de campo entre meses sigue reservado para V2. La pantalla muestra intervalos, pausa, neto, tramo fuera del horario de oficina, trabajo nocturno, domingo/festivo, regla semanal y pendientes por día. El CSV exporta estas mismas columnas.

El límite general se elige según la fecha: 44 h semanales para las marcas de febrero a junio de 2026; 42 h desde el 15 de julio de 2026. Las semanas se agrupan de lunes a domingo sin reiniciar al cambiar el mes. El exceso diario sobre 8 h y el semanal se muestran como indicadores separados y **no se suman**. Si falta el neto de una fecha, el exceso semanal de esa semana queda pendiente. No se presenta una suma de extras pagables sin horario y lugar efectivo, contrato, salario, descansos pactados y demás hechos necesarios.

El calendario civil/religioso sigue la [Ley 51 de 1983](https://www1.funcionpublica.gov.co/eva/gestornormativo/norma.php?i=4954), con traslado de las fiestas indicadas al lunes; la reducción semanal procede de la [Ley 2101 de 2021](https://cancilleria.gov.co/sites/default/files/Normograma/docs/ley_2101_2021.htm); las franjas y recargos con cambio de vigencia se mantienen identificados conforme a la [Ley 2466 de 2025](https://normograma.sena.edu.co/compilacion/docs/ley_2466_2025.htm). Esos indicadores no sustituyen la revisión de una jornada flexible acordada ni permiten pagar dos veces los mismos minutos.

## Resultado de la lectura del archivo actual

- 98 fechas con marcaciones, entre el 16 de febrero y el 16 de junio de 2026. Las filas sin marcas, incluidos julio y agosto, no se convierten en ausencias.
- 9 fechas con **Revisar almuerzo**: 3 y 22 de marzo; 3, 5, 8, 11, 12, 21 y 23 de mayo. El intervalo bruto queda visible; el neto no se presume.
- 29 de abril y 2 de mayo terminan en 23:59 y requieren revisar si hubo continuación. Las filas siguientes del control no empiezan a las 00:00.
- Las marcas del 7 y 8 de mayo se conservan como trabajo registrado. Una incapacidad, si consta en el módulo médico, se trata por separado; el análisis de Jonathan no es la fuente clínica ni una causa para borrar esas marcas.

## Verificación

### Lectura actual de la controversia en la tabla

El recálculo enlazado de Jonathan muestra por fecha `Cálculo según Jhonatan` (minutos de extras consignados en el Excel histórico) y `Cálculo app` (minutos de extras clasificados desde las marcaciones y la regla aplicada). La columna final describe las marcaciones, el neto, el límite diario y el desglose diurno/nocturno que explica la diferencia. Si falta una pausa, una cifra de la fuente o existe otra fecha pendiente en la semana, la conclusión queda pendiente de evidencia. Los indicadores auxiliares `Exceso diario de referencia` y `Diferencia de la fuente` se conservan en el expediente histórico, pero salen de su tabla diaria para evitar confundirlos con la comparación entre Jhonatan y la app. Una diferencia matemática por sí sola no acredita autorización, sede efectiva ni deuda.

Al agregar estas columnas de contraste se usa una clave de preferencias de tabla versionada para que una lista de columnas ocultas guardada previamente no las suprima en la vista de Jonathan.

Las pruebas públicas de `buildRecalculatedCase` cubren independencia de K/L/P, pausa corta, pausa no comprobada, semana de abril a mayo, festivo y 23:59. La prueba de `PilotCase` comprueba escenarios y detalle diario. El importador se ejecuta contra el emulador local; no publica datos en Git ni cloud.

**Comprobación local:** `npm run test:unit` terminó con 23 pruebas de UI/dominio y 16 pruebas Node aprobadas; después se agregó y pasó una quinta prueba específica de calendario/vigencias, que queda incorporada a la siguiente corrida de `test:unit`. `npm run lint`, `npm run typecheck`, `npm run build` y `npm run test:smoke` finalizaron correctamente. La semilla privada se ejecutó dos veces sin duplicar casos. Firestore Emulator conserva tres expedientes en `alpha`: revisión anterior del Excel, conciliación multifuente y recálculo nuevo con 98 días/9 almuerzos pendientes. Un recorrido en Chrome independiente abrió el 8 de mayo en GH, verificó la fuente y comprobó ausencia de desbordamiento a 1440 y 390 px. Las capturas permanecen en `private-data/ui-evidence/`, ignoradas por Git.
