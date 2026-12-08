# Acceso local y coherencia del SDK Firebase

**Fecha:** 26 de noviembre de 2026  
**Alcance:** entorno ficticio local; sin Firebase cloud ni datos de clientes.

## Incidente observado

La interfaz mostraba «No se pudo verificar el acceso local» incluso con una identidad recién generada. La reproducción desde Chrome real detectó que el fallo ocurría antes de enviar credenciales: `getAuth()` lanzaba `Component auth has not been registered yet`.

La instalación había resuelto dos versiones de `@firebase/app`. Vite registraba la aplicación con una copia del SDK y Auth intentaba encontrarla en el registro interno de otra copia. Por ello cambiar o volver a generar la contraseña no podía corregir el acceso.

## Corrección

- `firebase` queda alineado en la raíz y `apps/web`.
- El override raíz fija una sola versión de `@firebase/app` para todos los workspaces.
- El lockfile se regeneró desde una instalación limpia y `npm ci` conserva una sola familia compatible del SDK.
- Auth Emulator usa persistencia en memoria: al recargar no intenta restaurar una sesión perteneciente a una ejecución anterior del emulador.
- `npm run dev:local` concentra emuladores, semilla, servidor e interfaz en un proceso operativo.
- La semilla sigue siendo repetible: conserva el usuario ficticio, repara su membresía y renueva su clave. En consecuencia, las claves de ejecuciones anteriores dejan de ser válidas deliberadamente.

## Evidencia de aceptación

En Chrome se completó el formulario de acceso usando la identidad Empleado de `alpha` generada en la misma ejecución. La respuesta mostró sesión de Auth Emulator, membresía `Empleado`, el estado «Operación local» y el módulo «Hoy». No apareció el mensaje genérico de fallo.

La verificación no demuestra autenticación cloud ni uso desde otro dispositivo. El acceso actual está limitado al navegador de esta máquina y a datos ficticios.

## Operación recomendada

```bash
npm run dev:local
```

Usar exactamente la última clave que ese comando imprime, seleccionar la empresa indicada por el correo y dejar la invitación vacía. Si los servicios ya están activos, el comando los reutiliza y vuelve a imprimir un juego de claves vigente.
