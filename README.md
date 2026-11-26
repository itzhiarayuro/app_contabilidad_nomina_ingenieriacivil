# Operación verificable — corte 02 local

Demo PWA por rol y contrato de reglas de identidad multiempresa en Firebase Emulator. **No es un sistema laboral operativo:** la interfaz solo permite entrar con cuentas ficticias preexistentes del Auth Emulator y consultar membresía/invitación por ID; no crea cuentas, envía invitaciones, registra jornadas, calcula valores ni captura ubicación.

## Requisitos

- Node.js 22, npm 10 y Java 21 para Firestore Emulator.
- Sin Docker ni servicios externos en tiempo de ejecución o pruebas. La primera instalación de dependencias npm puede necesitar acceso al registro npm; `npm ci --offline` funciona si la caché local ya contiene los paquetes.

## Comandos desde la raíz

```bash
npm ci
npm run dev
```

Abrir la URL local que imprime Vite (normalmente `http://localhost:5173`). Para comprobar el artefacto de producción:

```bash
npm run test:factory
npm run preview
```

`test:factory` ejecuta, en orden, `lint`, `typecheck`, `test:unit`, `test:security`, `build` y `test:smoke`. La primera ejecución de Firestore Emulator puede descargar su binario Java del distribuidor Firebase; requiere red **solo para instalar herramientas**, no conecta a servicios Firebase productivos durante las pruebas. Después puede usarse la caché local. `test:security` levanta Auth/Firestore en `127.0.0.1:9099/8080` con proyecto ficticio y los cierra al terminar; los puertos deben estar libres. Para inspección manual: `npm run emulators`. No cargar datos reales allí.

El smoke inicia un servidor temporal en `127.0.0.1:4179`, comprueba HTML, bundle, manifiesto, iconos y navegación offline simulada. No prueba instalación física en iOS/Android. En localhost, abrir `preview` para instalar manualmente en un navegador compatible (service worker solo en build de producción).

## Estructura

- `apps/web`: interfaz React + TypeScript + Vite; `public` contiene el manifiesto, iconos originales y service worker.
- `scripts/smoke.mjs`: contrato HTTP/PWA local.
- `firestore.rules`, `firebase.json`, `tests/security.test.mjs`: política y pruebas locales.
- `02-DOCS/wiki`: fuentes funcionales y [límites del corte 02](02-DOCS/wiki/IMPLEMENTACION-CORTE-02.md).

La configuración de marca solo vive en React: al recargar se restablece. El selector de rol/identidad **no concede permisos**; el formulario de acceso conecta exclusivamente a `127.0.0.1` y requiere emuladores encendidos y cuentas ficticias provisionadas fuera de la UI. Solo funciona en el navegador de la misma máquina que ejecuta los emuladores; no es un flujo móvil remoto. La sesión Auth Emulator puede persistir en el navegador hasta cerrarla. No abre conexiones a Firebase cloud. Las reglas son de lectura por empresa y categoría; todas las escrituras de clientes están denegadas hasta contar con backend auditado para altas, invitaciones y hechos. No agregar datos de clientes, documentos privados ni credenciales al repositorio.
