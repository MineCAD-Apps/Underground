# Editor BL: zona de evaluación y secciones

## Entrada y delimitación

Desde Herramientas del visor general, pulsa **Editor BL · Zona de evaluación**.
La mina actual y su azimuth longitudinal se conservan. La geología participa
aunque esté oculta en el árbol del visor. Puedes cambiar de mina dentro del
editor; ese cambio también carga la mina en el visor general.

1. Captura mina, nivel y nombre del rebaje.
2. En planta, dibuja un polígono XY o edita el rectángulo inicial. En longitudinal,
   dibuja otro polígono de distancia/Z. Ambos admiten entrantes, pero no cruces,
   bordes superpuestos ni vértices consecutivos repetidos (3 a 128 vértices).
3. Arrastra los vértices o selecciona un número y captura sus coordenadas. Puedes
   insertar un vértice en el punto medio de la siguiente arista o quitarlo.
4. Usa la rueda para acercar y el botón central o Mayús + arrastrar para panear.
5. Si cambias el azimuth, previsualiza y aplica o cancela. El polígono longitudinal
   gira alrededor del origen E/N indicado, conservando sus distancias y cotas.
6. Pulsa **Revisar geometría detectada**. Revisa las casillas de Obra minera y
   Geología; **Resaltar** permite identificar el modelo sobre las dos vistas.
   Asigna **Nivel inferior**, **Nivel superior** (opcional), **Veta** o **Contexto**.
   Si un STL agrupa ambas obras, utiliza **Nivel inferior y superior**.
7. Confirma la selección y guarda el rebaje.

El contexto completo aparece tenue. Tras revisar, las porciones que intersectan
ambos polígonos aparecen resaltadas. El recorte usa todos los triángulos; el
dibujo del contexto puede muestrear mallas grandes para mantener la interacción.
El cálculo se ejecuta en un worker y se cancela al modificar la delimitación.

## Coordenadas, fuentes y alcance geométrico

La región es la intersección de dos prismas: el polígono XY extruido verticalmente
y el polígono longitudinal extruido perpendicularmente a su azimuth. Se recortan
triángulos que atraviesan los límites aunque ninguno de sus vértices esté dentro.
La triangulación de polígonos con entrantes permite zonas no convexas.

Las coordenadas guardadas son CAD, en metros. La distancia longitudinal es:

    s = (E - E0) sin(azimuth) + (N - N0) cos(azimuth)

El origen E0/N0 es fijo para cada zona. La rotación de la cámara y el centrado
visual de la mina no modifican las coordenadas del diseño. El recorte usa números
de doble precisión sobre las coordenadas disponibles; no recupera la precisión
que se haya perdido en los STL o su lectura original.

La selección detecta **superficies**, no certifica pertenencia al interior de
sólidos. Si una malla envuelve toda la zona sin que ninguna de sus caras la cruce,
no aparecerá como superficie detectada. Las copias recortadas no tienen tapas
artificiales y no sirven todavía para descontar vacíos ni informar volúmenes de
mineral. Los STL originales no se modifican.

## Guardado, recuperación y visor general

**Guardar rebaje** conserva los polígonos, orientación, origen, identificación y
selección de modelos en la biblioteca local de este navegador. También muestra
las copias recortadas seleccionadas bajo **Diseños BL · zona de evaluación** en el
visor general. Cada copia tiene su propia casilla. Esta previsualización contiene
el último rebaje guardado y se limpia al cambiar de mina; los rebajes permanecen
en la biblioteca para recuperarlos desde el editor.

**Exportar zona JSON** permite respaldar y trasladar la configuración; no incluye
las mallas. Importar requiere que la mina esté disponible en este visor. Al abrir
un rebaje, se recuperan las fuentes y se recalcula el recorte. Es necesario revisar
otra vez las casillas antes de volver a guardar o exportar. Se comparan huellas
SHA-256 de la geometría para advertir cambios en las fuentes.

No hay sincronización entre equipos. Borrar los datos del navegador elimina la
biblioteca local; conserva respaldos JSON.

## Secciones, contornos de diseño y PDF

Después de confirmar la geometría, **Secciones y contornos / PDF** permite crear
una serie de planos transversales, perpendiculares al azimuth longitudinal. Captura
inicio, fin y separación en metros desde el origen longitudinal (máximo 200
secciones). El fin se incluye solo cuando coincide con un paso de la serie.

Los contornos se calculan contra las copias recortadas seleccionadas. Las caras
coplanares no tienen una intersección única y se omiten. Son segmentos de
superficies: no se presupone que formen contornos cerrados.

Puedes exportar la sección actual o todas las secciones como PDF vectorial A4
horizontal. Cada hoja incluye identificación, estación, posición del plano,
azimuth, elevaciones, escala numérica y gráfica y referencia de la zona.
La escala indicada corresponde a impresión al 100%, sin ajuste al papel.
La configuración de la serie se conserva al guardar nuevamente el rebaje.

