# Proyectos por líneas y animación anual

En **Plan de producción → Plan anual** aparecen **Revisión de proyectos** y **Gantt**.
El Excel es la fuente de actividades, fechas, precedencias y metros por día.
El visor no arma ni reprograma el plan. Reproduce la programación publicada.

La categoría **Proyectos** lista también las representaciones generadas desde
`Proy_Diseno_General.json`, con el nombre de cada línea, su casilla y su opacidad.
**Apagar todo / Encender todo** actúa sobre todas las obras de esa categoría.
Los filtros individuales se conservan durante la animación y al actualizar los
proyectos en la misma sesión. Se pueden mantener STL durante la transición o
dejar `"proyectos": []` en `models.json`: las líneas se listan igualmente.
La geometría completa se puede visualizar sin Excel anual; el Excel habilita
la revisión de correspondencias, la animación temporal y el Gantt.

## Archivos por mina

- `plan_anual_2026.xlsx`: contiene `Programa` y `Detalle diario`.
- `Proy_Diseno_General.json`: líneas completas, con su inicio original.
- En `models.json`: `"planAnual": "plan_anual_2026.xlsx"` y
  `"proyectosDiseno": "Proy_Diseno_General.json"`.

El Excel anual se publica únicamente con autorización para compartir su contenido.
No se publican geometrías de prueba. Una vez disponible el Excel, la revisión
muestra las obras faltantes y el Gantt funciona aunque todavía no existan las
líneas completas.

## AutoCAD

1. Coloca las 3DPOLY completas en `Proy_Diseno_General` o layers con prefijo
   `Proy_Diseno_General_`. Conserva el inicio original y el sentido de cada obra.
2. Asigna el Xdata habitual `LINE_XDATA_FIJOS`: nombre de obra, ancho y alto.
   El nombre debe corresponder con el Excel. Los tamaños se toman únicamente
   de estos datos exportados de la línea, sin usar la sección del Excel como sustituto.
3. Ejecuta `EXPORTGENERAL` (o `EXPORTSTL → General`) y sube
   `Proy_Diseno_General.json` a la carpeta de la mina. No exporta los STL.
4. Pulsa **Actualizar proyectos** en el visor. Puedes completar las líneas
   de una por una; las obras listas se animan aunque falten otras.

La sección CP es circular (diámetro = alto) y conserva la línea como eje central.
Las demás son de tipo túnel, con piso plano y esquinas superiores redondeadas;
la línea de diseño representa el centro del piso. El ancho y alto totales se
conservan, y el radio visual de las esquinas es un cuarto de la menor dimensión.
La tapa del frente animado usa el mismo perfil.
El tipo de obra también se exporta del Xdata.

El JSON usa WCS y metros, con la misma estructura `lineas`, `nombre`,
`ancho`, `alto` y `vertices` que el exportador semanal. El ID del DXF
identifica la entidad. La correspondencia con el Excel se hace por nombre
(o por `idObra` si otro exportador lo proporciona explícitamente).

## Revisión y Gantt

La revisión distingue líneas faltantes, duplicadas, geometría inválida y
ancho/alto faltantes. Muestra los ID y nombres del Excel y permite filtrar pendientes.
Las actividades en toneladas aparecen en el Gantt: no se convierten a longitud
sin una regla física definida. Los avisos de precedencia no alteran las fechas.

**Proyecto completo** muestra la geometría completa. **Avance por fecha** la
recorta con los metros acumulados del Detalle diario. Reproducir, pausar, fecha,
velocidad y cursor se comparten con el Gantt. La velocidad tiene 10 niveles:
1, 3, 7, 15, 30, 60, 90, 120, 180 y 365 días simulados por segundo, con
nivel 6 (60 días/s) por defecto. Se puede cambiar mientras se reproduce. El Gantt incluye precedencias y
escalas de vista amplia, semanas y detalle diario. No tiene edición de programación.

## Animación

Las mallas se preparan una vez al cargar los datos. Cada cuadro actualiza la
estación visible y una tapa de frente reutilizada; no vuelve a crear sólidos.
Se respetan pausas y cambios de ritmo del Excel. Al ocultar la pestaña se pausa
la reproducción. El plan semanal queda oculto temporalmente durante el modo de
avance para evitar mezclar dos representaciones temporales distintas.

La representación de cada línea de proyecto utiliza un manto continuo con anillos compartidos en los giros. Solo se cierran los extremos; el frente móvil se reutiliza y coincide con el recorte de avance. Se conserva el perfil abovedado sobre el piso y el CP centrado, sin cambiar los JSON de diseño.

Los comandos anteriores `EXPORTPROY` y `EXPORTPLAN` siguen disponibles como alias de `EXPORTGENERAL` y `EXPORTSEMANAL`, respectivamente. Los prefijos antiguos de layer ya no se utilizan.

## Base con escenarios guardados

Unificación usa ahora `MINECAD - Base de planeacion y escenarios - 2026-12-09.xlsx`, sin modificaciones al libro. En `models.json`, `planAnual` señala ese archivo y `planAnualEscenario` selecciona por ID el escenario `eed79026-818c-4e1f-844c-7df5f8a26969` (Jumbo en marzo).

El lector obtiene el catálogo de `Proyecto Unificación` y reconstruye el JSON del escenario de las columnas `Datos internos 1`, `Datos internos 2`, etc., en `Planes guardados`. Solo lee sus segmentos de ejecución guardados: no recalcula fechas, capacidad, ritmos ni secuencias. Rechaza segmentos ausentes o desactualizados respecto a su referencia guardada.

Se conserva el calendario del planeador MineCAD: lunes a sábado, origen de ticks en el 5 de octubre de 2026. Las cantidades de cada segmento se distribuyen entre sus días laborables reales; los domingos no reciben avance. Los metros alimentan la animación y las actividades en toneladas aparecen únicamente en el Gantt. El nombre del escenario activo se muestra en el panel y el Gantt.

El formato anterior con hojas `Programa` y `Detalle diario` sigue admitido. `plan_anual_2026.xlsx` permanece archivado y no es la fuente activa de Unificación. La selección de escenarios de esta base no altera los planes mensuales.

Validación: `node tests/saved-scenario.test.mjs` y `node tests/saved-scenario.cjs`, además de las pruebas existentes del lector anual y los planes semanales.
