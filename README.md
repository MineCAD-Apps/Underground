# Visor-mina

[Importar información adicional desde DXF, con WCS y metros fijos](DXF_IMPORT.md).

[Editor BL: delimitación sobre geometría real, biblioteca y secciones PDF](EDITOR_BL.md).

[Proyectos completos, revisión y Gantt del Excel anual](PROYECTOS_ANUALES.md).

Plan mensual con líneas de diseño exportadas desde AutoCAD: [formato y uso](PLAN_SEMANAL.md).

## Superficie

El cuarto desplegable carga superficie.json desde la carpeta de cada mina.
Las curvas se preparan en un worker y se dibujan agrupadas por layer, con
control de visibilidad individual por layer. La carga comienza al desplegar
Superficie.

EXPORTSTL del LISP actualizado exporta las polilíneas de layers cuyo nombre
comienza por Contour, conserva sus coordenadas WCS y sus elevaciones y
genera superficie.json. Los segmentos curvos se discretizan con tolerancia
de 0.02 unidades de dibujo. Los tramos rectos conservan sus vértices.

Ejemplo de formato:

    {
      "version": 1,
      "capas": [{
        "nombre": "Contour_Principal",
        "curvas": [{
          "cerrada": false,
          "vertices": [[425000, 2959000, 1900], [425010, 2959010, 1900]]
        }]
      }]
    }

models.json puede incluir "superficie": "superficie.json". El visor
también busca ese nombre por defecto. Para añadir únicamente curvas a una
mina que ya tiene modelos, sube el archivo superficie.json a su carpeta.

## Secciones

El panel derecho permite crear secciones transversales por azimuth y punto,
o bancos por elevación Z en las coordenadas originales de AutoCAD. Los
límites frontal/posterior (superior/inferior en banco) son independientes.

«Resaltar contornos del corte» dibuja la intersección de cada sólido con
los límites activos, con su propio color y un grosor de 1 píxel. Se
mantiene visible incluso con espesores pequeños o nulos. El resaltado se
puede desactivar y respeta la visibilidad de los sólidos.

El paso de desplazamiento se indica en metros. En transversal, Avanzar
mueve el plano hacia la derecha del azimuth y Retroceder hacia la izquierda,
conservando planos paralelos y el mismo espesor. En banco, Subir/Bajar cambia
la cota Z. La geometría de los contornos se recalcula al cambiar el corte
o los sólidos visibles, y acompaña los giros del modelo sin recalcularse.

Mantener presionado Avanzar/Retroceder o Subir/Bajar repite el paso cada
100 ms, tras una espera inicial de 350 ms. Al soltar, cancelar el gesto,
cambiar de sección o salir de la ventana se detiene el movimiento.


## Vistas divididas e impresión (v24)

Cada carga de mina inicia con su azimuth: Santa María 90° y Unificación
345°. La planta se gira para que ese rumbo quede horizontal, conservando
el norte real. Se respeta la conversión CAD Z-arriba → Three.js Y-arriba.

Al activar Secciones se divide el área del visor de izquierda a derecha:

- Transversal: planta de referencia con el azimuth de la mina a la izquierda,
  con una línea amarilla donde pasa el plano; sección recortada a la derecha.
- Banco: longitudinal de referencia a la izquierda, con la línea de cota del
  corte; vista del banco a la derecha.

La referencia muestra la mina completa sin clipping y permite panear/acercar
con mouse o dos dedos. Doble clic encuadra la referencia. Se puede seleccionar
el punto de una transversal en la referencia. El panel conserva los límites
frontal/posterior independientes y avance/retroceso continuo. La cámara del
corte queda fija de frente; arrastrar panea. Al desactivar el corte se vuelve
al visor de una sola pantalla. Los botones Planta/Longitudinal/Perspectiva
salen del corte para mostrar la vista completa.

«Preparar impresión» abre un espacio independiente con longitudinal arriba y
planta abajo. Usa las geometrías que ya cargó el visor, sin descargar otra vez
los STL. Conserva la visibilidad de los objetos y las curvas de superficie
cargadas. Ofrece zoom extent, alineación de escala/coordenadas entre vistas,
azimuth, coordenadas X/Y y cotas Z con separaciones independientes, fondo,
blanco y negro, Datos, Leyenda y Exportar PDF. No incluye
ningún botón o comando de AutoCAD. «Volver al visor» cierra esta pantalla.
Los cambios del dibujo o del libro no se publican ni se guardan en GitHub.

El **Plan de producción** se controla desde el árbol izquierdo: año, mes,
Mostrar plan y Mostrar fechas. Los XLSX y JSON se leen únicamente del repositorio.
Los años y meses con avance se detectan con el nombre del Excel y sus hojas;
no hay que modificar el formato. Los controles también actualizan la impresión.
Consulta [formato de archivos y planes históricos](PLAN_SEMANAL.md).

Se valida la correspondencia por nombre, longitud disponible, nombres repetidos
y dimensiones. Los avances se representan como volúmenes 3D de colores semanales;
las fechas pueden mostrarse verticales y los círculos numerados de las obras se
reservan para planta e impresión. Las leyendas semanales mantienen las fechas
reales del Excel. El visor no requiere una sesión de AutoCAD ni Excel instalado.

