# Información adicional desde DXF

En la columna izquierda abre **Información adicional → Importar DXF**. Selecciona uno o varios archivos DXF de texto (ASCII). Sus objetos se añaden a la mina activa y aparecen agrupados por archivo y layer.

La configuración es fija: **coordenadas WCS compartidas con la mina y una unidad igual a un metro**. No se reescala a partir de `$INSUNITS`, no se traslada por `$INSBASE`, no se reproyecta y no hay selector de unidades. Se aplica el mismo cambio de ejes CAD/Three.js y el mismo origen local del visor, restando coordenadas en doble precisión antes de construir los arreglos gráficos Float32. Importar tampoco cambia el encuadre; **Encuadrar todo** permite ajustar la vista si hace falta.

## Controles

- Mostrar u ocultar todos los DXF, cada archivo o cada layer.
- Cambiar el color y la opacidad de cada layer. Al cargar se respetan los colores DXF, incluido ByLayer.
- Desactivar **Rellenar áreas** para ver únicamente los contornos de las polilíneas cerradas y sombreados; las mallas conservan su visibilidad.
- Retirar un archivo y liberar su geometría.

Los archivos se leen localmente en un proceso de segundo plano. **No se suben al repositorio ni a un servicio**, y no se guardan en el dispositivo o en el MCD. Se mantienen en memoria durante la sesión, separados por mina: al cambiar de mina se ocultan y al regresar se restauran. Recargar o cerrar la página los retira.

## Entidades representadas

| Entidades | Representación |
| --- | --- |
| LINE, LWPOLYLINE y POLYLINE 2D/3D simples | Líneas, elevación y tramos curvos mediante bulges |
| Polilíneas cerradas planas | Contorno y área semitransparente |
| ARC, CIRCLE y ELLIPSE | Curvas discretizadas con tolerancia objetivo de 0.02 m, con límite de segmentos |
| 3DFACE y SOLID 2D | Caras trianguladas |
| MESH y POLYLINE de tipo polyface/malla regular | Mallas trianguladas; MESH utiliza el nivel base 0 |
| INSERT/BLOCK | Inserciones, giros, escalas internas del bloque, punto base, matrices y bloques anidados |
| HATCH con límites de polilínea | Contorno y relleno con huecos e islas |

Los sistemas OCS de las entidades se transforman a WCS; las coordenadas de la mina no se cambian. Los objetos de espacio papel no se incorporan.

Los `3DSOLID` no se interpretan como mallas automáticamente: conviértelos previamente a MESH o utiliza nuestro exportador MCD. Textos, cotas, splines y sombreados con límites de arcos/splines no están incluidos en esta versión. Los tipos no compatibles, bloques faltantes/recursivos y errores de entidades aparecen como avisos dentro del archivo importado; si no hay geometría compatible, se muestra un error sin sustituir la mina ni los DXF anteriores. Un contorno no plano conserva sus líneas y avisa de que no se rellenó.

Los bloques situados en layers apagados o congelados no se expanden. Los layers normales apagados se cargan con su visibilidad desactivada y pueden encenderse desde el listado.

Las caras y las líneas participan en el clipping del visor y se incorporan a la preparación de impresión/PDF. En el plano, las mallas y áreas utilizan la representación de contornos del visor de impresión; las líneas conservan sus segmentos independientes, sin unir objetos separados. Las caras importadas permiten elegir puntos y medir mediante las herramientas existentes.

Se admiten archivos de hasta 30 MB, un máximo de 3 millones de vértices gráficos por archivo (6 millones entre los DXF de la sesión), 100 000 entidades/inserciones expandidas, 1000 layers y 2048 grupos de color. Las importaciones que exceden los límites o el tiempo de proceso se detienen conservando lo que ya estaba cargado.

## Dependencias y pruebas

Se incluye localmente `dxf-parser` 1.1.2, con licencia MIT, junto con su licencia y la de `loglevel`. No se requieren librerías CDN, DWG, conversores ni un servidor de subida.

Validación: pruebas de WCS/escala fija incluso con `$INSUNITS` distinto, precisión milimétrica, colores, elevación POLYLINE, OCS, bulges, bloques y matrices, elipses, MESH y áreas HATCH con huecos. Además, se genera un DXF nativo con AutoCAD Core Console en un dibujo aislado y se prueba la importación real en navegador, los controles, el cambio de mina y el PDF.
