# Extensión Firefox

`pnpm build:extension` genera el ZIP de Firefox en `public/extension/los-dioses-te-sonrien-firefox.zip`. Es un paquete sin firmar para enviar a Mozilla; no es una actualización instalable permanente por sí solo.

La versión debe coincidir con `EXTENSION_VERSION`. Cuando exista un XPI firmado de esa misma versión en `public/extension/los-dioses-te-sonrien.xpi`, repetir la compilación genera su hash en `updates.json`. Si no coincide, el fichero de actualizaciones queda sin versiones anunciadas. La firma y publicación de Mozilla y la disponibilidad de la URL pública deben comprobarse por separado.

El enlace con el gestor requiere activar control remoto en la configuración del personaje y elegir el identificador de bot correcto. En los perfiles gestionados, el tráfico a localhost debe quedar fuera del túnel SOCKS; el ajuste de `user.js` se aplica al iniciar Firefox. Una operación de reparación pendiente se conserva hasta que la ubicación de la pieza se confirme; no se debe borrar para ocultar el aviso.