El PDF admite Carta, Tabloide, A3 y ArchD de 90 × 60 cm, una vista por hoja o
ambas vistas. Mosaico produce exactamente cuatro Carta horizontales (2 × 2)
con marcas de corte. Imprime al 100% para ensamblar y respetar la escala del
cuadro. Blanco y negro emplea trazos negros y distintos patrones semanales.
Los trazos, patrones en blanco y negro, retículas y textos son vectoriales;
las siluetas y volúmenes a color se capturan con suavizado para imprimir. Las bibliotecas se
incluyen localmente con sus licencias.

### Verificación

`npm test` comprueba los azimuths, planos de referencia y transferencia de
coordenadas sin doble giro. `npm run test:browser` usa Playwright/Chromium,
servidor temporal 127.0.0.1, y geometría de prueba. Define MINECAD_TEST_EXCEL
con el libro flexible de referencia. Opcionalmente MINECAD_TEST_ANNUAL prueba
el libro anterior; MINECAD_TEST_REAL=1 usa los STL reales. Se pueden indicar
MINECAD_PLAYWRIGHT_MODULE y MINECAD_CHROMIUM_EXECUTABLE si las dependencias
están instaladas en otra carpeta. Las capturas y PDFs de prueba se ignoran en
Git y no forman parte de la entrega. No se modifican los libros de entrada.


## Navegación y selección en planta (v25)

Se retiran los campos visibles X/Y del panel de secciones. Usa «Seleccionar
punto en la planta» y haz clic en la ventana izquierda para colocar el plano
de corte. Acepta puntos libres de esa planta, aunque no caigan sobre un
sólido; conserva la cota de referencia. Los clics de la ventana derecha no
seleccionan ese punto. Durante la selección se mantiene visible el corte.
Las distancias frontal y posterior inician en 0.1 m para cada mina.

La rueda acerca/aleja hacia el puntero, conservando el punto de la vista bajo
su posición. Se aplica al visor normal, planta/longitudinal de referencia,
corte derecho y vistas de preparación de impresión. En perspectiva la
referencia del zoom es el plano que pasa por el centro actual de la vista.
En dos dedos se usa su punto medio como ancla y se conserva el paneo.

Pruebas: invarianza de proyección en cámaras ortográficas/perspectiva,
viewport desplazado, selección libre solo en planta, espesor inicial,
coordenadas idénticas antes/después del zoom y regresión de impresión/PDF.

## Etiquetas de servicios

Las etiquetas de bombeo e instalación eléctrica se separan de su inserción
mediante una guía. Arrástralas con mouse o dedo; el navegador recuerda sus
desplazamientos por mina y servicio. «Restablecer etiquetas» devuelve las
posiciones automáticas. Las etiquetas de acarreo también se pueden mover.

Pruebas: `node tests/utility-label-layout.test.mjs` y
`node tests/utility-labels.cjs` (Playwright, PC y celular).

## Visor del dashboard operativo

El dashboard reutiliza este motor con `?dashboard=1&zone=Santa-María` o
`zone=Unificacion`. El modo embebido carga topografía, proyectos y su plan
anual; omite geología, superficie y servicios. El botón izquierdo panea y
la rueda acerca hacia el puntero. Al regresar al ejecutivo se suspende el
renderizado del marco. Los mensajes validan origen, ventana y sesión.

«Configurar vista» es temporal y también está en el visor completo.
Permite girar, panear y guardar por mina el encuadre Isométrico, que es la vista predeterminada. Planta y Longitudinal usan el azimuth de cada mina y ajustan toda la geometría al espacio disponible.
El centro se guarda en WCS, con altura visible, orientación y azimuth,
para conservar la ubicación al cambiar el tamaño del segmento. Los ajustes
se guardan en el navegador y se pueden exportar como `dashboard-views.json`.
Para compartir los encuadres con todos, reemplaza ese archivo en la raíz
del repositorio y publica. Guardar en el navegador no publica en GitHub.

El plan reutiliza la geometría continua y los eventos del escenario anual.
El avance real recibido del tablero tiene una representación independiente;
no sustituye ni recalcula el plan. Los equipos son referencias simbólicas
de la obra reportada, sin posicionamiento en tiempo real. Las líneas y
mediciones no vinculadas se identifican en el tablero.

En Seccionar → Banco, «Seleccionar punto» toma únicamente la cota Z
del objeto pulsado en la referencia longitudinal izquierda; un clic vacío
no cambia la sección. Bajar/Subir desplazan esa cota por el paso indicado,
sin modificar XY ni el espesor. Mantener pulsado repite el desplazamiento;
estos botones también permiten abandonar una selección de punto pendiente.

Planta y Longitudinal incluyen encuadre automático de las capas visibles,
según su proyección, azimuth y proporción del área del visor, con un margen
del 12 %. Volver a pulsar cualquiera de estos botones restaura ese encuadre.
