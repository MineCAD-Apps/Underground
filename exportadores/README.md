# Exportador AutoCAD

Carga `Exportar_stl.lsp` con **APPLOAD**.

| Uso | Layer de ejemplo | Comando | Archivo generado |
| --- | --- | --- | --- |
| Proyecto completo | `Proy_Diseno_General_Rampa` | `EXPORTGENERAL` | `Proy_Diseno_General.json` |
| Avance semanal del mes | `Proy_Diseno_Semanal_Rampa` | `EXPORTSEMANAL` | `Proy_Diseno_Semanal.json` |

También se aceptan los layers base `Proy_Diseno_General` y `Proy_Diseno_Semanal`, sin sufijo. Los prefijos antiguos ya no se detectan: renombra los layers del DWG. Los Xdata y el formato del JSON no cambian.

`EXPORTSTL` ofrece **Todo / General / Semanal**. General y Semanal solo exportan sus líneas, sin regenerar STL. Todo incluye sólidos, superficie y ambos grupos de líneas. `EXPORTPROY` y `EXPORTPLAN` siguen funcionando como alias de General y Semanal.

Sube los JSON a la carpeta de la mina. Para conservar un mes anterior, guarda su copia como `Proy_Diseno_Semanal_AAAA-MM.json`. El Excel mensual conserva el nombre `plan_mensual_AAAA-MM.xlsx`; el anual, `plan_anual_AAAA.xlsx`.

Los proyectos generales conservan la línea completa y su inicio original. Las líneas semanales comienzan donde debe arrancar el avance del mes. Ambas requieren 3DPOLY abiertas y Xdata `LINE_XDATA_FIJOS`, con nombre de obra, ancho y alto válidos. El exportador conserva el JSON anterior si detecta errores o no encuentra líneas del grupo.
