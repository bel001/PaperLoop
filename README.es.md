[English](README.md) | **Español**

<p><img src="packages/brand/logo/paperloop-logo.svg" alt="PaperLoop" height="56"></p>

# PaperLoop

**Git for the physical world.**
*Work on paper. Sync without losing a thing.*

> Git para el mundo físico. Trabaja en papel. Sincroniza sin perder información.

## Acerca de

PaperLoop convierte documentos impresos en interfaces sin conexión y con control de versiones para aplicaciones digitales. Generas un PDF versionado desde un espacio de trabajo digital, las personas lo editan en papel, y PaperLoop lo escanea, extrae los cambios, detecta conflictos y los concilia en una nueva revisión que conserva la procedencia de cada documento.

El primer dominio de demostración es el inventario. Dos trabajadores editan copias impresas de la misma revisión, PaperLoop detecta que sus pedidos combinados superan el stock, y una persona resuelve el conflicto.

PaperLoop se desarrolla para el hackathon Kiroween 2026 (categoría Frankenstein).

## Estado

La infraestructura de Fase 07 M0 está preparada localmente y pendiente de aprobación para publicar el código; todavía no es un despliegue HTTPS público. Consulta [evidencias y verificaciones pendientes](docs/phase07-m0.md), [configuración del propietario](docs/phase07-owner-setup.md) y [aceptación física](docs/es/physical-acceptance.md). El runner autónomo de producción se ejecuta con `corepack pnpm test:offline`. Los resultados físicos y móviles siguen pendientes; la demo integrada no bloquea M0.

**Fase 06: uso sin conexión.** Después de una visita con conexión, la app se abre y funciona sin conexión: crear espacios de trabajo, imprimir PDF, escanear, revisar, conciliar, exportar e importar. Las pestañas abiertas ofrecen las versiones nuevas y solo se recargan cuando tú eliges; una versión en espera puede activarse al cerrar todas las pestañas. Antes de la Fase 06, la Fase 05 añadió la impresión y el escaneo. La aplicación (`apps/web`) gestiona espacios de inventario con una revisión inmutable por cada cambio. Los documentos físicos salen de una revisión (cada uno es una rama con su propio ID). Cada documento se descarga como un PDF A4 con un código QR y círculos para rellenar. Una página devuelta se **escanea** con la cámara del teléfono o un archivo de imagen y se lee en el dispositivo (reconocimiento restringido de marcas, sin OCR ni servicios externos), o se **transcribe a mano**. Una persona revisa cada valor; luego los documentos se revisan en lotes con detección de conflictos a tres bandas que respeta el stock y se concilian en una nueva revisión que conserva los pedidos originales, las decisiones, los documentos de origen y los registros de escaneo. Los datos se guardan solo en este navegador (IndexedDB). **No se sincronizan** y no hay servidor. El escaneo se verificó con imágenes generadas a partir de los PDF reales con distorsiones de foto simuladas, todavía no con papel impreso fotografiado con un teléfono. Aún no hay un despliegue público.

| Capacidad | Estado |
| --- | --- |
| Monorepo, TypeScript estricto, builds independientes | Implementado |
| Tokens de marca compartidos, fuentes alojadas localmente, pruebas de contraste (`packages/brand`) | Implementado |
| Familia de logo, favicons, iconos de app, imágenes para redes | Implementado (Paper Branch) |
| Sitio de marketing (`apps/landing`), inglés en `/`, español en `/es/` | Implementado (sin desplegar) |
| Simulación interactiva del conflicto de 10 cajas | Implementado (solo simulación, no el motor de conciliación) |
| Paquete de dominio puro (`packages/core`): cantidades, operaciones, revisiones, formato de exportación | Implementado, con pruebas de propiedades |
| Espacios de inventario en `apps/web`: artículos, stock con motivos, búsqueda y filtros | Implementado (local en este navegador) |
| Revisiones inmutables, historial, revisiones anteriores en solo lectura | Implementado |
| Exportación JSON versionada e importación validada (nunca reemplaza datos existentes) | Implementado |
| Interfaz de la aplicación en inglés y español, temas claro y oscuro | Implementado |
| Sincronización entre dispositivos o usuarios | No disponible (los datos quedan en este navegador) |
| Documentos físicos como ramas, transcripción manual, envío idempotente | Implementado (Fase 04) |
| Conciliación a tres bandas con reglas de stock, revisión de conflictos, asignaciones, procedencia | Implementado (Fase 04) |
| Generación de PDF A4 y QR, escaneo con cámara o imagen, reconocimiento restringido de marcas, revisión humana, procedencia del escaneo | Implementado (Fase 05; falta la aceptación con impresora y teléfono reales) |
| PWA instalable sin conexión: funciona sin red después de una visita con conexión, actualizaciones con aviso, cronología del documento | Implementado (Fase 06; verificado en Chromium sin interfaz contra la compilación de producción; pendiente en teléfono, Safari e impresora real) |

