# Exportador AutoCAD

**Flujo actual MESH → JSON → MCD:** carga [MCDJSON.lsp](./MCDJSON.lsp). Este [exportador unificado](./EXPORTADOR_UNIFICADO.md) incluye obra minera, geología, proyectos generales y diseños semanales por mes en un solo archivo. La sección siguiente documenta el exportador STL anterior.

Carga `Exportar_stl.lsp` con **APPLOAD**.

Para agrupar diseños por mes, consulta [Planes mensuales](./PLANES_MENSUALES.md). Para convertir el Excel mensual a MCD, usa [MineCAD Encoder](./MineCAD_Encoder_Local.html) y sus [instrucciones](./ENCODER_PLAN_MENSUAL.md).

| Uso | Layer de ejemplo | Comando | Archivo generado |
| --- | --- | --- | --- |
| Proyecto completo | `Proy_Diseno_General_Rampa` | `EXPORTGENERAL` | `Proy_Diseno_General.json` |
| Avance semanal del mes | `Proy_Diseno_Semanal_Rampa` | `EXPORTSEMANAL` | `Proy_Diseno_Semanal.json` |

También se aceptan los layers base `Proy_Diseno_General` y `Proy_Diseno_Semanal`, sin sufijo. Los prefijos antiguos ya no se detectan: renombra los layers del DWG.

## Métodos CR y BL

`asignar xdata.lsp` ofrece `CR` (corte y relleno) y `BL` (barrenación larga) en lugar de `TU`. La clasificación `D/P/T` se conserva como dato independiente. El campo 6 de `LINE_XDATA_FIJOS` mantiene el ángulo de echado, medido desde la horizontal, con signo positivo a la derecha y negativo a la izquierda respecto al sentido original de la línea. Para los demás tipos, ese campo conserva su significado anterior de densidad.

El exportador añade `echado` al JSON de CR/BL, valida su presencia y rango -90° a 90°, y convierte el tipo histórico `TU` a `CR` al exportar, sin modificar los Xdata del dibujo. Un JSON antiguo de TU sin echado debe exportarse de nuevo. Para CR, el visor usa el paralelogramo inclinado en lugar del perfil de túnel, conservando la línea en el centro del piso y las dimensiones originales. Se mantiene también la convención del Lisp existente para los ángulos límite: desplazamiento nulo con |echado| ≤ 0.01° o ≥ 89.99°.

### Rebajes BL en el plan anual

Dibuja ambos límites en sus coordenadas reales, en un layer `Proy_Diseno_General_…`, y asigna tipo BL:

- `Rebaje BL 1750-410_A`: límite inferior.
- `Rebaje BL 1750-410_B`: límite superior.

En el Excel usa una sola obra: `Rebaje BL 1750-410`, sin sufijo. Si se proporciona `idObra` en el JSON, debe ser el mismo ID del Excel para ambas compañeras. Los anchos y la clasificación D/P/T deben coincidir. El echado y el alto de Xdata se conservan como referencia; **la forma, inclinación y altura del rebaje se obtienen de ambas líneas**, sin aplicar otro desplazamiento por echado.

No requieren igual cantidad de vértices. El visor interpola ambas por su longitud relativa, conservando las posiciones originales, y corrige en memoria el sentido de B si sus extremos están invertidos. B debe quedar por encima de A a lo largo del rebaje. La revisión muestra compañeras faltantes, sufijos ausentes, duplicados, anchos/clasificaciones distintos y límites incompatibles, sin dibujar un volumen provisional incorrecto.

El rebaje aparece una sola vez en Proyectos, revisión y Gantt. La animación progresa de A hacia B con la cantidad acumulada del Excel dividida entre su cantidad total. Para el escenario guardado, el total se toma de la cantidad de la obra; en Programa se usa la columna opcional `Cantidad`. Si el formato no proporciona un total, se usa la suma programada de esa obra. Se conservan las pausas y precedencias del calendario publicado. Las toneladas se leen por separado de los metros; no se convierten mediante densidad ni se calcula una reserva a partir de la geometría.

Esta vinculación corresponde a los proyectos generales y su animación anual. El formato flexible mensual de metros conserva su funcionamiento actual.

`EXPORTSTL` ofrece **Todo / General / Semanal**. General y Semanal solo exportan sus líneas, sin regenerar STL. Todo incluye sólidos, superficie y ambos grupos de líneas. `EXPORTPROY` y `EXPORTPLAN` siguen funcionando como alias de General y Semanal.

Sube los JSON a la carpeta de la mina. Para conservar un mes anterior, guarda su copia como `Proy_Diseno_Semanal_AAAA-MM.json`. El Excel mensual conserva el nombre `plan_mensual_AAAA-MM.xlsx`; el anual, `plan_anual_AAAA.xlsx`.

Los proyectos generales conservan la línea completa y su inicio original. Las líneas semanales comienzan donde debe arrancar el avance del mes. Ambas requieren 3DPOLY abiertas y Xdata `LINE_XDATA_FIJOS`, con nombre de obra, ancho y alto válidos. El exportador conserva el JSON anterior si detecta errores o no encuentra líneas del grupo.

## Errores de exportación

Cada entidad inválida muestra su layer, handle, nombre si existe y todas las causas detectadas: tipo de objeto, polilínea cerrada, Xdata ausente, nombre vacío/duplicado, ancho o alto faltante o no positivo, pocos vértices, longitud nula o extremos coincidentes. Un duplicado indica el handle de la otra entidad. Las curvas que no sean 3DPOLY también se diagnostican en estos layers, en lugar de ignorarse.

Después de una exportación fallida, ejecuta **EXPORTERRORES** para seleccionar las entidades señaladas en el último intento. Corrige sus datos o geometría y vuelve a exportar. El conjunto se renueva en cada exportación; no modifica el dibujo. Si hay un error, se conserva el JSON anterior.

Validado con `tests/exporter-diagnostics.lsp` en AutoCAD Core Console 2027, en un dibujo y perfil aislados: 15 entidades inválidas, errores simultáneos, selección de entidades, preservación del JSON anterior y exportación válida posterior. La prueba crea entidades de ensayo: debe ejecutarse únicamente en un dibujo vacío de pruebas.
