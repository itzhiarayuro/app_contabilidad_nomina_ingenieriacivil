# Contribuir a Gh_easy

Gracias por querer mejorar el proyecto. Esta guía mantiene el código revisable y el repositorio limpio de datos privados.

## Antes de empezar

```bash
npm ci
npm run start:all
```

Abre `http://localhost:5173` y verifica que la interfaz carga con las cuentas de prueba descritas en [COMO-EJECUTAR.md](COMO-EJECUTAR.md).

## Flujo de trabajo

1. Actualiza `main` y crea una rama de trabajo:
   ```bash
   git checkout main && git pull
   git checkout -b fix/Descripcion-corta
   ```
2. Haz cambios pequeños y enfocados. Un pull request = una intención.
3. Escribe o ajusta pruebas junto con el código.
4. Verifica antes de abrir el PR:
   ```bash
   npm run lint
   npm run typecheck
   npm run test:unit
   npm run test:security   # requiere puertos 8080 y 9099 libres
   npm run build
   npm run test:smoke
   ```
   O de una vez: `npm run test:factory`.
5. Abre el pull request con el plantilla correspondiente.

## Reglas que no se negocian

- **Nada de datos reales.** No subas expedientes, documentos privados, nóminas, cédulas, correos ni credenciales. `private-data/`, `docs/documentacion_anexa/` y `docs/documentacion_anexa_2/` están ignorados por Git y así deben permanecer.
- **Nada de secretos** en el código, los commits ni las imágenes. Las claves de emulador son efímeras y locales.
- **No cambies el cálculo sin prueba.** Toda modificación de reglas de jornada, recargos, topes o liquidaciones debe incluir una prueba que muestre el caso anterior y el nuevo, con la referencia normativa o de la wiki.
- **Los importes sin fuente siguen pendientes.** Nunca conviertas un dato ausente en cero confirmado.
- **Respeta la frontera de escritura:** las mutaciones pasan por los comandos de `server/`, que re-validan permisos. No escribas directamente en Firestore desde la interfaz.

## Código

- Interfaz en `apps/web/` (React + TypeScript + Vite). Sigue el estilo de los componentes vecinos.
- Lógica de dominio compartida en `shared/`; validación de permisos en `server/`.
- Nombres de archivo y mensajes en español, igual que el resto del repositorio.
- Sin comentarios redundantes: que el código y los nombres expliquen la intención.

## Documentación

- Cambios de comportamiento visibles: actualiza el [README](README.md) y, si aplica, `COMO-EJECUTAR.md`.
- Decisiones de diseño o de negocio: añade o actualiza un documento en `02-DOCS/wiki/`.
- Capturas nuevas: sigue la guía de [docs/screenshots/README.md](docs/screenshots/README.md).

## Issues

- **Bug:** usa la plantilla de bug e incluye pasos de reproducción, resultado esperado y entorno.
- **Función nueva:** describe el problema que resuelve, no solo la solución que imaginas.
- Revisa issues abiertos antes de duplicar.
