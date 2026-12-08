# Gh_easy — operación local

**GH/Gerencia: Horas y liquidaciones como centro.** En Personas están Agregar empleado e Importar; cada ficha reúne horas, contratos, documentos, pagos e historial. La ficha permite calcular una liquidación desde contratos, novedades y devengos confirmados, y distribuir comprobantes por concepto. Reportes incluye gráficos y pronóstico mensual/quincenal. [Recorridos implementados y pendientes](02-DOCS/wiki/HORAS-Y-LIQUIDACIONES-CENTRO.md). Los expedientes sin cobertura y los regímenes especiales siguen pendientes; esta entrega local no equivale a una liquidación automática exhaustiva.

**Entrega local:** [Cómo ejecutar la app y demo de dos minutos](COMO-EJECUTAR.md). Comando único: `npm run start:all`. [Auditoría y cambios del 4 de diciembre](02-DOCS/wiki/ENTREGA-LOCAL-2026-12-04.md).

App web y comandos HTTP locales sobre Firebase Emulator. El expediente privado autorizado se importa a la base local; los archivos de origen y exportaciones permanecen fuera de Git. La experiencia vigente se describe en [UX y expediente local](02-DOCS/wiki/UX-Y-EXPEDIENTE-LOCAL.md).

## Requisitos

- Node.js 22 o superior, npm 10, Python 3 (lectura OOXML) y Java 21 para Firestore Emulator.
- Sin Docker ni servicios externos en tiempo de ejecución o pruebas. La primera instalación de dependencias npm puede necesitar acceso al registro npm; `npm ci --offline` funciona si la caché local ya contiene los paquetes.

## Comandos desde la raíz

```bash
npm ci
npm run dev:local
```

Ese único comando inicia o reutiliza los servicios e imprime los accesos vigentes. Abrir `http://localhost:5173`, usar empresa `alpha` o `beta` según el correo y pulsar «Ingresar». Los espacios principales son Empleado, Gestión Humana y Gerencia. **Solo la clave impresa por la última ejecución es válida.** El perfil de la cuenta gobierna la navegación y los permisos.

Si `docs/documentacion_anexa/` contiene el Excel privado, el arranque precarga el expediente en `alpha`, enlazado a la cuenta local `empleado-alpha`. Se conserva el origen de cada fila, sus fórmulas y los argumentos del análisis aportado. Los importes sin fuente permanecen pendientes. Para repetir únicamente esa importación: `npm run seed:pilot`. La reimportación no reemplaza la base salarial documentada desde la app.

La misma carga agrega un **recálculo independiente de las marcaciones** del Excel, identificado como otro expediente en el selector. Este usa solo las horas originales de entrada, almuerzo y salida, con escenarios de Oficina 1 y Campo, detalle por fecha y CSV. Las pausas no marcadas en jornadas largas quedan pendientes; no se importan como horas netas confirmadas. [Reglas y resultados de la lectura](02-DOCS/wiki/RECALCULO-MARCACIONES-JONATHAN-2026.md).

Si `docs/documentacion_anexa_2/` contiene el huellero `.xls` y el control `.xlsx`, el mismo arranque agrega una conciliación multifuente independiente y conserva el expediente anterior. Gestión Humana y Gerencia pueden escoger la persona en **Expediente**, revisar marcas crudas, cobertura de planillas y compensatorios pendientes. Para repetir solo esta carga: `npm run seed:reconciliation`. Se requiere LibreOffice local para convertir temporalmente el formato histórico `.xls`; ningún original se modifica.

La base de emuladores se exporta al cerrar ordenadamente con Ctrl+C a `private-data/emulator-runtime/` y se recupera al arrancar. Esperar el mensaje de exportación terminada antes de cerrar la terminal. Esta carpeta está ignorada por Git y bloqueada por Vite. Un cierre forzado del equipo puede perder cambios posteriores al último respaldo.

Los comandos `npm run emulators`, `npm run seed:local`, `npm run server:local` y `npm run dev` se conservan únicamente para diagnóstico manual avanzado. No son necesarios para el uso local normal.

Abrir la URL local que imprime Vite (normalmente `http://localhost:5173`). Para comprobar el artefacto de producción:

```bash
npm run test:factory
npm run preview
```

`test:factory` ejecuta, en orden, `lint`, `typecheck`, unitarias UI/dominio, reglas/comandos, **integración/e2e HTTP** (sin Playwright), `build`, smoke PWA, auditoría de producción y `git diff --check`. Ejecutar con puertos 8080/9099 libres, **sin emuladores manuales simultáneos**: `test:security` los levanta y cierra automáticamente. La primera ejecución puede descargar el binario Java; la caché permite repetir sin cloud. No cargar datos reales allí.

El smoke inicia su propio servidor temporal en un puerto libre de `127.0.0.1`, comprueba HTML, bundle, manifiesto, iconos y navegación offline simulada. No prueba instalación física en iOS/Android. En localhost, abrir `preview` para instalar manualmente en un navegador compatible (service worker solo en build de producción).

## Estructura

- `apps/web`: interfaz React + TypeScript + Vite; `public` contiene el manifiesto, iconos originales y service worker.
- `scripts/smoke.mjs`: contrato HTTP/PWA local.
- `firestore.rules`, `firebase.json`, `tests/security.test.mjs`: política y pruebas locales.
- `02-DOCS/wiki`: fuentes funcionales y [límites del corte 02](02-DOCS/wiki/IMPLEMENTACION-CORTE-02.md).

La marca guardada por Gerencia se aplica al espacio autenticado y se recupera al ingresar. Auth usa sesión en memoria. Solo funciona en el navegador de esta máquina. Las reglas deniegan escrituras directas y restringen lecturas por empresa, propietario y alcance del perfil. Los comandos vuelven a validar esos permisos en servidor. La cola local mínima guarda IDs/tipo/horas sin coordenadas y vence a las 24 h. No agregar expedientes, documentos privados ni credenciales al repositorio.

**Exclusiones reales:** cloud, GPS en segundo plano, dispositivos físicos, nómina integral/PILA y bancos. Se admite importar XLSX/CSV y adjuntar PDF/DOCX; la exportación nueva es CSV, no XLSX/PDF. Los resultados económicos son proyecciones/comparaciones locales con límites detallados en la wiki; no son liquidaciones oficiales ni pagos supuestos.
