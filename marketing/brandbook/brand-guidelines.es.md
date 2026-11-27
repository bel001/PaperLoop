[English](brand-guidelines.md) | **Español**

# Guía de marca de PaperLoop

Versión 1.0 (Fase 01, final). Cada sección indica su estado:

- **Aprobado**: se usa tal cual.
- **Propuesto**: es la regla de trabajo hasta que el propietario la revise.

## 1. Propósito · Aprobado

PaperLoop permite trabajar en papel sin perder el registro digital. Los documentos impresos se convierten en interfaces sin conexión y con control de versiones. Cada edición en papel se escanea, se valida y se concilia en una revisión trazable.

## 2. Posicionamiento · Aprobado

- Lema de marca: **Git for the physical world.** (Git para el mundo físico.)
- Lema comercial: **Work on paper. Sync without losing a thing.** (Trabaja en papel. Sincroniza sin perder información.)

PaperLoop es un control de versiones que conecta el papel con el software. No es un escáner de documentos, ni una herramienta genérica de OCR, ni una aplicación de diseño de interfaces. El tema Frankenstein de Kiroween surge de combinar papel, visión por computadora y conciliación al estilo Git, no de imágenes de terror.

La marca debe comunicar la conexión entre lo físico y lo digital, el control de versiones (ramas y conciliación), la confianza y la trazabilidad, la independencia sin conexión, la accesibilidad y la ingeniería moderna.

## 3. Tono de voz · Propuesto

- **Claro antes que ingenioso.** Di qué pasa con los datos: "2 cambios conciliados, 1 conflicto requiere tu decisión."
- **Sereno ante los conflictos.** Un conflicto es trabajo normal, no un error. Explícalo y ofrece el siguiente paso.
- **Preciso.** Usa números exactos, ID de revisión y nombres. Evita las frases tranquilizadoras vagas.
- **Humano.** Frases cortas y en voz activa. En la app, nada de jerga sin explicación.
- **Honesto.** Afirma solo lo que está implementado.

| Sí | No |
| --- | --- |
| "El trabajador A y el trabajador B pidieron 13 cajas. Hay 10 disponibles." | "¡Ups! Algo salió mal." |
| "Revisión 12 creada a partir de 2 documentos." | "¡Sincronización mágica completa! ✨" |

Usa los términos del glosario de `.kiro/steering/localization.md` (por ejemplo, Merge = Conciliación).

## 4. Color · Paleta aprobada, roles propuestos

| Color | Hex | Rol principal |
| --- | --- | --- |
| Electric Blue | `#254CFF` | Acciones principales, enlaces, revisiones digitales |
| Tangerine | `#FF6B35` | Ramas físicas (papel), conflictos de conciliación, energía |
| Sun Yellow | `#FFD84D` | Resaltados, marcadores, advertencias, foco en modo oscuro |
| Deep Ink | `#101828` | Texto, superficies oscuras |
| Cloud White | `#F8FAFF` | Fondo claro, texto sobre azul |

Contraste medido:

| Combinación | Relación | Uso permitido |
| --- | --- | --- |
| Deep Ink sobre Cloud White | 16,99:1 | Todo el texto |
| Electric Blue sobre Cloud White | 5,65:1 | Texto, enlaces, botones |
| Cloud White sobre Electric Blue | 5,65:1 | Etiquetas de botón |
| Deep Ink sobre Tangerine | 6,26:1 | Texto sobre superficies Tangerine |
| Deep Ink sobre Sun Yellow | 12,83:1 | Texto sobre superficies Sun Yellow |
| Tangerine sobre Cloud White | 2,72:1 | **No apto para texto.** Solo decoración |
| Sun Yellow sobre Cloud White | 1,32:1 | **Nunca para texto ni líneas sobre fondo claro** |
| Electric Blue sobre Deep Ink | 3,01:1 | Solo formas grandes. El modo oscuro usa un azul más claro para texto y botones |

Los tokens semánticos de ambos temas están en `packages/brand/src/tokens.css`. Las 104 combinaciones de tokens aprobadas cumplen WCAG 2.2 AA (prueba automatizada).

