# Gh_easy — Tu operación, en un solo lugar

**Gestión de personas, jornada, horas y liquidaciones para cualquier empresa: oficina, obra y personal en campo.**

SaaS multiempresa con la misma interfaz en **dos formas de despliegue**: en **local** (Firebase Emulator, tus datos no salen de tu equipo) y en **nube** (Firebase Hosting + Cloud Functions + Firestore). Interfaz React + TypeScript, API de comandos con permisos re-validados en servidor y PWA instalable. Sin Docker.

![Pantalla de inicio](docs/screenshots/02-inicio.png)

---

## El problema

Las empresas con personal repartido entre oficina, obra y campo viven entre hojas de cálculo, marcaciones de asistencia sueltas y cierres de nómina que nadie puede auditar:

- Las horas trabajadas se registran en un archivo, los permisos en otro y las novedades en un chat.
- Cuando llega el pago, nadie puede explicar **de dónde salió cada cifra**.
- Las herramientas comerciales obligan a subir datos de personas y salarios a un servicio externo, o no permiten trabajar sin conexión.
- Las reglas de jornada, recargos y vigencias cambian, y el cálculo no deja rastro de qué versión se aplicó.

## La solución

Gh_easy concentra la operación en un solo lugar y conserva el **origen de cada dato**:

- **Jornada y asistencia** — llegada, almuerzo, regreso y salida con la excepción preservada para revisión.
- **Personas y contratos** — alta, importación, expediente por persona con horas, documentos, pagos e historial.
- **Horas y liquidaciones** — cálculo desde contratos, novedades y devengos confirmados, con comprobantes por concepto.
- **Reportes y pronóstico** — gráficos y proyección mensual/quincenal de nómina.
- **Reglas con vigencia** — parámetros del motor con estado, origen, propuestas y aprobación fechada.

**Elige dónde corre.** En local, los datos de personas y salarios no salen de tu equipo. En nube, cada empresa (tenant) aísla sus datos tras los mismos permisos, con marca blanca, alta de empresas por enlace y campos personalizables.

---

## Recorrido visual

| | |
|---|---|
| ![Login](docs/screenshots/01-login.png) | ![Personas](docs/screenshots/03-personas.png) |
| **Acceso por empresa y perfil** | **Personas: alta, importación y filtros** |
| ![Ficha de persona](docs/screenshots/04-ficha.png) | ![Horas](docs/screenshots/05-horas.png) |
| **Expediente: resumen, contratos, pagos** | **Horas: vistas, agrupación y exportación** |
| ![Reglas](docs/screenshots/06-reglas.png) | ![Reportes](docs/screenshots/07-reportes.png) |
| **Reglas vigentes, propuestas e historial** | **Pronóstico de nómina a 12 meses** |
| ![Pagos](docs/screenshots/08-pagos.png) | |
| **Pagos y liquidaciones** | |

Todas las capturas usan **datos sintéticos** (`Constructora Demo S.A.`, `Ana Demo`, `shots-demo`). Guía de reproducción en [docs/screenshots/README.md](docs/screenshots/README.md).

---

## Puesta en marcha (2 minutos)

### Requisitos

| Requisito | Versión |
|---|---|
| Node.js | 22 o superior (recomendado 24+) |
| npm | 10 o superior |
| Java | 21 (Firestore Emulator) |
| Python | 3 (lectura OOXML) |
| LibreOffice | opcional, solo para importar huellero `.xls` histórico |

Los requisitos de arriba son para **desarrollar y ejecutar en local**: no se necesita Docker ni servicios externos. El modo nube (más abajo) no requiere instalar nada de esto.

### Instalación

```bash
git clone https://github.com/itzhiarayuro/app_contabilidad_nomina_ingenieriacivil.git
cd app_contabilidad_nomina_ingenieriacivil
npm ci
npm run start:all
```

Espera el mensaje `LISTO` y abre **http://localhost:5173**.

### Cuentas de prueba

Empresa `alpha` (o `beta`, con datos aislados):

