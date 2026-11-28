[English](../en/README.md) | **Español**

# Guía de usuario de PaperLoop

Esta guía describe la app en la Fase 05. Todo se guarda en tu navegador, en este dispositivo. No se envía nada a un servidor ni se sincroniza con otros dispositivos.

## Espacios de trabajo de inventario

1. Abre **Espacios de trabajo** y crea un espacio, o agrega el ejemplo con 10 cajas.
2. En **Inventario**, agrega artículos. Los cambios de stock requieren un motivo, y cada cambio crea una nueva revisión que puedes consultar en **Historial**.
3. Los espacios archivados son de solo lectura. Solo se pueden eliminar espacios archivados, y la eliminación no se puede deshacer.

## Documentos físicos (ramas)

Un documento es una copia de parte del inventario, tomada de una revisión. Las personas trabajan en el papel; tú escaneas o cargas a mano lo que vuelve.

1. En **Documentos**, elige **Nuevo documento**, selecciona los artículos (en una página imprimible caben hasta 8) y el idioma del documento. El documento conserva los valores de esa revisión, aunque el inventario cambie después.
2. Abre el documento y elige **Descargar PDF**. Imprímelo a tamaño real (100 %) en papel A4; el blanco y negro es suficiente. Cada copia impresa tiene su propio código QR, así que dos documentos de la misma revisión nunca se confunden.
3. En el papel, las personas rellenan **un círculo por fila** con bolígrafo oscuro. Las filas son centenas, decenas y unidades: para 7, solo el 7 de la fila de unidades; para 25, el 2 en decenas y el 5 en unidades. Un campo vacío significa que no hay cambio. No hay que tapar los cuadrados negros de las esquinas ni el código QR.

## Escanear un documento devuelto

1. Abre **Escáner** (en el teléfono: **Más → Escáner**, o **Escanear el documento devuelto** en cualquier documento). Elige **Tomar foto** para usar la cámara, o **Elegir imagen** para una foto que ya tienes.
2. PaperLoop encuentra el código QR y los cuatro cuadrados de las esquinas, corrige la perspectiva y lee los círculos. Todo ocurre en este dispositivo; la foto no se guarda ni se envía a ningún sitio. Solo se conserva su huella SHA-256, para que puedas relacionarla con una foto que hayas guardado tú.
3. Revisa la pantalla: la foto muestra el contorno de la página y las marcas encontradas, cada valor indica si se **Leyó**, está **Vacío** o es **Dudoso**, y la calidad de imagen es **Buena**, **Revisa los valores** o **Mala**. Compara cada valor con el papel. Los campos dudosos (dos marcas en una fila, una marca tenue) quedan vacíos: escribe el número del papel, o 0 si no hay cambio. Las correcciones quedan registradas.
4. Elige **Enviar escaneo**. El inventario no cambia hasta que se confirma una revisión.
5. Escanear otra vez la misma página, o escanear una página que ya se cargó a mano, no cambia nada. Si una foto nueva lee valores distintos, se rechaza: revisa el papel o emite un documento nuevo.

Sin impresora ni cámara, abre el documento y elige **Transcribir el documento devuelto**: escribe solo lo que figura en el papel. Las páginas con más de 8 artículos solo se pueden transcribir.

## Revisión y conflictos

1. **Conflictos** muestra el lote de revisión: los documentos que esperan conciliarse, comparados con su revisión base y con el inventario actual.
2. Si varios documentos piden más stock del que hay, o uno pide más de lo que queda ahora, PaperLoop muestra el faltante y espera tu decisión. Asigna una cantidad a cada pedido (nunca más de lo pedido, y nunca más de lo disponible en total) o rechaza pedidos con un motivo. El stock recibido en documentos del mismo lote no cuenta hasta que se concilia.
3. Si un nombre o un mínimo se cambió de formas distintas, elige el valor que se conserva. El valor más reciente nunca gana por sí solo.
4. **Revisar y confirmar** crea una nueva revisión. Los pedidos originales, tus decisiones, los documentos de los que vienen y cada registro de escaneo (lo que se leyó, lo que confirmó una persona y la calidad de imagen) quedan en **Historial**. Si el inventario cambió mientras revisabas, PaperLoop te pide revisar primero el plan recalculado.

## Copia de seguridad antes de una actualización

PaperLoop actualiza su base de datos en el navegador cuando una versión nueva lo necesita. Si una actualización falla, los datos anteriores se conservan sin cambios. Aun así, guarda una copia antes de actualizar:

1. Abre **Espacios de trabajo**.
2. Elige **Exportar** en cada espacio que quieras conservar. Cada exportación es un archivo JSON con todo el historial y los documentos.
3. Guarda los archivos en un lugar seguro. Para restaurar, usa **Importar desde un archivo** en cualquier navegador. Los espacios existentes nunca se reemplazan; un archivo que ya existe se puede importar como copia.

## Idioma y tema

**Configuración** cambia entre inglés y español, y entre los temas del sistema, claro y oscuro. Cambiar el idioma nunca modifica tus datos ni tus documentos.

Las instrucciones de instalación para desarrolladores están en el [README](../../README.es.md).
