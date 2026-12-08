# Arquitectura implementada — corte 01

**Estado:** demo local PWA; 26 de noviembre de 2026. Esta página documenta lo que existe, no sustituye la [arquitectura objetivo](ARCHITECTURE.md) ni el [SPEC](SPEC.md).

## Límites y componentes

El workspace npm raíz orquesta `apps/web` (React, TypeScript y Vite). `App.tsx` mantiene en memoria dos estados independientes: rol de demostración y marca (nombre, logo textual, color principal y acento). Una tabla local de contenido ficticio da a cada rol una pregunta, tarjetas y una cola distintos. No hay API, identidad, permisos, tenant, persistencia, geolocalización, motor de tiempo/dinero ni Firebase. Super Admin es solo una vista; no tiene acceso a información ajena.

La dirección visual [Operación verificable](DISENO-UX-RECOMENDADO.md) se materializa en barra de contexto, densidad por rol, estado expresado en palabras, bandejas de excepciones ficticias y separación visible entre hecho, propuesta, estimación y decisión. La marca usa variables CSS para identidad; las etiquetas semánticas mantienen texto y significado. Las acciones de negocio se muestran como títulos o estados, no botones que simulen registros.

`public/manifest.webmanifest` declara instalación standalone con iconos originales PNG locales (192/512) y `icon.svg`. `public/sw.js` precachea el shell HTML, bundles, manifiesto e iconos al instalarse; usa red primero y caché como respaldo para recursos del mismo origen y navegaciones offline. `main.tsx` registra el worker solo en el build de producción. No hay cola de eventos, sincronización de datos ni garantía de funcionamiento de GPS en segundo plano.

## Verificación y siguientes cortes

La interfaz accesible es el contrato de pruebas unitarias de UI: roles, contenido relevante y marca; no se comprueban estructuras privadas ni snapshots. `npm run test:factory` verifica lint, tipos, pruebas UI, build y smoke HTTP con navegación offline simulada. No se probó aún instalación física ni experiencia en dispositivos reales.

Antes de datos reales: implementar autenticación y aislamiento multiempresa comprobados en reglas, comandos de servidor, consentimiento, privacidad, pruebas de dispositivos y revisión jurídica por caso. Ninguna cifra o etiqueta ficticia se debe tratar como operación habilitada.