| Rol | Correo |
|---|---|
| Empleado | `empleado-alpha@example.invalid` |
| Gestión Humana | `gh-alpha@example.invalid` |
| Gerencia | `gerencia-alpha@example.invalid` |
| Superadministrador | `superadministrador-alpha@example.invalid` |
| Abogado | `abogado-alpha@example.invalid` |

La contraseña es la **clave efímera que imprime el último arranque** (también queda en `private-data/local-demo-access.json`, excluido de Git). No es una cuenta de producción.

### Cierre ordenado

`Ctrl+C` **una vez** y espera el mensaje de exportación: la base se guarda en `private-data/emulator-runtime/` y se restaura en el siguiente arranque.

Detalle completo: [COMO-EJECUTAR.md](COMO-EJECUTAR.md), incluida la **demo guiada de dos minutos** por rol.

### Despliegue en nube

La misma interfaz corre en Firebase cuando se configuran las variables `VITE_FIREBASE_*` en el build; sin ellas usa el emulador local. La aplicación está desplegada en **https://appgheasy.firebaseapp.com** (`appgheasy.web.app`).

| Modo | Frontend | API | Datos |
|---|---|---|---|
| **Local** | Vite en `http://localhost:5173` | `server/` en `127.0.0.1:8787` | Auth + Firestore Emulator |
| **Nube** | Firebase Hosting (`apps/web/dist`) | Cloud Functions 2nd Gen vía reescritura `/api/**` | Auth + Firestore en proyecto `appgheasy` |

En nube, `/api/command`, `/api/claim`, `/api/onboard`, `/api/brand` y `/api/platform` exponen el **mismo** `server/` que en local, así que la lógica de permisos no se duplica. La migración desde el entorno local usa `scripts/export-alpha-for-prod.mjs` y `scripts/seed-prod.mjs`; el predeploy de Functions sincroniza `server/` y `shared/` con `scripts/sync-functions.mjs`.

---

## Arquitectura

```mermaid
flowchart LR
    subgraph Cliente["Navegador"]
        UI["apps/web<br/>React + TypeScript + Vite<br/>PWA: manifest + service worker"]
        Q["Cola offline mínima<br/>IDs/tipo/horas · vence 24 h"]
    end

    subgraph Local["Modo local"]
        VITE["Vite + server/<br/>API de comandos"]
        EMU["Auth + Firestore Emulator<br/>demo-identity-corte-02"]
    end

    subgraph Nube["Modo nube (appgheasy)"]
        HOST["Firebase Hosting<br/>apps/web/dist"]
        FN["Cloud Functions 2nd Gen<br/>api · claim · onboard · brand · platform"]
        FS2["Auth + Firestore<br/>firestore.rules"]
    end

    subgraph Comun["Compartido en ambos modos"]
        AUTH["Validación de permisos<br/>en cada comando (server/)"]
    end

    UI -->|"sin VITE_FIREBASE_*"| VITE
    UI -->|"con VITE_FIREBASE_*"| HOST
    HOST --> FN
    VITE --> AUTH
    FN --> AUTH
    AUTH --> EMU
    AUTH --> FS2
    UI <--> EMU
    UI <--> FS2
    Q -->|"reintento"| VITE
```

La detección vive en [`apps/web/src/localIdentity.ts`](apps/web/src/localIdentity.ts): hay modo nube cuando existe `VITE_FIREBASE_API_KEY` y `VITE_FIREBASE_USE_EMULATORS` no es `true`.

**Principios:**

- **Las reglas Firestore deniegan la escritura directa.** Toda mutación pasa por los comandos, que re-validan permisos en servidor.
- **Lecturas acotadas** por empresa, propietario y alcance del perfil.
- **Trazabilidad:** cada fila conserva su origen; los importes sin fuente quedan *pendientes*, nunca en cero silencioso.
- **Cambios de regla sin sorpresas:** editar genera una *propuesta*; el valor actual sigue vigente hasta que una versión aprobada inicie su fecha de vigencia.

### Estructura del repositorio

