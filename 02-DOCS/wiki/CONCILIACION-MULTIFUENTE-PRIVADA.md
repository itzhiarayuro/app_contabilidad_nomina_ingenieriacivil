# Conciliación multifuente para evaluación de la herramienta

**Fecha de revisión:** 26 de noviembre de 2026  
**Estado:** implementado y cargado únicamente en Firebase Emulator local  
**Expedientes:** el caso histórico se conserva; el nuevo caso se agrega de forma independiente. Los nombres permanecen únicamente en la base local privada.

## Fuentes privadas revisadas

La carpeta `docs/documentacion_anexa_2/` contiene seis archivos y está ignorada por Git y bloqueada por Vite:

- un `.xls` del huellero con 545 marcaciones crudas;
- un `.xlsx` de control con hojas de octubre de 2025 a septiembre de 2026;
- tres planillas escaneadas de marzo, abril y junio de 2026;
- un PDF escaneado de 12 páginas. Sus páginas corresponden a octubre, noviembre y diciembre de 2025; enero y febrero de 2026; marzo en dos páginas; abril, junio, julio, agosto y septiembre. No contiene página de mayo.

Los 15 escaneos se revisaron visualmente. Son imágenes sin capa de texto: se conserva archivo, hash, página y cobertura mensual. No se declara una transcripción automática exacta de la caligrafía. Cuando una fila no está validada contra el Excel o el huellero, la UI la etiqueta como pendiente; una celda o planilla vacía no se convierte en cero ni en ausencia.

## Método implementado

1. El `.xls` se convierte en una copia temporal OOXML mediante LibreOffice; el original no se modifica.
2. El huellero y el control se leen celda por celda con referencia de hoja/fila y SHA-256 del archivo original.
3. La fecha es la llave de conciliación. Las marcas crudas del reloj se conservan completas aun cuando su campo Entrada/Salida sea inconsistente.
4. Se alerta cuando solo existe control, solo existe huellero, una secuencia está incompleta o la primera/última marca difiere más de 15 minutos.
5. El tipo `C` del control genera un movimiento compensatorio pendiente de cuantificar. No descuenta automáticamente horas ni obligaciones.
6. La reimportación usa un ID estable por hash del control y preserva la base salarial documentada previamente en la app.

## Resultado actual del expediente

| Evidencia | Resultado |
|---|---:|
| Fechas en la unión control/huellero | 291 |
| Marcaciones crudas del huellero | 545 |
| Fechas con alguna alerta | 159 |
| Control sin marcación de huellero para la fecha | 119 |
| Entrada con diferencia mayor a 15 min | 6 |
| Salida con diferencia mayor a 15 min | 12 |
| Días marcados `C` en el control | 23 |
| Huellero sin fila equivalente en el control | 0 |

Los 119 casos no significan automáticamente tiempo faltante: las planillas muestran trabajo de campo, viajes y oficina fuera de una marcación física. Son días que necesitan corroboración de la planilla y autorización, no una conclusión de incumplimiento.

Los 23 días `C` aparecen entre el 26 de diciembre de 2025 y el 7 de septiembre de 2026. El archivo no define de forma inequívoca en cada caso si `C` representa disfrute, crédito, débito ni cuántos minutos deben afectar un saldo. Por eso la app conserva fecha y fuente, pero muestra movimiento y minutos como pendientes.

## Lo que puede evaluar Gerencia en la UI

- seleccionar cualquiera de los dos expedientes sin mezclar sus registros;
- filtrar por mes y abrir una fecha;
- ver las cuatro horas digitadas en el control y todas las marcas crudas del huellero;
- comprobar hoja, fila, archivo y cobertura de planilla escaneada;
- revisar alertas de cobertura/diferencia y la lista separada de compensatorios;
- exportar la comparación sin convertirla en liquidación oficial.

## Validación realizada

- prueba TDD del dominio: unión de fuentes, fila faltante y compensatorio no cuantificado;
- prueba UI: selección entre dos expedientes y visualización del compensatorio;
- importación real repetible sobre emuladores;
- consulta directa: ambos expedientes permanecen en Firestore local;
- Chrome real: acceso GH, selector de ambos expedientes, conteos 545 y 23, cero excepciones de ejecución y cero desbordamiento horizontal.

## Límite explícito

Esta conciliación identifica qué evidencia existe y dónde difiere. No determina por sí sola horas extra reconocidas, pago, sanción o compensación jurídica. Para cerrar valores se necesita validar las filas manuscritas señaladas, la regla empresarial de compensatorios, autorizaciones y el horario/contrato vigente.
