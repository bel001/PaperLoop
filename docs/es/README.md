[English](../en/README.md) | **Español**

# Guía de usuario de PaperLoop

Esta guía describe la app en la Fase 04. Todo se guarda en tu navegador, en este dispositivo. No se envía nada a un servidor ni se sincroniza con otros dispositivos.

## Espacios de trabajo de inventario

1. Abre **Espacios de trabajo** y crea un espacio, o agrega el ejemplo con 10 cajas.
2. En **Inventario**, agrega artículos. Los cambios de stock requieren un motivo, y cada cambio crea una nueva revisión que puedes consultar en **Historial**.
3. Los espacios archivados son de solo lectura. Solo se pueden eliminar espacios archivados, y la eliminación no se puede deshacer.

## Documentos físicos (ramas)

Un documento es una copia de parte del inventario, tomada de una revisión. Las personas trabajan en el papel; tú cargas lo que vuelve.

1. En **Documentos**, elige **Nuevo documento**, selecciona los artículos y el idioma del documento. El documento conserva los valores de esa revisión, aunque el inventario cambie después.
2. Entrega el papel a quien hará el trabajo. Escribe en él el ID del documento. La impresión y los códigos QR llegan en la Fase 05.
3. Cuando el papel vuelve, escribe su ID en **Documento devuelto** (o abre el documento) y elige **Transcribir**. Completa solo lo que está escrito: retiros, stock recibido y correcciones de un nombre o un mínimo. Es una transcripción manual. No se escanea nada.
4. Enviar el mismo contenido otra vez no cambia nada. Un contenido distinto para el mismo documento se rechaza, así que revisa la transcripción antes de enviarla. Un documento enviado no se puede corregir; en ese caso, emite un documento nuevo.

## Revisión y conflictos

1. **Conflictos** muestra el lote de revisión: los documentos que esperan conciliarse, comparados con su revisión base y con el inventario actual.
2. Si varios documentos piden más stock del que hay, o uno pide más de lo que queda ahora, PaperLoop muestra el faltante y espera tu decisión. Asigna una cantidad a cada pedido (nunca más de lo pedido, y nunca más de lo disponible en total) o rechaza pedidos con un motivo. El stock recibido en documentos del mismo lote no cuenta hasta que se concilia.
3. Si un nombre o un mínimo se cambió de formas distintas, elige el valor que se conserva. El valor más reciente nunca gana por sí solo.
4. **Revisar y confirmar** crea una nueva revisión. Los pedidos originales, tus decisiones y los documentos de los que vienen quedan en **Historial**. Si el inventario cambió mientras revisabas, PaperLoop te pide revisar primero el plan recalculado.

## Copia de seguridad antes de una actualización

PaperLoop actualiza su base de datos en el navegador cuando una versión nueva lo necesita. Si una actualización falla, los datos anteriores se conservan sin cambios. Aun así, guarda una copia antes de actualizar:

1. Abre **Espacios de trabajo**.
2. Elige **Exportar** en cada espacio que quieras conservar. Cada exportación es un archivo JSON con todo el historial y los documentos.
3. Guarda los archivos en un lugar seguro. Para restaurar, usa **Importar desde un archivo** en cualquier navegador. Los espacios existentes nunca se reemplazan; un archivo que ya existe se puede importar como copia.

## Idioma y tema

**Configuración** cambia entre inglés y español, y entre los temas del sistema, claro y oscuro. Cambiar el idioma nunca modifica tus datos ni tus documentos.

Las instrucciones de instalación para desarrolladores están en el [README](../../README.es.md).
