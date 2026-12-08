# Cómo ejecutar la app

Requisitos: Node.js 22 o superior (preferible 24+), npm, Java 21, Python 3 y LibreOffice para importar el huellero histórico `.xls`. No requiere Docker ni nube.

Desde la carpeta del proyecto:

```bash
npm ci
npm run start:all
```

Abrir **http://localhost:5173**. Empresa: `alpha` para los expedientes privados disponibles. Esperar el mensaje `LISTO` antes de ingresar. La primera instalación requiere internet; la ejecución usa servicios locales.

| Rol | Correo de prueba en alpha |
|---|---|
| Empleado | empleado-alpha@example.invalid |
| Administrador de Gestión Humana | gh-alpha@example.invalid |
| Gerencia | gerencia-alpha@example.invalid |
| Superadministrador | superadministrador-alpha@example.invalid |
| Abogado | abogado-alpha@example.invalid |

La contraseña de cada cuenta es la **clave efímera impresa por el último arranque**. No es una cuenta del cliente. `beta` tiene las mismas cuentas con sufijo `-beta`; sus datos están aislados. Los perfiles y permisos ya asignados se conservan al arrancar.

Los accesos vigentes también quedan en `private-data/local-demo-access.json`, archivo privado excluido de Git y bloqueado por el servidor de la interfaz. Se renueva al arrancar; no compartirlo con el cliente como credencial de producción.

Antes se usaban cuatro comandos: emuladores (Auth y base de datos), semilla (cuentas y carga inicial, termina sola), servidor de comandos (valida permisos y guarda cambios), Vite (interfaz web). `start:all` coordina los cuatro. `npm run dev` solo levanta la interfaz y no basta para operar.

Para cerrar, pulsar **Ctrl+C una vez** y esperar a que termine la exportación. La base se guarda en `private-data/emulator-runtime/` y se restaura en el siguiente arranque. Si el equipo está ocupado puede tardar. No cerrar la ventana antes del mensaje final de Firebase. El comando también acepta `npm run dev:local` por compatibilidad.

Si ya había servicios manuales activos, el comando los reutiliza y avisa; esos procesos se deben cerrar en sus terminales originales. Antes de hacer la demo, resulta más sencillo cerrar ordenadamente esos procesos y arrancar con el comando único.

La semilla agrega expedientes faltantes desde las carpetas privadas; no reemplaza expedientes existentes ni sus revisiones. No se borran datos si una carpeta fuente no está disponible. El cierre forzado o una pérdida de energía puede perder cambios posteriores al último respaldo.

## Demo de dos minutos

1. **0:00–0:25 — Empleado.** «Aquí registro llegada, almuerzo, regreso y salida. Puedo terminar directamente la jornada; el sistema conserva la excepción para revisión». Mostrar las cuatro acciones, sin crear registros ficticios en el expediente real.
2. **0:25–1:00 — Gestión Humana.** Abrir Expediente y escoger el caso histórico o la conciliación. «Cada fecha conserva sus horas y la referencia de origen. Las diferencias se revisan; una marca compensatoria pendiente no descuenta automáticamente horas». Abrir un detalle y cambiar el filtro de mes.
3. **1:00–1:30 — Reglas y configuración.** «Aquí se ven los parámetros que usa el motor, su estado y su origen. Una edición genera una propuesta; el valor actual se conserva». Mostrar las pestañas y el historial. Las tarifas sin fuente siguen pendientes.
4. **1:30–1:50 — Abogado.** Mostrar Propuestas. «El abogado aprueba o rechaza con motivo. La aprobación genera una versión y comienza en la fecha definida». Utilizar una propuesta de demostración con fuente explícita; evitar modificar reglas reales durante la presentación.
5. **1:50–2:00 — Superadministrador.** Mostrar Perfiles y Auditoría de datos. «Los permisos controlan qué puede ver y hacer cada persona; el inventario permite comprobar qué está cargado». Cerrar indicando que los resultados económicos siguen sujetos a revisión de bases y reglas.

Limitación concreta de esta entrega: se conserva el defecto previo que puede clasificar toda una semana sin exceso como extra. Está señalado en Cálculo y documentado en la wiki. No usar ese resultado para confirmar pagos. Los salarios, tarifas o soportes sin fuente permanecen pendientes.
