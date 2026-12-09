# Plan de producción

El árbol izquierdo contiene **Plan de producción → año → mes**. Cada mes
ofrece **Mostrar plan** y **Mostrar fechas**. La selección se comparte con
la preparación de impresión y el PDF. Se pueden activar varios meses;
las fechas solo se dibujan para los meses cuyo plan esté visible.

Los datos se cargan únicamente del repositorio. No se necesitan archivos
locales ni cambios al formato del Excel. El año inicial se obtiene del nombre
`plan_mensual_AAAA-MM.xlsx` y los meses con avance se detectan de sus hojas.
Las fechas semanales conservan los cierres reales del Excel.

Sube los archivos a la carpeta de su mina, junto a `models.json`:

- `plan_mensual_2026-12.xlsx`: Excel con el año inicial y mes en el nombre.
- `Proy_Diseno_Semanal_2026-12.json`: líneas cuyo origen corresponde a ese mes.

El visor descubre los Excel publicados consultando el catálogo público de GitHub.
Si no puede consultarlo, usa los archivos declarados en `models.json`. Puedes
mantener varios con `"planMensual": ["plan_mensual_2026-12.xlsx", "plan_mensual_2027-01.xlsx"]`.
**Actualizar** vuelve a leer el catálogo y los archivos del repositorio.

El período del Excel más reciente utiliza `Proy_Diseno_Semanal.json` si está publicado;
si no, utiliza su JSON fechado. Así las actualizaciones del archivo habitual
siguen reflejándose durante el mes. Los demás meses requieren su JSON fechado: se listan con sus
casillas desactivadas hasta que se publiquen las líneas correspondientes. Para conservar
correctamente los planes históricos, guarda el JSON de cada mes con su fecha:
las líneas de diseño cambian de origen al actualizar el avance mensual.
Santa María ya conserva `Proy_Diseno_Semanal_2026-12.json` como copia de diciembre.
Al cerrar cada mes, actualiza su copia fechada antes de reemplazar las líneas
del mes siguiente.

## Líneas de diseño

En AutoCAD usa layers `Proy_Diseno_Semanal` o que comiencen con `Proy_Diseno_Semanal_`.
Debe existir una 3DPOLY abierta por obra, con el Xdata habitual
`LINE_XDATA_FIJOS`: primer texto = nombre, campo 3 = ancho, campo 4 = alto.
El nombre se coteja con el Excel. La dirección es la del primer vértice al último;
coordenadas WCS y unidades en metros. Las líneas permanecen ocultas y el avance
se representa con volúmenes semitransparentes de colores semanales.

`EXPORTSEMANAL` exporta solo las líneas a `Proy_Diseno_Semanal.json`. Para archivarlas,
renombra la copia publicada a `Proy_Diseno_Semanal_AAAA-MM.json`. El exportador conserva
el JSON anterior si no encuentra líneas o detecta Xdata inválido. `EXPORTSTL`
también ofrece el modo Semanal y mantiene el modo Todo para exportar los sólidos.

Las vistas y el PDF a color utilizan los mismos volúmenes. En blanco y negro se
conservan patrones distintos por semana para distinguirlas sin color.

Los comandos anteriores `EXPORTPROY` y `EXPORTPLAN` siguen disponibles como alias de `EXPORTGENERAL` y `EXPORTSEMANAL`, respectivamente. Los prefijos antiguos de layer ya no se utilizan.
