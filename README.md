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