| Ruta | Contenido |
|---|---|
| `apps/web/` | Interfaz React + TypeScript + Vite; `public/` con manifiesto, iconos y service worker |
| `server/` | API de comandos, reglas de negocio y validación de permisos |
| `shared/` | Contratos compartidos entre interfaz y servidor |
| `scripts/` | Arranque local (`dev-local.mjs`), smoke PWA, exportación/seed a producción |
| `functions/` | Cloud Function `api` con `server/` y `shared/` empaquetados |
| `tests/` | Unitarias, integración HTTP, seguridad y delivery |
| `firestore.rules` | Política de acceso, válida en local y en nube |
| `02-DOCS/wiki/` | Especificación, arquitectura, UX y decisiones |
| `docs/screenshots/` | Capturas de la interfaz con datos sintéticos |

---

## Verificación

Todos los comandos se ejecutan desde la raíz:

```bash
npm run lint          # ESLint
npm run typecheck     # TypeScript sin emitir
npm run test:unit     # unitarias UI, dominio, cálculo y scripts
npm run test:security # emuladores efímeros: reglas, comandos, e2e HTTP (puertos 8080/9099 libres)
npm run build         # build de producción
npm run test:smoke    # contrato HTTP/PWA: HTML, bundle, manifiesto, iconos, offline
npm run test:factory  # todo lo anterior + npm audit + git diff --check
```

Estado verificado en esta entrega: `lint`, `typecheck`, `test:unit` (66 pruebas de dominio/cálculo más las de UI), `build` y `test:smoke` en verde.

---

## Límites honestos

Esto es una **herramienta de operación y análisis**, no un sistema de nómina certificado.

- **Cobertura de despliegue:** el modo nube está desplegado para el proyecto `appgheasy`; el resto de instancias requiere configurar sus propias variables `VITE_FIREBASE_*` y desplegar. No hay sincronización en tiempo real entre navegador y servidor fuera de los comandos, ni respaldo automático en modo local.
- **Sin GPS en segundo plano** ni app móvil instalada; la PWA se instala desde un navegador compatible con build de producción.
- **Sin PILA, bancos ni pagos reales:** los importes son proyecciones y comparaciones.
- **La exportación nueva es CSV**, no XLSX/PDF.
- **Expedientes sin cobertura y regímenes especiales siguen pendientes.**
- Se conserva un defecto documentado que puede clasificar una semana sin exceso como extra; está señalado en la wiki y **no debe usarse para confirmar pagos**.
- Resultados económicos sujetos a revisión de bases y reglas. No son liquidaciones oficiales.

Detalle: [exclusiones y límites en la wiki](02-DOCS/wiki/IMPLEMENTACION-CORTE-02.md).

---

## Hoja de ruta

- [ ] Expedientes sin cobertura y regímenes especiales
- [ ] Exportación a XLSX/PDF con comprobantes
- [ ] Cierre de períodos con bloqueo y reabrir controlado
- [ ] Reportes por proyecto y por centro de costo
- [ ] Despliegue automatizado a Firebase (CI/CD) y entorno de preproducción
- [ ] CI pública con `npm run test:factory`

Las decisiones ya tomadas y su justificación viven en [02-DOCS/wiki/](02-DOCS/wiki/README.md).

---

## Contribuir

Lee [CONTRIBUTING.md](CONTRIBUTING.md) antes de abrir un issue o pull request. En resumen:

1. Rama de trabajo desde `main`, commits pequeños y verificados con `npm run test:factory`.
2. Nunca subas expedientes reales, documentos privados ni credenciales.
3. Los cambios de reglas de cálculo requieren prueba que demuestre el antes/después.

Reporta vulnerabilidades en [SECURITY.md](SECURITY.md), no en issues públicos.

---

## Licencia

**Aún sin licencia.** Este repositorio se publica como código abierto para revisión y colaboración, pero sin una licencia explícita no se concede permiso de uso, modificación o redistribución. El propietario debe elegirla (MIT, Apache-2.0 u otra) antes de anunciarlo como Open Source.

---

## Contacto

- Issues: https://github.com/itzhiarayuro/app_contabilidad_nomina_ingenieriacivil/issues
- Wiki funcional: [02-DOCS/wiki/README.md](02-DOCS/wiki/README.md)
- Guía de ejecución: [COMO-EJECUTAR.md](COMO-EJECUTAR.md)