Proporciones: predominan Cloud White o Deep Ink. Electric Blue es el acento principal. Tangerine y Sun Yellow se usan con moderación y siempre con un significado.

## 5. Tipografía · Aprobado

| Uso | Tipografía | Notas |
| --- | --- | --- |
| Titulares, logotipo, momentos de marca | Space Grotesk | Bold (700), espaciado ajustado (−0,02em) |
| Texto y app | Inter | Regular 400, Semibold 600 para énfasis |
| ID de revisión y de documento, hashes, código | JetBrains Mono | Nunca en párrafos largos |

Las fuentes están alojadas localmente (SIL OFL 1.1) y cubren todos los caracteres del español. El tamaño mínimo del texto es 16px. La escala fluida va de `--pl-text-xs` a `--pl-text-5xl`.

## 6. Logo · Aprobado

![Logo de PaperLoop](assets/brand-overview-board.png)

**Diseño aprobado: Paper Branch** (concepto A). Una hoja de papel azul con la esquina doblada en amarillo lleva un grafo de Git. La línea de revisiones atraviesa la página, una rama sale de un commit, lleva el cambio en papel (nodo amarillo) y vuelve a unirse. El propietario lo eligió frente a "Infinite Paper", que tenía mejor puntuación, porque expresa el producto de forma directa: papel más control de versiones, ramas y conciliación. La exploración queda registrada en `.kiro/specs/brand-design-system/exploration/`.

"PaperLoop" es un nombre de trabajo. Ni el nombre ni el logo se han verificado como marca registrada.

### Construcción

- Retícula de 64 unidades. Hoja de 42 × 52 unidades, radio de esquina 4, esquina doblada de 14.
- Línea de revisiones en x 22, que se prolonga más allá de los dos commits (y 11–53). El carril de la rama está en x 40.
- Trazo de 5 unidades, commits de radio 6, nodo de cambio de radio 6 con anillo de 3 unidades. Todas las líneas tienen extremos redondeados.
- Logotipo "PaperLoop" en Space Grotesk Bold, espaciado −0,02em, convertido a trazos. La altura de mayúsculas es el 55% de la altura de la hoja, y las mayúsculas quedan centradas en la hoja. La separación entre símbolo y logotipo es de 12 unidades.

### Archivos (`packages/brand/`)

| Uso | Archivo |
| --- | --- |
| Principal (horizontal, fondo claro) | `logo/paperloop-logo.svg` |
| Horizontal sobre fondo oscuro | `logo/paperloop-horizontal-dark.svg` |
| Vertical | `logo/paperloop-vertical-light.svg`, `-dark.svg` |
| Solo símbolo | `logo/paperloop-symbol.svg` |
| Símbolo pequeño (16–24 px) | `logo/paperloop-symbol-small.svg` |
| Monocromo | `logo/*-black.svg` (Deep Ink), `logo/*-white.svg` (Cloud White) |
| Solo logotipo | `logo/paperloop-wordmark.svg`, `-white.svg` |
| Impresión | `logo/paperloop-print.svg` (negro puro, una sola tinta) |
| Fuentes editables | `logo/source/*.svg`. Se regeneran con `corepack pnpm --filter @paperloop/brand build:assets` |

### Área de respeto y tamaño mínimo

- Área de respeto: como mínimo el ancho de la esquina doblada (14 unidades, alrededor del 27% de la altura de la hoja) por cada lado.
- Tamaño mínimo en pantalla: símbolo de 16 px de alto (usa el símbolo pequeño hasta 24 px), logo horizontal de 96 px de ancho.
- Tamaño mínimo en impresión: símbolo de 5 mm, logo horizontal de 25 mm de ancho.

### Variantes de color

| Fondo | Uso |
| --- | --- |
| Cloud White o blanco | Principal a todo color |
| Deep Ink o fotos oscuras | Horizontal oscuro: símbolo a todo color, logotipo Cloud White |
| Impresión a una tinta, sellos, fax | Monocromo negro o logo de impresión |
| Electric Blue o superficies oscuras recargadas | Monocromo blanco |

### Usos incorrectos