En cada sección puedes definir el **contorno del rebaje**:

1. Dibuja sus vértices sobre las referencias y pulsa **Cerrar dibujo**.
2. Ajusta los vértices por arrastre o captura T (distancia transversal) y Z.
   La rueda permite acercar y Mayús + arrastrar o el botón central desplazan
   la vista. El ajuste a referencias cercanas es opcional.
3. Si la veta tiene un contorno cerrado, puedes copiarlo como borrador. El
   programa no cierra huecos de la fuente ni deduce piso y techo automáticamente.
4. **Guardar contorno** lo aplica al borrador del rebaje. **Copiar sección anterior**
   permite partir del contorno definido en una estación anterior.
5. Define al menos dos secciones con el mismo número de vértices. Haz corresponder
   el vértice 1 y el orden de los lados; puedes usar **Hacer vértice 1** para ajustar
   el inicio de cada contorno. La orientación horaria se normaliza manteniendo ese
   primer vértice; no se redistribuyen ni se agregan vértices automáticamente.
6. **Revisar envolvente** comprueba las referencias, correspondencia y caras.
7. Al volver al editor, pulsa **Guardar rebaje**. La envolvente se muestra en azul
   junto con las copias de referencia en el visor general. También se puede
   exportar mediante **Exportar envolvente STL**, en coordenadas CAD (ASCII).

Los contornos guardados se incluyen en los PDF en azul y con vértices numerados.
La lista de secciones conserva las estaciones que tengan contornos guardados,
aunque posteriormente configures una serie distinta, para evitar contornos ocultos
en la envolvente.

Si cambian los polígonos, azimuth, selección, funciones o geometrías de origen,
los contornos permanecen como borrador pero la envolvente queda bloqueada. Revisa
las secciones y utiliza **Confirmar revisión de referencias** antes de exportarla.
También se bloquean los PDF con contornos basados en referencias sin confirmar.
Los JSON antiguos, sin funciones ni contornos, siguen siendo compatibles.

La envolvente une los vértices equivalentes y cierra sus extremos. Se revisan
contornos simples, caras degeneradas/cruzadas y que las superficies permanezcan
dentro de la zona. Es una geometría de diseño definida por el usuario: no realiza
la intersección booleana con la veta ni descuenta labores o vacíos. No se informa
volumen de mineral ni tonelaje a partir de esta envolvente.

## Conexión con Barrenación y voladuras

Después de generar las secciones, **Exportar a Voladuras** produce una base JSON
que se abre mediante **Importar JSON** en el módulo de Barrenación y voladuras
existente. Incluye las mallas recortadas, los planos de sección y los contornos
definidos. La base utiliza un marco local y conserva su transformación a CAD.

En Voladuras puedes orientar/desplazar los cortes vacíos, resaltar las intersecciones,
medir el echado aparente de la veta en cada plano y dibujar collar/fondo de barrenos.
La medición se realiza con dos puntos de una misma traza de veta; no se deduce el
echado geológico verdadero. Sus coordenadas y orientación se conservan con el diseño.

El módulo permite PDF individual o de todas las secciones, con contornos, mediciones
y tabla de collar/fondo CAD. **Devolver barrenos al visor BL** genera otro JSON.
Usa **Importar barrenos de Voladuras** en este editor y **Guardar rebaje** para que
aparezcan como una capa independiente en el visor general. La importación comprueba
zona, referencias geométricas y pertenencia de los barrenos a sus planos.

Si cambian las referencias del rebaje, la barrenación anterior se conserva en el
borrador pero no se muestra como vigente. Vuelve a trabajar desde una base actualizada.

## Verificación

- `node tests/bl-zone.test.mjs`: geometría, polígonos cóncavos, límites inclinados,
  triángulos que cruzan la selección, coordenadas CAD, secciones y validación JSON.
- `node tests/bl-zone.cjs`: flujo del visor con los STL reales de Unificación,
  edición, detección, selección, biblioteca y exportaciones. Utiliza las variables
  `MINECAD_PLAYWRIGHT_MODULE` y `MINECAD_CHROMIUM_EXECUTABLE` si Playwright y Chromium
  se encuentran fuera del proyecto.
- `node tests/bl-rebaje.test.mjs`: roles, transformación CAD reversible, cierre y
  orientación de una envolvente conocida, correspondencia entre vértices, límites,
  fuentes obsoletas, contornos de veta y exportación STL.
- `node tests/bl-rebaje.cjs`: dibujo, copia y persistencia de contornos, asignación
  de niveles/veta, PDF, STL, recuperación y revisión de referencias en navegador.

El editor necesita servirse por HTTP/HTTPS, igual que el visor existente. Los
archivos nuevos están incluidos en el precache del service worker v73.
