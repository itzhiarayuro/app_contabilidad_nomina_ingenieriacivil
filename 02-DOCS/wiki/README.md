# Wiki del sistema de asistencia y costos laborales

**Estado vigente:** [experiencia operativa y expediente local](UX-Y-EXPEDIENTE-LOCAL.md). La aplicación autenticada reemplaza la demo duplicada, permite cuatro marcaciones y consulta el caso privado importado. La matriz de cortes anteriores describe el alcance del motor; los cambios de UI, perfiles y fuentes de esta iteración prevalecen sobre descripciones históricas de una demo sin datos.

La [conciliación multifuente privada](CONCILIACION-MULTIFUENTE-PRIVADA.md) documenta la carga local de huellero, control, planillas, alertas y compensatorios, manteniendo separado el expediente histórico.

El [SPEC de lógica de negocio](SPEC.md) es la fuente funcional versionada. Los documentos reales del piloto se conservan fuera de Git y nunca sustituyen una regla aprobada. El [primer corte implementado](IMPLEMENTACION-CORTE-01.md) es una demo local PWA sin servicios ni datos laborales.

El [corte 02](IMPLEMENTACION-CORTE-02.md) incorpora reglas de aislamiento probadas en Auth/Firestore Emulator. La interfaz sigue siendo una demo sin inicio de sesión efectivo.

**Estado actual de esta rama:** [implementación parcial de cortes 3–9](IMPLEMENTACION-CORTES-03-09.md). La autenticación ficticia sí habilita módulos locales y comandos en el emulador cuando se arranca también el servidor; el selector DEMO permanece separado. La matriz enlazada enumera lo pendiente y prevalece sobre afirmaciones anteriores de que todavía no hay comandos.

**Desarrollo habilitado:** las decisiones laborales pendientes se implementan como estados, fuentes, advertencias y controles específicos. No bloquean la construcción general de la aplicación. Los documentos y datos reales del piloto permanecen fuera de Git y se cargan únicamente en el ambiente privado correspondiente.

Las [decisiones del dueño del producto y la revisión de la respuesta de otra IA](DECISIONES-MVP-Y-REVISION-JURIDICA.md) precisan el alcance del MVP y señalan qué sigue sin respaldo jurídico o documental.

## Arquitectura

La [arquitectura Firebase del piloto](ARCHITECTURE.md) fija componentes, aislamiento multiempresa, flujo de marcación, tratamiento de ubicación en Android/iPhone personales, cálculo trazable y presentación del caso piloto para Gerencia y GH. Es una decisión de diseño; todavía no existe una aplicación desplegada de este proyecto.

La arquitectura **real** está descrita por [corte 01](IMPLEMENTACION-CORTE-01.md) y [corte 02](IMPLEMENTACION-CORTE-02.md). Solo Auth/Firestore Emulator y las reglas locales de identidad forman parte del objetivo Firebase implementado.

## Dirección de experiencia

La recomendación vigente para iniciar el diseño es
[Operación verificable](DISENO-UX-RECOMENDADO.md): una experiencia propia que
combina patrones del laboratorio competitivo según cada problema del SRS. El
documento define arquitectura de información, pantallas, componentes, estados y
recorridos, pero deja deliberadamente pendiente la selección del stack.

## Decisiones vigentes para revisión

- MVP 1: asistencia, ubicación durante bloques de trabajo en teléfonos personales Android/iPhone con aceptación inicial y pausa durante el almuerzo, novedades, extras, proyección por proyecto y borrador de liquidación.
- MVP 2: nómina completa, PILA, nómina electrónica, pagos y conciliación de costos por proyecto.
- Los contratos y otrosíes se importan con extracción asistida y revisión humana. Las cláusulas jurídicas sensibles requieren validación específica antes de aplicarse.
- El saldo de extras se conserva y proyecta. La empresa puede seleccionar pago quincenal, mensual o al terminar el contrato; en esta última opción se mantiene visible el vencimiento del art. 134 CST y no se presenta como jurídicamente conforme.
- Las jornadas normales se cierran con reglas automáticas. GH y Gerencia atienden excepciones priorizadas.
- La verificación GPS durante el trabajo indica la ubicación del equipo y no prueba por sí sola la prestación del servicio.
- Los datos, contratos y horarios reales se cargan fuera de Git. La aplicación distingue siempre fuentes, datos confirmados y valores pendientes.

## Fuente y antecedentes

- Los conceptos, análisis, Excel, contratos y soportes reales son fuentes privadas de importación. No se versionan ni se convierten automáticamente en saldos definitivos.
- [Contrato de esta tarea](../../TASK.md).

Las decisiones y pendientes detallados para Gerencia y abogados están en la sección 12 del SRS revisado.
