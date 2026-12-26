# MineCAD Underground — integración MCD v1

El visor admite MCD/MCDB junto con STL, JSON y Excel, conservando las herramientas actuales de secciones, mediciones, planes e impresión.

## Migración en producción

- Unificación carga todos sus sólidos desde `Unificacion/geometria.mcd`, el mismo paquete cifrado validado en DEV, sin modificar sus bytes. Sus layers determinan las categorías (Geo_, Proy_ y topografía). Los STL sustituidos se retiran de la versión actual del repositorio; el historial Git no se reescribe.
- Para actualizar esos sólidos, reemplazar `Unificacion/geometria.mcd` por la exportación nueva y conservar esa entrada en `models.json`. No añadir de nuevo los STL equivalentes.
- Santa María conserva por ahora su catálogo STL. Cuando se disponga de su paquete MCD, se sustituirán las entradas correspondientes en su catálogo.
- Los catálogos mantienen sus referencias a planes, líneas de diseño, retículas, superficie y servicios. Estos archivos aún usan su formato anterior y no se cifran automáticamente por migrar la geometría.
- La contraseña real se introduce únicamente en el visor. No hay contraseña de demostración ni geometría sintética en producción. El caché de publicación cambia a `visor-mina-v82-mcd-produccion`.

## Publicación de geometrías

1. Exportar las MESH sin suavizado usando MCDJSON de AutoCAD (WCS, relativeXYZ).
2. Abrir el JSON en MineCAD Encoder. Elegir representación automática/MCDB y salida MCD con GZIP y contraseña larga aleatoria. Usar la misma contraseña para los archivos de una instalación. No publicar la contraseña en GitHub.
3. Subir solamente el archivo MCD a la carpeta correspondiente, y **sustituir** (no duplicar) las entradas STL equivalentes en models.json.

Ejemplo de catálogo (nombres ficticios):

    {
      "models": ["geometria.mcd", "legacy.stl"],
      "geologia": ["Geo_separada.mcd"],
      "proyectos": ["Proy_separado.mcdb"],
      "planDiseno": "Proy_Diseno_Semanal.mcd",
      "proyectosDiseno": "Proy_Diseno_General.mcd",
      "superficie": "superficie.mcd",
      "archivosMcd": {
        "bombeo.json": "bombeo.mcd",
        "instalacion-electrica.json": "instalacion-electrica.mcd",
        "rutas-acarreo.json": "rutas-acarreo.mcd",
        "Proy_Diseno_Semanal_2027-01.json": "Proy_Diseno_Semanal_2027-01.mcd"
      }
    }

Un paquete puede contener numerosos objetos. Se crean mallas independientes con ID estable (archivo + identificador y ordinal); Geo_ y Proy_ tienen prioridad sobre la categoría del catálogo. El resto conserva la categoría declarada. Cada malla usa su `color` RGB exportado (`#RRGGBB`), ya resuelto desde ByLayer/TrueColor en AutoCAD; `sourceACI:256` es una referencia ByLayer, no un color RGB. Si falta un color válido, se conserva el color de categoría, sin asignación aleatoria. Los proyectos mantienen su transparencia y la topografía pasa a azul semitransparente al consultar servicios; al salir recupera su color original. Los colores también pasan al listado, los contornos de corte y la impresión. Los orígenes Float64 se aplican a los objetos antes de centrar el conjunto; sus vértices locales Float32 e índices se entregan a Three.js, conservando el orden y el giro CAD a Y-up. Se usa sombreado plano para la geometría nueva, como en los STL. No se reconstruye ningún STL.

Para proteger también los metadatos del catálogo, cifrar el catálogo como JSON genérico en models.mcd y sustituir models.json por el puntero mínimo:

    {"mcd":"models.mcd"}

Se conserva zones.json para localizar las minas. No publicar una copia del catálogo original junto al puntero. Si un MCD explícito no se encuentra, está dañado o no se autentica, se reporta el error, no se intenta leer su JSON equivalente.

## Datos y credenciales

- Los JSON de líneas de diseño semanal/anual, superficie y servicios pueden cifrarse con el encoder en modo automático/JSON. Los lectores existentes reciben los mismos bytes JSON en memoria. Para servicios y diseños fechados de nombre convencional se utiliza archivosMcd.
- Los planes de producción en Excel actuales, exportaciones locales del editor BL/impresión, catálogo público de GitHub y datos de Google Sheets no quedan protegidos por este cambio. El formato MCD1 actual admite MCDB y JSON, no XLSX. La protección de APIs y archivos Excel requiere otra fase.
- Se pide contraseña solamente cuando aparece un MCD. Las cargas concurrentes comparten el primer diálogo. Una clave autenticada queda en memoria; si se elige recordar, se guarda en IndexedDB como CryptoKey PBKDF2 no extraíble, nunca como contraseña. Se deriva AES-GCM por archivo (sal propia), de acuerdo con MCD1. No se almacena el contenido descifrado MCD en el service worker.
- El botón MCD cierra y olvida la credencial, bloquea la siguiente carga automáticamente y reinicia el visor, incluyendo subventanas. Luego el usuario decide explícitamente desbloquear. Se notifica a otras pestañas mediante BroadcastChannel cuando está disponible.
- Si se cancela el desbloqueo se dejan de mostrar solicitudes en cascada. Para reintentar, pulsar el botón de desbloqueo.
- Los archivos no cifrados siguen siendo públicos. MCDB **no es cifrado**. Para proteger información real: retirar los originales, revisar historia Git, copias, descargas y cachés, evitar subir claves y restringir acceso a los repositorios. El cifrado no sustituye autenticación/autorización por usuario: JavaScript del mismo origen puede usar la credencial y el usuario autorizado puede extraer el modelo abierto. No se garantiza revocación por dispositivo ni borrado de copias exportadas. Usar HTTPS y recordar únicamente equipos propios. GitHub Pages comparte origen entre proyectos de una misma cuenta; aislar el origen en una futura migración.
- El service worker usa caché nueva para borrar las versiones anteriores de su propia caché al activarse; los MCD que se cachean contienen ciphertext, no texto claro. No borra otros almacenamientos de la plataforma.

## Pruebas

npm test: suite existente. npm run test:mcd: prueba de formato y autenticación. npm run test:mcd:browser: prueba sintética en navegador con Playwright/Chromium (requiere instalación del navegador; opcional CHROMIUM_PATH). No utiliza ni publica archivos de minas.

Para validar en un PC o smartphone: servir esta rama mediante HTTPS/localhost, incluir un MCD de prueba y verificar carga, topografía/geología, medidas, secciones, impresión, cambio de mina, recarga con clave recordada, olvido y contraseña inválida. Comparar tiempos con el mismo modelo original; nunca incluir geometría real no cifrada en la prueba de publicación.
