El plan semanal usa líneas de diseño que permanecen ocultas. Los metros del Excel
se representan como volúmenes 3D semitransparentes, con un color por período real.

En AutoCAD, coloca las 3DPOLY abiertas en `Plan_Diseno` o en layers cuyo nombre
comience con `Plan_Diseno_` (por ejemplo `Plan_Diseno_Rampas`). Asigna el Xdata
habitual `LINE_XDATA_FIJOS`: primer texto = nombre de obra, campo 3 = ancho y
campo 4 = alto. El nombre debe corresponder al Excel; una línea por obra.
La dirección es la del primer vértice al último. Coordenadas WCS y unidades en metros.

El exportador actualizado genera `plan_diseno.json` junto a los STL. Sube ese JSON
a la carpeta de su mina, junto a `models.json`. El visor lo carga automáticamente;
no requiere agregarlo al listado de sólidos. Opcionalmente, `models.json` puede
incluir `"planDiseno": "plan_diseno.json"`.

```json
{"version":1,"coordenadas":"WCS","unidades":"m","lineas":[
  {"id":"779B","nombre":"Rampa Negativa General","layer":"Plan_Diseno_Rampas",
   "ancho":3.5,"alto":3,"cerrada":false,
   "vertices":[[428750,2984000,1790],[428850,2984000,1785]]}
]}
```

`EXPORTSTL` exporta también el plan si encuentra líneas dedicadas. Si no las hay,
conserva el JSON anterior para permitir exportar la topografía desde otro dibujo.
Si encuentra líneas inválidas o nombres duplicados, informa sus handles y conserva
el JSON anterior. `EXPORTPLAN` exporta solo el plan, y conserva el archivo anterior si no encuentra líneas de diseño.

En **Plan semanal**, carga el Excel flexible, indica el año inicial y selecciona
el mes. Las fechas se toman de los encabezados originales. **Fechas semanales**
activa las etiquetas verticales de abajo hacia arriba. El plan se comparte entre
el visor 3D y **Preparar impresión**; cambiar de mina limpia el Excel y las líneas
de la mina anterior. Cada mes se actualiza el inicio de las líneas en AutoCAD.

Las vistas y el PDF a color utilizan los mismos volúmenes. En blanco y negro se
conservan patrones distintos por semana para poder distinguirlas sin color.

Para compartir el plan con todos los visitantes, sube el Excel como
`plan_mensual_AAAA-MM.xlsx` en la misma carpeta de la mina. El visor busca
el archivo del mes actual automáticamente. Para fijar otro período, agrega
`"planMensual": "plan_mensual_2026-12.xlsx"` al `models.json` de esa mina.
El año y mes se toman del nombre; el Excel y el JSON cargan sin seleccionar
archivos locales. Al cambiar de mina se descartan las transferencias pendientes.
