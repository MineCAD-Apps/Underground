# Exportador unificado MCDJSON 1.0

Carga **MCDJSON.lsp** con `APPLOAD` y ejecuta **MCDJSON**. Es un solo Lisp autónomo: no necesita cargar antes `Exportar_stl.lsp` ni instalar una DLL.

Genera un único JSON con:

| Información | Entidades/layers |
| --- | --- |
| Obra minera | Entidades `MESH` del espacio modelo, en sus layers originales |
| Geología | Entidades `MESH` en layers `Geo_...` |
| Proyectos generales/anuales | 3DPOLY abiertas en `Proy_Diseno_General` o `Proy_Diseno_General_...` |
| Diseños semanales por mes | 3DPOLY abiertas en `Proyecto_Diseno_Semanal_MM-AA`, por ejemplo `Proyecto_Diseno_Semanal_12-26` y `Proyecto_Diseno_Semanal_01-27` |

El alias corto `Proy_Diseno_Semanal_MM-AA` sigue siendo válido. Se conservan nombres de Xdata, dimensiones, métodos CR/BL, echado y orden original de los vértices. La misma obra puede repetirse entre meses, pero no duplicarse dentro de un mes. Los layers antiguos sin fecha se admiten solo cuando no se mezclan con layers fechados; se recomienda indicar siempre el mes.

## Geometría y comprobaciones

Antes de exportar, convierte los sólidos y las vetas a `MESH`, como en el procedimiento ya utilizado. El comando busca todas las mallas directas del espacio modelo, incluso las de layers apagados; no transforma el dibujo, no modifica las entidades ni convierte sólidos automáticamente. Si detecta un `3DSOLID` pendiente de convertir, detiene la exportación y lo señala.

Se utiliza la malla base de nivel 0 y la triangulación del exportador probado MCDJSON 0.4, conservando origen WCS, vértices relativos y colores resueltos de las capas. El visor clasifica `Geo_` como geología y conserva sus colores; su visibilidad inicial sigue apagada.

Si una malla o un diseño es inválido, no se publica un archivo parcial ni se reemplaza el JSON anterior. **MCDJSONERRORES** selecciona las entidades con problemas. Una sustitución válida se realiza mediante archivo temporal y respaldo; el comando pide confirmar antes de reemplazar un archivo existente.

## Convertir y publicar

1. Guarda el paquete, por ejemplo **mina.json**.
2. Abre **MineCAD_Encoder_Local.html**, añade ese JSON y elige **Proteger — .mcd**, tipo **Automático**.
3. Utiliza la misma contraseña de MineCAD. El Encoder comprueba que las líneas generales y todos los meses sigan dentro del archivo resultante **mina.mcd**.
4. Publica `mina.mcd` en la carpeta de su mina y referencia ese único archivo en la lista de geometría del `models.json`:

```json
{
  "models": ["mina.mcd"],
  "planMensual": ["plan_mensual_2026-12.mcd"],
  "planAnual": "plan_anual_2026.xlsx"
}
```

Conserva los demás campos de configuración de tu mina. Al utilizar el paquete único, reemplaza en las listas las geometrías que ese paquete ya contiene para no cargarlas dos veces. El visor detecta los diseños incluidos y los usa para proyectos, animación, revisión, Gantt, plan semanal e impresión; no necesita referencias separadas `planDiseno` ni `proyectosDiseno` y no descarga sus JSON anteriores.

Los archivos de **programación** mensual/anual siguen proporcionando fechas, metros y precedencias. Este paquete unifica la geometría y las líneas de diseño; no incluye los Excel, redes de servicios o curvas de nivel externas.

Para actualizar el paquete publicado utiliza la actualización del visor o recarga la mina: la geometría y sus diseños se leen juntos una sola vez, y los botones de revisión trabajan con ese paquete cargado. No mezcles varios paquetes que contengan diseños en una misma mina: el visor avisa para evitar sumar proyectos incompatibles.

Los STL, MCD de mallas antiguos y diseños separados siguen funcionando en las minas que todavía no se hayan migrado. Esta actualización no sustituye datos reales automáticamente.

## Formato y mantenimiento

Se conserva `MineCAD.Mesh v1`; el bloque adicional `designs` contiene `version:1`, `general` (líneas generales) y `weekly` (diseños por periodo). El formato binario MCDB existente conserva ese bloque en sus metadatos y el cifrado MCD se mantiene intacto. También se admite el modo JSON original del Encoder.

`node exportadores/build-mcd-exporter.mjs` construye el Lisp autónomo reutilizando la triangulación y los lectores/validadores de diseño existentes. `node exportadores/build-encoder.mjs` actualiza el Encoder autónomo con los mismos validadores del visor.
