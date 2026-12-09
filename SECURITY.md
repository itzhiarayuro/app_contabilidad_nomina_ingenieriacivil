# Seguridad

## Cómo reportar una vulnerabilidad

**No abras un issue público.** Usa el reporte privado de GitHub:

1. En el repositorio: **Security → Report a vulnerability** (GitHub Security Advisories).
2. Si esa opción no está habilitada, contacta al propietario del repositorio a través de su perfil de GitHub y espera una respuesta antes de publicar cualquier detalle.

Incluye: descripción del problema, pasos de reproducción, impacto estimado y, si existe, el commit o versión afectada. Recibirás confirmación en un plazo razonable y el estado del reporte a medida que avance.

## Alcance

**Está en alcance**

- Escrituras que el cliente pueda hacer en Firestore saltándose los comandos del servidor.
- Bypass de permisos entre empresas, perfiles o propietarios.
- Inyección en los comandos HTTP o en la importación de archivos.
- Exposición de datos privados en respuestas, logs o artefactos de build.
- Dependencias con vulnerabilidad explotable en el flujo normal del producto.

**Fuera de alcance**

- Datos o credenciales que el usuario copie manualmente fuera del repositorio.
- Problemas del Firebase Emulator o de dependencias de terceros sin impacto en este código.
- Resultados de negocio incorrectos causados por bases o tarifas sin fuente (es un límite documentado, no un fallo de seguridad).
- Fuerza bruta contra cuentas locales del emulador en una máquina ya comprometida.

## Modelo de seguridad local

- **Dos modos, las mismas reglas:** en local el producto corre en `127.0.0.1` sin endpoint público; en nube (Firebase Hosting + Cloud Functions) el frontend y la API quedan expuestos y aplican `firestore.rules` y la validación de permisos del mismo `server/`.
- **Escritura solo por comandos:** `firestore.rules` deniega la escritura directa; cada mutación pasa por `server/`, que vuelve a validar empresa, propietario y perfil.
- **Lecturas acotadas** por empresa y alcance del perfil.
- **Sesión en memoria** dentro del navegador; no se persisten tokens.
- **Datos privados fuera de Git:** `private-data/` y las carpetas de documentación anexa están ignoradas; el servidor de interfaz bloquea su lectura.
- **Cola offline mínima:** guarda identificadores, tipo y horas (sin coordenadas) y vence a las 24 horas.

## Actualizaciones

Al publicar una corrección se documenta en [CHANGELOG.md](CHANGELOG.md). Si una versión soportada recibe un fix de seguridad, se indica explícitamente ahí.
