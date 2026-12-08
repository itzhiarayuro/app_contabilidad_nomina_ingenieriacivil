# Identidad multiempresa local — corte 02

**Estado:** implementación local sobre Firebase Emulator Suite; no hay proyecto cloud, despliegue ni identidades de clientes.

## Contrato de seguridad

El proyecto ficticio `demo-identity-corte-02` ejecuta Auth en `127.0.0.1:9099` y Firestore en `127.0.0.1:8080`. `firebase.json`, `.firebaserc` y `firestore.rules` son la configuración reproducible. `npm run emulators` inicia ambos; `npm run test:security` inicia, prueba y cierra los procesos. No se usa cuenta de Firebase ni credenciales de servicio.

La ruta `tenants/{companyId}/members/{uid}` vincula UID autenticado, empresa, rol y estado activo. Solo se puede consultar la membresía propia; ningún cliente la escribe. `tenants/{companyId}/invitations/{id}` exige correo verificado exactamente igual al destinatario, permite solo `get` y no confiere membresía. El alta, envío, revocación y aceptación efectivos requieren comandos de servidor aún no implementados. `platformAdmins/{uid}` es una señal separada sin acceso heredado a datos laborales.

Las colecciones `people`, `operationalFacts`, `compensation` y `medical` se separan para impedir que una lectura de hechos operativos arrastre salud o dinero. **Invariante del futuro escritor servidor:** nunca insertar compensación ni diagnóstico en `people` o `operationalFacts`; Firestore no oculta campos de un documento legible. Empleado consulta solo documentos con `ownerUid` propio; Supervisor consulta personas y hechos operativos de su empresa; GH consulta además compensación y salud; Gerencia consulta compensación, pero no salud. Super Admin no consulta ninguna de estas colecciones. Todo está cerrado para escrituras de cliente, incluso las de roles administrativos, porque no hay todavía comandos de servidor con auditoría. No hay reglas permisivas para rutas no definidas. Consultas de empleado requieren filtrar `ownerUid` (y `companyId`); Firestore evalúa reglas sobre resultados potenciales, no filtra datos después.

## UI y límites reales

La PWA conserva el diseño del corte 1. El panel «Acceso e invitación» permite iniciar/cerrar sesión **solo en Auth Emulator** con una cuenta ficticia preexistente y consultar por ID su membresía y una invitación; los errores de consulta no muestran contenido protegido. No crea cuentas ni envía invitaciones. El selector de identidad DEMO cambia únicamente la vista, **no el UID, el rol ni los permisos de la sesión**. No hay aprovisionamiento, aceptación, recuperación de cuenta ni comandos de negocio. La marca continúa en memoria. Las semillas de pruebas son IDs y correos `.invalid` ficticios; se crean en un emulador efímero y se descartan al terminar. La UI no dispone de cuentas preprovisionadas por defecto: el ensayo automatizado de reglas sí las simula.

Las pruebas crean además una cuenta Auth efímera con correo `.invalid` y contraseña aleatoria solo en memoria; no se conservan credenciales. Las reglas prueban accesos cruzados, anónimos, suplantación de destinatario y escalamiento de rol. No sustituyen seguridad de SDK servidor (que elude reglas), IAM, auditoría, pruebas de dispositivos, App Check ni controles de invitación en servidor. No se debe importar información real al emulador de esta entrega.
