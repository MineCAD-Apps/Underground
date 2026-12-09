# Navegaci贸n y apariencia

El giro utiliza el centro de la vista despu茅s de panear o hacer zoom, tanto con mouse como con los gestos de dos dedos. El cambio de pivote conserva la posici贸n de toda la geometr铆a. Una pulsaci贸n de 600 ms sobre un s贸lido permite elegir un pivote expl铆cito; el siguiente paneo o zoom vuelve al comportamiento autom谩tico.

En Herramientas, **Textura** activa un material PBR mate sobre la topograf铆a con variaci贸n de color y relieve procedural en metros. No requiere im谩genes, coordenadas UV ni cambios en los STL. El detalle se aten煤a a distancia para evitar parpadeo. Al desactivarlo vuelve el color verde t茅cnico.

**Sombras** a帽ade sombras suaves y activa Textura si hace falta. Se limita a s贸lidos de topograf铆a opacos, alrededor de la zona observada; es opcional por su coste en equipos m贸viles. Una luz de relleno sigue la c谩mara para mantener legibles las caras pr贸ximas.

Los servicios y las secciones desactivan temporalmente roca y sombras: conservan los colores t茅cnicos, las transparencias y los contornos de corte. La impresi贸n mantiene su representaci贸n de l铆neas. El relieve solo modifica el sombreado, nunca las dimensiones, los cortes ni las mediciones.

Pruebas: `node tests/pointer-navigation.test.mjs` y `node tests/rock-navigation.cjs` (esta 煤ltima requiere Playwright y Chromium).

La c醡ara ortogonal mantiene una profundidad independiente del zoom, calculada con los l韒ites de la geometr韆 visible. La ampliaci髇 cambia el encuadre, sin atravesar los s髄idos. Tambi閚 se aplica a la referencia de planta/longitudinal en secciones.