Las evidencias de la Fase 06 y el inventario pendiente de Testing & Deployment
están en [el registro de publicación](docs/phase06-release.md): 163 pruebas
automatizadas, 133 comprobaciones de aceptación previas reportadas en Chromium
y una suite separada de 13 casos de precache. No se reinició completamente el
navegador conservando el perfil, el almacenamiento persistente fue denegado y
siguen pendientes Android, iPhone, Safari y la aceptación física. Se documentan
dos avisos moderados de dependencias de compilación; el árbol completo no está
libre de vulnerabilidades. Los Agent Hooks quedan fuera hasta verificar sus
eventos automáticos en una nueva sesión de Kiro.

## Requisitos previos

- Node.js 24 (verificado con 24.20.0; ver `.nvmrc`)
- Corepack, incluido en Node.js 24. No hace falta instalar pnpm de forma global: Corepack descarga pnpm 12.23.0 (la versión fijada) la primera vez que ejecutas `corepack pnpm`.

Si ya tienes pnpm 12.23.0 en tu `PATH`, puedes quitar el prefijo `corepack` de todos los comandos. Node.js 25 y versiones posteriores ya no incluyen Corepack. En ese caso, instala Corepack o pnpm a nivel de usuario, o usa Node.js 24.

## Primeros pasos

```sh
git clone https://github.com/bel001/PaperLoop.git
cd PaperLoop
corepack pnpm install
corepack pnpm dev:web
```

- Aplicación: http://localhost:5173/
- Sitio de marketing (`corepack pnpm dev:landing`): http://localhost:4321/ (inglés) y http://localhost:4321/es/ (español)

Para una instalación reproducible que nunca modifica el lockfile, usa `corepack pnpm install --frozen-lockfile`.

## Scripts

Ejecútalos desde la raíz del repositorio:

| Comando | Qué hace |
| --- | --- |
| `corepack pnpm dev:landing` | Inicia el servidor de desarrollo del sitio de marketing |
| `corepack pnpm dev:web` | Inicia el servidor de desarrollo de la aplicación |
| `corepack pnpm build:landing` | Compila solo el sitio de marketing en `apps/landing/dist/` |
| `corepack pnpm build:web` | Compila solo la aplicación en `apps/web/dist/` |
| `corepack pnpm build` | Compila ambas apps |
| `corepack pnpm preview:landing` | Sirve el sitio de marketing compilado |
| `corepack pnpm preview:web` | Sirve la aplicación compilada (http://localhost:4173/) |
| `corepack pnpm typecheck` | Verifica los tipos de todos los workspaces |
| `corepack pnpm test` | Ejecuta las pruebas de los workspaces (dominio, propiedades de conciliación, persistencia, marca, simulación, traducciones) |
| `corepack pnpm validate` | Verifica tipos, ejecuta pruebas y compila. Termina con error si algo falla |

## Estructura del repositorio

```
apps/landing/   Sitio de marketing con Astro (en, es)
apps/web/       Aplicación con React + Vite
packages/brand/ Tokens de diseño, fuentes, logo, iconos (ver packages/brand/README.md)
marketing/      Guía de marca y materiales de lanzamiento
docs/           Documentación técnica (inglés) y de usuario (docs/en, docs/es)
scripts/        Scripts auxiliares del workspace
.kiro/          Steering, specs y hooks de Kiro
.github/        Configuración de GitHub (CI planificado)
```

## Documentación

- [Steering de Kiro](.kiro/steering/) y [especificaciones](.kiro/specs/)
- [Documentación técnica](docs/README.md) (en inglés), incluida la [arquitectura](docs/architecture.md), la [configuración de despliegue](docs/deployment.md) y los [registros de decisiones](docs/decisions/)
- [Guía de marca](marketing/brandbook/brand-guidelines.es.md)
- [Guía de usuario](docs/es/README.md)
- [Cómo se usa Kiro](docs/kiro-usage.md) (en inglés)
- [Cómo contribuir](CONTRIBUTING.md) (en inglés)

## Privacidad

PaperLoop no tiene analíticas, rastreadores ni servicios externos en tiempo de ejecución. Tus datos se quedarán en tu dispositivo. Los scripts de la raíz desactivan la telemetría del CLI de Astro (`ASTRO_TELEMETRY_DISABLED=1`). Si ejecutas Astro directamente dentro de `apps/landing`, desactívala una vez con `corepack pnpm --filter @paperloop/landing exec astro telemetry disable`.

## Licencia

[MIT](LICENSE) © 2026 bel001. "PaperLoop" es un nombre de trabajo y no se ha verificado como marca registrada. El software de terceros figura en [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
