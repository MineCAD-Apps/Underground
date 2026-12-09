# Navegación y apariencia

El giro utiliza el centro de la vista después de panear o hacer zoom, tanto con mouse como con los gestos de dos dedos. El cambio de pivote conserva la posición de toda la geometría. Una pulsación de 600 ms sobre un sólido permite elegir un pivote explícito; el siguiente paneo o zoom vuelve al comportamiento automático.

En Herramientas, **Textura** activa un material PBR mate sobre la topografía con variación de color y relieve procedural en metros. No requiere imágenes, coordenadas UV ni cambios en los STL. El detalle se atenúa a distancia para evitar parpadeo. Al desactivarlo vuelve el color verde técnico.

**Sombras** añade sombras suaves y activa Textura si hace falta. Se limita a sólidos de topografía opacos, alrededor de la zona observada; es opcional por su coste en equipos móviles. Una luz de relleno sigue la cámara para mantener legibles las caras próximas.

Los servicios y las secciones desactivan temporalmente roca y sombras: conservan los colores técnicos, las transparencias y los contornos de corte. La impresión mantiene su representación de líneas. El relieve solo modifica el sombreado, nunca las dimensiones, los cortes ni las mediciones.

Pruebas: `node tests/pointer-navigation.test.mjs` y `node tests/rock-navigation.cjs` (esta última requiere Playwright y Chromium).

La cámara ortogonal mantiene una profundidad independiente del zoom, calculada con los límites de la geometría visible. La ampliación cambia el encuadre, sin atravesar los sólidos. También se aplica a la referencia de planta/longitudinal en secciones.

Los proyectos se representan con un único manto continuo y anillos compartidos en los vértices de sus líneas de diseño. Solo hay tapas en los dos extremos; durante el avance se reutiliza una tapa que coincide con el borde recortado. Los empalmes respetan el centro del piso y el perfil abovedado; CP conserva su eje central. No es necesario reexportar los JSON.
