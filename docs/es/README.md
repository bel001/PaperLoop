[English](../en/README.md) | **Español**

# Guía de usuario de PaperLoop

Esta guía describe la app en la Fase 06. Todo se guarda en tu navegador, en este dispositivo. No se envía nada a un servidor ni se sincroniza con otros dispositivos.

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

## Usar PaperLoop sin conexión

1. Abre PaperLoop una vez con conexión. La app guarda sus propios archivos en el navegador. El estado, al pie del menú lateral (en el teléfono: **Más**), dice **Listo para usar sin conexión** cuando todos los archivos están guardados. La primera visita siempre necesita conexión.
2. Después, PaperLoop se abre y funciona sin conexión, incluidos los PDF, el escáner, la revisión, la exportación y la importación. Una línea arriba dice **Sin conexión. Tus datos están en este dispositivo.** No hay nada pendiente de enviar, porque nunca se envía nada.
3. Para instalarla como una app, usa **Instalar** o **Agregar a la pantalla de inicio** de tu navegador. El uso sin conexión necesita una dirección segura (HTTPS, o `localhost` para desarrolladores).
4. **Configuración → Uso sin conexión** muestra la conexión según la informa el navegador, si están guardados todos los archivos para usar sin conexión, la versión, las actualizaciones y si el navegador aceptó conservar tus datos. Si faltan archivos, **Reparar archivos sin conexión** los recupera mientras tienes conexión.

### Actualizaciones

Una versión nueva se descarga en segundo plano y se ofrece con **Hay una versión nueva lista** y **Actualizar ahora**. Una pestaña abierta solo se recarga cuando tú lo eliges. **Actualizar ahora** está desactivado cuando esta pestaña u otra que responde informa de trabajo sin terminar: una ventana abierta, un escaneo pendiente o una transcripción con texto escrito. Termina el trabajo en todas las pestañas primero: una pestaña suspendida puede no responder a tiempo. Solo se recarga la pestaña donde eliges **Actualizar ahora**. Las demás muestran **PaperLoop se actualizó en otra pestaña**; una función antigua todavía no cargada puede necesitar una recarga manual. Algunos navegadores no pueden revisar las otras pestañas y te piden confirmar que no tengan trabajo pendiente. La versión en espera también puede activarse automáticamente después de cerrar todas las pestañas de PaperLoop.

### Conservar tus datos

Después de crear o importar tu primer espacio de trabajo, PaperLoop le pide una vez al navegador que conserve sus datos. Aun así, los navegadores pueden borrar los datos guardados de un sitio, por ejemplo cuando falta espacio, cuando borras los datos del sitio o, en algunos teléfonos, tras mucho tiempo sin usarlo. **Exportar** es tu copia de seguridad.

## Cronología del documento

Cada página de documento tiene una **Cronología**: cuándo se creó y a partir de qué revisión, cuándo se recibió (escaneado o transcrito, con el origen y la calidad de la imagen del escaneo) y en qué revisión se concilió o se rechazó, o cuándo se canceló. Se construye solo con lo que este dispositivo registró. Añadir al lote de revisión, las decisiones individuales de la revisión y los escaneos descartados o duplicados no se registran, y PaperLoop no registra quién hizo cada paso.

## Copia de seguridad antes de una actualización

PaperLoop actualiza su base de datos en el navegador cuando una versión nueva lo necesita. Si una actualización falla, los datos anteriores se conservan sin cambios. Aun así, guarda una copia antes de actualizar:

1. Abre **Espacios de trabajo**.
2. Elige **Exportar** en cada espacio que quieras conservar. Cada exportación es un archivo JSON con todo el historial y los documentos.
3. Guarda los archivos en un lugar seguro. Para restaurar, usa **Importar desde un archivo** en cualquier navegador. Los espacios existentes nunca se reemplazan; un archivo que ya existe se puede importar como copia.

## Idioma y tema

**Configuración** cambia entre inglés y español, y entre los temas del sistema, claro y oscuro. Cambiar el idioma nunca modifica tus datos ni tus documentos.

Las instrucciones de instalación para desarrolladores están en el [README](../../README.es.md).

Para el candidato técnico desplegado, sigue el [protocolo de aceptación física y móvil](physical-acceptance.md). Las pruebas con impresora, Android, iPhone y Safari reales siguen pendientes hasta registrar resultados del propietario. La demo integrada es independiente del candidato HTTPS temprano.
