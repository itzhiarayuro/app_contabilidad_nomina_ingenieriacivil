# Operación verificable — primer corte PWA

Demo local de la experiencia por rol. **No es un sistema laboral operativo:** no autentica, registra jornadas, calcula valores, captura ubicación ni guarda datos. Los casos son ficticios y anónimos.

## Requisitos

- Node.js 22 y npm 10.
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

`test:factory` ejecuta, en orden, `lint`, `typecheck`, `test:unit`, `build` y `test:smoke`. El smoke inicia un servidor local temporal en `127.0.0.1:4179`, comprueba HTML, bundle, manifiesto, iconos y una navegación offline simulada después de instalar el service worker. No prueba instalación real en iOS/Android; eso requiere dispositivos y HTTPS para el despliegue futuro. En localhost, abrir la versión `preview` para probar la instalación manual en un navegador compatible (el service worker se registra solo en producción).

## Estructura

- `apps/web`: interfaz React + TypeScript + Vite; `public` contiene el manifiesto, iconos originales y service worker.
- `scripts/smoke.mjs`: contrato HTTP/PWA local.
- `02-DOCS/wiki`: fuentes funcionales y [arquitectura realmente implementada](02-DOCS/wiki/IMPLEMENTACION-CORTE-01.md).

La configuración de marca solo vive en el estado de React: al recargar se restablece. El selector de rol **no concede permisos**. No agregar datos de clientes, documentos privados ni credenciales a este repositorio.
