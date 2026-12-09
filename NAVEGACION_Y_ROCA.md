# Navegación y estilos visuales

El giro utiliza el centro de la vista después de panear o hacer zoom, con mouse o con dos dedos. Una pulsación de 600 ms sobre un sólido permite elegir un pivote explícito; el siguiente paneo o zoom vuelve al modo automático.

El selector **Textura**, en Herramientas, ofrece:

| Estilo | Acabado | Coste adicional |
| --- | --- | --- |
| CAD | Colores técnicos actuales, verde para topografía | Ninguno de los efectos de roca |
| Rock | PBR gris oscuro con ocres, normales de fracturas, rugosidad y oclusión de grietas | Tres mapas compartidos; proyección triplanar |
| Rock Detail | Rock con una segunda escala de normales, desplazamiento visual de textura y SSAO | Oclusión a media resolución y dos pasadas de pantalla; activa Sombras inicialmente |
| Holographic | Azul translúcido con realce de bordes | Sombreado superficial; conserva la opacidad individual como factor |

**Sombras** permite activar o desactivar las sombras suaves en los estilos de roca. La luz de relleno sigue la cámara. El mapa de sombras usa 2048 px en PC y 1024 px en dispositivos con puntero táctil. CAD es el valor inicial.

Los estilos se aplican a la **topografía**. Geología roja, proyectos azules, curvas y planes mantienen sus colores. Servicios, secciones y modo alámbrico suspenden el acabado y recuperan automáticamente el estilo elegido al salir. La impresión conserva su representación técnica y libera los recursos temporales de SSAO.

## Implementación

Se amplía `rock-material.js`, el material ya utilizado por los STL, mediante `onBeforeCompile` de `MeshStandardMaterial`. Los cuatro estilos comparten programa y geometría; se cambian uniformes y transparencia. No hay un segundo cargador ni copias de las mallas para el acabado.

`rock-textures.js` genera una sola vez tres mapas periódicos de 256×256: color en RGB lineal, normal y un mapa compacto (R: oclusión de grietas; G: rugosidad; B: altura visual). Consumen aproximadamente 1 MiB con mipmaps y se reutilizan entre todos los sólidos y ambas minas. Son texturas generadas por código, sin dependencias de red ni licencias de imágenes externas. El triplanar usa posiciones en metros, alineadas entre los STL centrados de una misma mina; no añade atributos UV. Mipmaps, filtrado anisotrópico y atenuación por tamaño de píxel reducen el parpadeo a distancia.

`rock-occlusion.js` reutiliza el búfer de profundidad de la pasada de color para SSAO de ocho muestras a media resolución. No vuelve a dibujar los STL: añade una pasada de oclusión y otra de composición con suavizado de bordes. Los render targets se crean solo para Rock Detail y se liberan al dejarlo, cambiar de mina o imprimir. Sin soporte de texturas de profundidad se conserva la oclusión del material. El coste de los targets depende de la resolución de pantalla; Rock es la alternativa de menor consumo.

Los materiales no escriben posiciones, normales, índices, transformaciones, coordenadas ni archivos STL. El desplazamiento de Rock Detail solo altera las coordenadas de muestreo de la textura: **no modifica la silueta**. La deformación geométrica y la subdivisión no se habilitan en esta versión, para conservar exactamente cortes, mediciones y geometrías originales.

La cámara ortogonal mantiene una profundidad independiente del zoom, ajustada con las esferas de límite de la geometría visible. No recorre los vértices en cada fotograma. La ampliación cambia el encuadre sin atravesar los sólidos; también se aplica a la referencia de planta/longitudinal en secciones.

## Prueba previa y validación

Primero se probó el material aislado con `Santa-María/Frente-SM-1912-122.stl` (2,122 triángulos), sin UV. Se compararon los cuatro acabados y se comprobó que posiciones y normales fueran idénticas. Después se verificaron los 21 STL reales de Santa María, comparando sus identificadores y hashes SHA-256 de posiciones antes y después de cada cambio de estilo. Se comprobó la oclusión leyendo sus píxeles, no solo la presencia del efecto.

Una prueba con 32 sólidos verificó un único juego de mapas y 34 llamadas de dibujo en Rock Detail: una por sólido y dos de pantalla, sin activar la pasada opcional de sombras. Se probó en WebGL 1 y WebGL 2, en vista ortogonal y con viewport móvil. Estos ensayos validan integridad y funcionamiento; no predicen los FPS de cada equipo. La calidad máxima requiere más GPU y memoria que CAD.

Pruebas ejecutables:

- `node tests/rock-textures.test.mjs`
- `node tests/orthographic-depth.test.mjs`
- `node tests/pointer-navigation.test.mjs`
- `node tests/visual-styles.cjs` (Playwright; `MINECAD_WEBGL1=1` fuerza WebGL 1)
- `node tests/rock-navigation.cjs`
- Pruebas existentes de planes, filtros, vistas e impresión.
