# Visor-mina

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