- No cambiar los colores, intercambiar azul y amarillo, ni añadir degradados.
- No deformar, rotar, contornear ni añadir sombras o brillos.
- No colocar el símbolo a color sobre Electric Blue. Usa la versión blanca.
- No rehacer el logotipo con otra tipografía ni como texto editable.
- No usar el símbolo pequeño por encima de 24 px, ni el principal por debajo de 32 px.
- No añadir decoraciones de Halloween ni otras marcas dentro de la hoja.

### Iconos de aplicación

- `icons/icon-192.png` e `icon-512.png`: fondo transparente, la hoja ocupa el 86% de la altura.
- `icons/maskable-icon-512.png`: fondo Cloud White, con todas las esquinas de la hoja al 76% del radio, dentro de la zona segura del 80%.
- `icons/apple-touch-icon.png` (180 px): fondo Cloud White. iOS redondea las esquinas.
- Favicons: `favicon.svg`, `favicon.ico` (16, 32 y 48) y `favicon-16x16.png` / `favicon-32x32.png` usan el símbolo pequeño.

## 7. Ilustración · Propuesto

Formas geométricas planas construidas con hojas de papel, pliegues, líneas de rama y nodos. Trazos gruesos con extremos redondeados, iguales al grosor del logo. Usa solo la paleta: el azul representa lo digital, y el tangerine y el amarillo representan el papel. Las ilustraciones son SVG originales. No uses paquetes de ilustraciones de stock ni imitaciones del producto generadas por IA.

## 8. Fotografía · Propuesto

Papel real en lugares reales: estanterías de almacén, portapapeles, marcas a mano. Luz natural y escenas honestas. Evita las sonrisas de stock y las pantallas falsas. Toda captura del producto debe venir de la app real. Si una imagen se generó o se editó, indícalo en las notas del recurso.

## 9. Accesibilidad · Aprobado

- Mínimo WCAG 2.2 AA: 4,5:1 para texto, 3:1 para bordes de interfaz e indicadores de foco.
- Nunca uses solo el color. Cada estado y cada conflicto llevan un icono y una etiqueta de texto.
- Anillo de foco visible de 3px: Electric Blue sobre fondo claro y Sun Yellow sobre fondo oscuro.
- Áreas táctiles de al menos 44px.
- Respeta `prefers-reduced-motion`.
- El texto en español es un 20–30% más largo que en inglés, así que el diseño debe dejar espacio.

## 10. Móvil y escritorio · Propuesto

- **Móvil (PWA)**: una tarea por pantalla, acciones principales al alcance del pulgar, flujos de cámara y escaneo a pantalla completa.
- **Tableta**: dos columnas (lista y detalle), útil para revisar conflictos.
- **Escritorio**: grafo de versiones más amplio y comparación de documentos lado a lado.
- **La app** es serena y eficiente: el color comunica significado, no decora. **El sitio web** es audaz: tipografía grande, bloques de color y motivos de papel.

## 11. Documentos impresos · Principios aprobados

- La precisión del reconocimiento va antes que la marca. Negro sobre blanco y casillas de campo de alto contraste.
- El logo aparece pequeño y en monocromo, solo en el encabezado.
- Los códigos QR, las anclas de campo y los ID conservan su zona de silencio y nunca se decoran.
- Las etiquetas usan el idioma elegido. Las partes legibles por máquina son idénticas en inglés y en español.
- Inter para etiquetas y JetBrains Mono para los ID, con un tamaño mínimo de 9pt.

## 12. Redes sociales · Recursos aprobados, dirección propuesta

Recursos aprobados: `packages/brand/social/og-en-1200x630.png`, `og-es-1200x630.png` y `github-social-preview-1280x640.png`. Imágenes de presentación: `marketing/brandbook/assets/brand-square-1080.png`, `brand-presentation-1920x1080.png` y `brand-overview-board.png`. Solo presentan los lemas, la licencia de código abierto y el hackathon. Ninguna anuncia funciones.

Cuenta la historia real del papel a la revisión en secuencias cortas: documento impreso, ediciones, escaneo, conflicto, conciliación. Usa la paleta y titulares en Space Grotesk Bold. Publica versiones en inglés y en español con las mismas afirmaciones. No uses métricas ni testimonios inventados. La vista previa de GitHub se sube a mano en la configuración del repositorio. Nada se publica automáticamente.
