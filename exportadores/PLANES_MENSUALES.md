# Líneas de diseño por mes

En AutoCAD utiliza layers `Proyecto_Diseno_Semanal_MM-AA`, por ejemplo:

- `Proyecto_Diseno_Semanal_12-26`: diciembre de 2026.
- `Proyecto_Diseno_Semanal_01-27`: enero de 2027.
- Se admite un sufijo adicional: `Proyecto_Diseno_Semanal_12-26_Rampas`.
- El alias corto `Proy_Diseno_Semanal_MM-AA` también es válido.

Cada línea debe ser una 3DPOLY abierta con los Xdata `LINE_XDATA_FIJOS` habituales. El año de dos cifras corresponde a 2000–2099. Una obra puede repetir su nombre en distintos meses, pero no dentro del mismo mes.

Carga `Exportar_stl.lsp` con APPLOAD y ejecuta `EXPORTSEMANAL` para exportar solamente las líneas. `EXPORTSTL` también las incluye al exportar todo. Se escribe un solo **Proy_Diseno_Semanal.json**, con esta estructura:

```json
{"format":"MineCAD.DesignPeriods","version":2,"coordenadas":"WCS","unidades":"m","meses":{"2026-12":{"lineas":[]},"2027-01":{"lineas":[]}}}
```

Los registros de cada mes conservan sus nombres, vértices WCS, ancho, alto y demás Xdata. Los proyectos generales siguen usando `Proy_Diseno_General` y su archivo independiente.

Los layers antiguos sin fecha siguen funcionando cuando todos son antiguos. Al mezclarlos con layers fechados, el exportador indica cuáles necesitan mes y conserva el JSON anterior. `EXPORTERRORES` selecciona las entidades con problemas.

## Publicación cifrada

Abre [Cifrar diseños](./cifrar-diseno.html) desde el sitio publicado o un servidor local, selecciona el JSON y descarga **Proy_Diseno_Semanal.mcd**. Se comprueba la contraseña habitual contra el MCD existente de Unificación y se utiliza el mismo mecanismo MCD de MineCAD. El archivo se cifra y se verifica en el navegador; no se envía el JSON a un servidor ni se incluye la contraseña en el Lisp.

Sube el MCD a la carpeta de la mina. En su `models.json` usa:

```json
"planDiseno": "Proy_Diseno_Semanal.mcd"
```

Si existe una entrada en `archivosMcd` para el archivo semanal, actualízala también. El visor admite alternativamente mantener `planDiseno` apuntando al JSON y mapearlo al MCD con `archivosMcd`.

El plan mensual puede publicarse como `plan_mensual_AAAA-MM.mcd`, convirtiendo el Excel con [MineCAD Encoder](./MineCAD_Encoder_Local.html); consulta [las instrucciones](./ENCODER_PLAN_MENSUAL.md). También se conservan los Excel `plan_mensual_AAAA-MM.xlsx` como formato compatible. El plan define metros y fechas; el bloque del mismo mes del MCD de diseños define las líneas y sus puntos de partida. Un mes sin líneas propias aparece como no disponible; nunca toma las de otro mes. Los JSON planos antiguos y los archivos separados por mes siguen siendo compatibles.

Publica JSON **o** MCD según corresponda. Si deseas mantener los diseños cifrados, no publiques además su JSON en claro. Este cambio no elimina archivos ya publicados ni modifica las configuraciones de las minas existentes.
