# Capturas de pantalla

Imágenes usadas en el [README](../../README.md). **Solo datos sintéticos**: empresa `shots-demo`, personas `Ana Demo` y `Luis Ejemplo`, proyecto `Puente Demo`. Ninguna imagen contiene datos de clientes, documentos privados ni credenciales.

| Archivo | Pantalla |
|---|---|
| `01-login.png` | Acceso por empresa, correo y contraseña |
| `02-inicio.png` | Inicio: indicadores y pronóstico de nómina |
| `03-personas.png` | Personas: alta, importación y tabla filtrable |
| `04-ficha.png` | Expediente de persona (Resumen) |
| `05-horas.png` | Horas de la persona: vistas, agrupación y exportación |
| `06-reglas.png` | Configuración → Reglas vigentes |
| `07-reportes.png` | Reportes: pronóstico a 12 meses |
| `08-pagos.png` | Pagos y liquidaciones |

## Cómo reproduciarlas

1. Levanta el entorno: `npm run start:all` y abre `http://localhost:5173`.
2. Crea un espacio de demostración con datos sintéticos (2 personas, 1 caso, jornadas de ejemplo). No uses expedientes reales.
3. Ingresa y navega a cada pantalla con el menú lateral.
4. Captura a **1440 × 900** con un solo disparo por sesión de navegador, para evitar frames compuestos rezagados.
5. Comprueba cada imagen antes de publicarla: el ítem activo del menú lateral debe coincidir con la pantalla declarada.

## Reglas

- Nunca captures PII real: nombres, cédulas, salarios o correos de clientes o colaboradores.
- No publiques `private-data/`, exportaciones de emulador ni archivos de `docs/documentacion_anexa*`.
- Si cambias la interfaz, vuelve a generar las imágenes afectadas en lugar de recortarlas.
