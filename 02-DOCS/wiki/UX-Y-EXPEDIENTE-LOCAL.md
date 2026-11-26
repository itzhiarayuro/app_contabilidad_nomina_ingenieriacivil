# Experiencia operativa y expediente privado local

Fecha: 26 de noviembre de 2026. Rama: `feature/ux-piloto-local`.

## Decisiones del dueño del producto

Sin recorrido guiado obligatorio. La capacitación acompaña una interfaz que se entiende por sí misma. Los perfiles iniciales visibles son Empleado, Gestión Humana y Gerencia. Supervisor se conserva únicamente por compatibilidad de contratos de prueba anteriores; no aparece como espacio principal ni se simulan permisos mediante un selector.

Las cuatro marcaciones permanecen visibles. La acción esperada se destaca, pero no obliga a tomar almuerzo. Salida directa y salida desde almuerzo cierran la jornada con confirmación y alerta contextual. Una acción fuera de secuencia conserva el hecho, abre caso y no avanza falsamente el estado normal. El GPS se pausa en almuerzo y salida.

## Aplicación del estudio competitivo

La recomendación previa de `DISENO-UX-RECOMENDADO.md` se concreta en patrones, sin afirmar paridad funcional con los proveedores: acciones breves y estado visible (Jibble/Sesame), espacio personal contextual (Connecteam), navegación administrativa por dominios (Buk/Factorial), comparación tabular por período (Clockify) y bandejas operativas (Falcon/Kronoss). La evidencia previa y sus niveles de certeza siguen en el documento de diseño.

Se elimina la demo antigua que aparecía debajo del módulo autenticado. El acceso abre una sola aplicación. Navegación lateral agrupada en escritorio y menú desplegable en móvil; formularios con controles uniformes, referencias seleccionables y nombres visibles. Se sustituyen IDs manuales de personas, contratos, cálculos, obligaciones y correcciones por selectores. Identificadores y hashes se reservan al detalle de fuente. La comparación se pagina de doce en doce; el teléfono muestra tarjetas en vez de una tabla ancha.

Empleado dispone de jornada, marcaciones, pago, solicitudes, ausencias y expediente propio. GH gestiona entidades, soportes y revisión. Gerencia consulta el expediente y gestiona decisiones, reportes, marca y perfiles. Los formularios de entidades sin autorización son vistas de consulta. La marca versionada se aplica al encabezado y a los colores del espacio autenticado.

## Importación de fuentes

`scripts/read-pilot.py` lee XLSX/DOCX mediante ZIP/XML estándar. Resuelve relaciones del workbook, cadenas compartidas y texto inline; rechaza fechas base 1904. Conserva valores guardados y fórmulas: no pretende ejecutar Excel. Las fórmulas compartidas sin texto completo se identifican como tales. El SHA-256 identifica el archivo original.

`shared/pilot.mjs` produce registros con hoja, fila, celdas y referencia de fuente. La comparación usa minutos enteros: exceso diario de referencia = máximo entre cero y K − L; diferencia = referencia − P. Es una comparación aritmética con la jornada de referencia del archivo, no una liquidación oficial ni una sustitución del análisis semanal y sus autorizaciones. Los días vacíos no se convierten en ausencias. Bloques incompletos, pausas sin documentar y valores de fórmula faltantes quedan identificados.

Los argumentos técnicos se extraen con párrafo y fuente. Las menciones de salud quedan fuera de los extractos generales; el documento completo solo lo consulta GH. La fuente aportada reúne argumentos y análisis. No se inventa una carta independiente del empleado ni se transforma una afirmación documental en decisión confirmada.

`scripts/seed-pilot.mjs` carga el caso y la ficha personal en Firestore Emulator. La cuenta local del empleado queda enlazada por UID. No se inventan contrato, salario, pagos ni soportes clínicos. GH puede documentar una base salarial, vigencia y procedencia desde el expediente. Sin conceptos, deducciones y comprobantes conciliados, el neto sigue por determinar. La reimportación conserva los datos financieros manuales.

## Privacidad y persistencia local

Los originales, el contenido extraído, las exportaciones de BD y capturas privadas no se versionan. Vite deniega `private-data/`, los documentos anexos y archivos de credenciales. El bundle contiene código y fixtures sintéticos, nunca el expediente. El respaldo previo a la validación conserva la BD en una ruta ignorada por Git.

El arranque único importa el expediente cuando existen sus fuentes. Los emuladores que inicia guardan una exportación privada al terminar ordenadamente y la recuperan en el siguiente arranque. `LOCAL_EMULATOR_IMPORT` permite restaurar explícitamente otra exportación local. Las pruebas de seguridad se ejecutan en emuladores limpios; el expediente privado se restaura después.

## Perfiles y novedades

Gerencia crea perfiles con rol base, acciones y áreas consultables. La asignación usa cuentas de la misma empresa y no permite modificar el propio perfil administrador. El servidor comprueba la membresía y los comandos del perfil; Firestore comprueba también las áreas, incluso ante acceso directo que omita la UI. Un perfil asignado guarda sus alcances; actualizar la definición requiere reasignarlo para aplicar nuevos alcances.

Empleado informa incapacidad, permiso o vacaciones propias; GH puede registrarlas para otra cuenta. La declaración queda pendiente. La revisión motivada por otro actor crea un registro enlazado. Una novedad no decide automáticamente su efecto económico. Los pagos documentados quedan asociados al propietario de la obligación y son consultables por ese empleado.

## Verificación

TDD sobre salida directa, cuatro acciones, consulta del pago, comparación por fecha/fórmula, lectura OOXML sintética, límites de perfiles y declaración/revisión de novedades. Las pruebas de reglas incluyen expediente ajeno, documentos restringidos y un lector limitado que intenta saltar directamente al expediente. Se conserva E2E HTTP y smoke PWA. La evidencia final de navegador y los resultados se registran al cerrar la tarea.

Resultados: 18 pruebas UI/dominio; 6 pruebas Node (cálculo, arranque y fuentes); semilla repetible y 21 pruebas de seguridad/comandos/E2E aprobadas. Lint, tipos, build, smoke y auditoría de producción sin vulnerabilidades. Se ajustó el smoke para crear su propio servidor en un puerto libre: había un preview antiguo de otro worktree en el puerto fijo y no era evidencia del artefacto actual.

Chrome real: ingreso de las tres cuentas, expediente y argumentos disponibles, 36 módulos abiertos (6 empleado, 16 GH, 14 Gerencia), sin respuestas HTTP de error ni excepciones. Revisión a 1440 px y 390 px, sin desbordamiento horizontal de la página ni de controles. El último recorrido usa clics de ratón del navegador para abrir y cerrar el menú móvil. Las capturas contienen datos privados y se conservan solo en `/tmp/ux-*.png`.

Se comprobó respuesta 403 al intentar servir una exportación privada desde Vite y ausencia del nombre/fuentes del expediente en los assets compilados. La semilla espera la señal de disponibilidad completa del CLI, no solo puertos abiertos, antes de modificar identidades después de una restauración. Continúa el aviso de tamaño del módulo Firebase (aproximadamente 512 kB minificado); no impidió build ni navegación. La revisión visual no equivale a una prueba física en iOS/Android.

Se comprobó además el cierre con exportación automática, arranque desde esa exportación e ingreso GH posterior con expediente y argumentos conservados. Un ensayo adicional rojo/verde restringe los reintentos al mismo actor y comando: reutilizar el ID de una auditoría ajena no revela su resultado.
