# Exportador AutoCAD

Carga `Exportar_stl.lsp` con **APPLOAD**.

| Uso | Layer de ejemplo | Comando | Archivo generado |
| --- | --- | --- | --- |
| Proyecto completo | `Proy_Diseno_General_Rampa` | `EXPORTGENERAL` | `Proy_Diseno_General.json` |
| Avance semanal del mes | `Proy_Diseno_Semanal_Rampa` | `EXPORTSEMANAL` | `Proy_Diseno_Semanal.json` |

También se aceptan los layers base `Proy_Diseno_General` y `Proy_Diseno_Semanal`, sin sufijo. Los prefijos antiguos ya no se detectan: renombra los layers del DWG.

## Métodos CR y BL

`asignar xdata.lsp` ofrece `CR` (corte y relleno) y `BL` (barrenación larga) en lugar de `TU`. La clasificación `D/P/T` se conserva como dato independiente. El campo 6 de `LINE_XDATA_FIJOS` mantiene el ángulo de echado, medido desde la horizontal, con signo positivo a la derecha y negativo a la izquierda respecto al sentido original de la línea. Para los demás tipos, ese campo conserva su significado anterior de densidad.

El exportador añade `echado` al JSON de CR/BL, valida su presencia y rango -90° a 90°, y convierte el tipo histórico `TU` a `CR` al exportar, sin modificar los Xdata del dibujo. Un JSON antiguo de TU sin echado debe exportarse de nuevo. El visor usa el paralelogramo inclinado en lugar del perfil de túnel, conservando la línea en el centro del piso y las dimensiones originales. Se mantiene también la convención del Lisp existente para los ángulos límite: desplazamiento nulo con |echado| ≤ 0.01° o ≥ 89.99°.

Este cambio incorpora tipos y echado; la vinculación y animación de un volumen BL entre las líneas compañeras `_A` y `_B` es una ampliación independiente y todavía no está implementada. Exportarlas como BL conserva su información, pero no las fusiona como un rebaje único.

`EXPORTSTL` ofrece **Todo / General / Semanal**. General y Semanal solo exportan sus líneas, sin regenerar STL. Todo incluye sólidos, superficie y ambos grupos de líneas. `EXPORTPROY` y `EXPORTPLAN` siguen funcionando como alias de General y Semanal.

Sube los JSON a la carpeta de la mina. Para conservar un mes anterior, guarda su copia como `Proy_Diseno_Semanal_AAAA-MM.json`. El Excel mensual conserva el nombre `plan_mensual_AAAA-MM.xlsx`; el anual, `plan_anual_AAAA.xlsx`.

Los proyectos generales conservan la línea completa y su inicio original. Las líneas semanales comienzan donde debe arrancar el avance del mes. Ambas requieren 3DPOLY abiertas y Xdata `LINE_XDATA_FIJOS`, con nombre de obra, ancho y alto válidos. El exportador conserva el JSON anterior si detecta errores o no encuentra líneas del grupo.

## Errores de exportación

Cada entidad inválida muestra su layer, handle, nombre si existe y todas las causas detectadas: tipo de objeto, polilínea cerrada, Xdata ausente, nombre vacío/duplicado, ancho o alto faltante o no positivo, pocos vértices, longitud nula o extremos coincidentes. Un duplicado indica el handle de la otra entidad. Las curvas que no sean 3DPOLY también se diagnostican en estos layers, en lugar de ignorarse.

Después de una exportación fallida, ejecuta **EXPORTERRORES** para seleccionar las entidades señaladas en el último intento. Corrige sus datos o geometría y vuelve a exportar. El conjunto se renueva en cada exportación; no modifica el dibujo. Si hay un error, se conserva el JSON anterior.

Validado con `tests/exporter-diagnostics.lsp` en AutoCAD Core Console 2027, en un dibujo y perfil aislados: 15 entidades inválidas, errores simultáneos, selección de entidades, preservación del JSON anterior y exportación válida posterior. La prueba crea entidades de ensayo: debe ejecutarse únicamente en un dibujo vacío de pruebas.
