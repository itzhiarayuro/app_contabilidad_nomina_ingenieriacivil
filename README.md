# Operación verificable — MVP local de emuladores

PWA y comandos HTTP locales sobre Firebase Emulator. **No usar con datos reales ni como sistema laboral productivo.** Las capacidades comprobadas y pendientes exactos están en [la matriz viva](02-DOCS/wiki/IMPLEMENTACION-CORTES-03-09.md).

## Requisitos

- Node.js 22, npm 10 y Java 21 para Firestore Emulator.
- Sin Docker ni servicios externos en tiempo de ejecución o pruebas. La primera instalación de dependencias npm puede necesitar acceso al registro npm; `npm ci --offline` funciona si la caché local ya contiene los paquetes.

## Comandos desde la raíz

```bash
npm ci
npm run dev:local
```

Ese único comando inicia o reutiliza Auth Emulator, Firestore Emulator, el servidor de comandos y Vite; después renueva las identidades ficticias e imprime los accesos vigentes. Abrir `http://localhost:5173`, entrar en «Acceso e invitación», usar empresa `alpha` o `beta` según el correo y dejar la invitación vacía. **Solo la clave impresa por la última ejecución es válida.** La navegación operativa usa la membresía real del emulador; el selector DEMO no cambia permisos. No exponer puertos fuera de loopback.

Los comandos `npm run emulators`, `npm run seed:local`, `npm run server:local` y `npm run dev` se conservan únicamente para diagnóstico manual avanzado. No son necesarios para el uso local normal.

Abrir la URL local que imprime Vite (normalmente `http://localhost:5173`). Para comprobar el artefacto de producción:

```bash
npm run test:factory
npm run preview
```

`test:factory` ejecuta, en orden, `lint`, `typecheck`, unitarias UI/dominio, reglas/comandos, **integración/e2e HTTP** (sin Playwright), `build`, smoke PWA, auditoría de producción y `git diff --check`. Ejecutar con puertos 8080/9099 libres, **sin emuladores manuales simultáneos**: `test:security` los levanta y cierra automáticamente. La primera ejecución puede descargar el binario Java; la caché permite repetir sin cloud. No cargar datos reales allí.

El smoke inicia un servidor temporal en `127.0.0.1:4179`, comprueba HTML, bundle, manifiesto, iconos y navegación offline simulada. No prueba instalación física en iOS/Android. En localhost, abrir `preview` para instalar manualmente en un navegador compatible (service worker solo en build de producción).

## Estructura

- `apps/web`: interfaz React + TypeScript + Vite; `public` contiene el manifiesto, iconos originales y service worker.
- `scripts/smoke.mjs`: contrato HTTP/PWA local.
- `firestore.rules`, `firebase.json`, `tests/security.test.mjs`: política y pruebas locales.
- `02-DOCS/wiki`: fuentes funcionales y [límites del corte 02](02-DOCS/wiki/IMPLEMENTACION-CORTE-02.md).

La marca DEMO solo vive en React: al recargar se restablece. La marca del módulo autenticado se guarda como versión local, pero todavía no cambia la apariencia de la demo. El selector de rol/identidad **no concede permisos**; el formulario de acceso conecta exclusivamente a `127.0.0.1`. Solo funciona en el navegador de la misma máquina; no es un flujo móvil remoto. La sesión Auth Emulator puede persistir hasta cerrarla. No abre conexiones a Firebase cloud. Las reglas deniegan escrituras directas; los comandos validan membresía y rol. La cola local no cifra: conserva solo IDs/tipo/horas, sin coordenadas, y vence tras 24 h al reabrir. No agregar datos de clientes, documentos privados ni credenciales al repositorio.

**Exclusiones reales:** cloud, GPS en segundo plano, dispositivos físicos, PDF/Excel, nómina, PILA y bancos. Los resultados económicos son proyecciones locales con límites jurídicos y matemáticos detallados en la matriz; no son liquidaciones oficiales.
