# MineCAD Encoder: Excel mensual a MCD

Abre `MineCAD_Encoder_Local.html` en Chrome o Edge. Este archivo es autónomo: funciona sin conexión, sin instalar programas y sin enviar el Excel o la contraseña a un servidor.

1. En **Proteger — .mcd**, añade el Excel mensual `.xlsx`.
2. Deja el tipo en **Automático**. El Encoder utiliza el mismo lector de planes que el visor; admite el formato flexible de semanas y el formato Detalle diario que ya se leía anteriormente.
3. Si el Excel se llama `plan_mensual_AAAA-MM.xlsx`, se toma el periodo de su nombre. Si tiene otro nombre, indica el mes y el año en **Periodo del plan mensual**. Este campo se utiliza solo para los Excel sin el nombre convencional.
4. Escribe y confirma la **misma contraseña de acceso de MineCAD**.
5. Pulsa **Procesar archivos** y guarda `plan_mensual_AAAA-MM.mcd`. El Encoder comprueba el contenido cifrado antes de ofrecer la descarga.

Se conservan los nombres de las obras, metros por semana, fechas de cierre y cruces de año. El archivo contiene datos de plan mensual `MineCAD.MonthlyPlan v1`, dentro del formato MCD existente. Descifrarlo produce ese JSON de consulta, no un Excel editable; conserva tu XLSX original como archivo de trabajo.

## Publicar en el visor

Sube `plan_mensual_AAAA-MM.mcd` a la carpeta de su mina, junto al archivo de líneas de diseño semanal. Ejemplo:

```text
Unificacion/
  plan_mensual_2026-12.mcd
  Proy_Diseno_Semanal.mcd
  models.json
```

El visor descubre los planes del repositorio. Para que estén declarados también cuando GitHub no permita consultar el catálogo, indica los archivos en el `models.json` de la mina:

```json
"planMensual": ["plan_mensual_2026-12.mcd", "plan_mensual_2027-01.mcd"]
```

También se acepta una sola cadena en lugar de la lista y el mapeo `archivosMcd` ya existente. Si se suben XLSX y MCD del mismo periodo, prevalece MCD; un error de apertura o autenticación no provoca cargar el XLSX en su lugar. El nombre del archivo MCD debe coincidir con el periodo guardado en su interior.

Las líneas de diseño siguen siendo un archivo independiente: el plan determina **cuánto y cuándo**; el diseño determina **dónde** se representa. El árbol por año/mes, las fechas, los volúmenes 3D, la impresión y las fuentes del dashboard utilizan los mismos datos leídos del MCD.

Los Excel publicados siguen siendo compatibles. Esta actualización no convierte, retira ni reemplaza por sí sola los archivos reales de las minas. Para mantener un plan protegido, publica el MCD y deja de distribuir su XLSX en claro; retirarlo del árbol actual no elimina las copias del historial de Git.

## Mantenimiento del Encoder

`node exportadores/build-encoder.mjs` genera el HTML autónomo desde `encoder.template.html`, `encoder-ui.js`, el núcleo MCD y los módulos de lectura y validación utilizados por el visor. No edites manualmente los lectores dentro del HTML generado.
