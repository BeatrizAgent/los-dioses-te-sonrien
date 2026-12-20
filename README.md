# Los Dioses Te Sonríen

Observación de forja en s64-es (17/12/2026): un Garrote del Conflicto de nivel 16 terminó con éxito y se recuperó manualmente arrastrándolo desde `#itembox_forge_success` al inventario; allí se verificó `data-basis="1-1"` y la ranura quedó libre. En esta vista el control `#forge_lootbox` pertenecía al resultado fallido y no estaba disponible en el éxito. El recorrido automático de recogida aún debe adaptarse y validarse instalado. Durante la prueba el gestor dejó de recibir latidos y conservó una fase anterior: no usarla como evidencia del estado actual.

Desarrollo posterior: el ciclo experimental intenta arrastrar la pieza terminada al baúl III y confirma un único objeto nuevo antes de declarar la recogida; no repite un traslado incierto. Los latidos de una sesión verificada se envían también fuera de Visión general, sin habilitar órdenes fuera de esa pantalla. Ambos cambios tienen pruebas simuladas y están pendientes de validación en juego.

La reconciliación experimental de una forja bloqueada requiere una orden explícita que indique una recogida manual confirmada, y comprueba una única pieza visible con el nombre, tipo y nivel esperados en el baúl indicado. Conserva el registro de la transacción y no mueve objetos. Pendiente de validación instalada.

Observación posterior en Chrome: una forja fallida produjo cuatro paquetes recientes de Herrería con materiales estándar. Se recogieron manualmente en el inventario y se almacenaron usando exclusivamente el origen Inventario; tras recargar, los aumentos del depósito coincidieron con las cantidades recogidas. El control de almacenamiento ofrece vender o borrar excedentes, por lo que la automatización debe verificar capacidad y origen antes de pulsarlo. El detector local distingue ahora el fallo confirmado del resultado desconocido; la recogida y almacenamiento automáticos de restos siguen pendientes de implementación y validación instalada.

Desarrollo local: la identificación de restos compara capturas completas y se detiene antes del depósito. Una orden de reconciliación manual puede programar la visita al depósito desde Visión general; comprueba identidad, receta, ranura y saldos, sin mover recursos. El acuse solo confirma que se programó la comprobación. Probado en simulación; no equivale a una reconciliación real ni a recuperación automática terminada.

La previsión local del depósito suma todos los recursos de una fuente completa por tipo y calidad, rechaza saldos desconocidos o excedentes y exige coincidencia exacta de los saldos posteriores. El escaneo posterior a un fallo identifica recursos anteriores y nuevos de todos los paquetes capturados y rechaza tipos desconocidos. Estas comprobaciones tienen pruebas simuladas; falta verificar que la captura siga vigente al almacenar y conectar la confirmación posterior. No se pulsa el botón de almacenamiento.

La extensión firmada 0.12.142 se encontró localmente y su código generado contiene el ejecutor de forja anterior a estos cambios. Es un artefacto compilado, no una copia completa de las fuentes del generador; el checkout local anuncia 0.12.138. Falta integrar y validar la recuperación sobre la base 0.12.142 antes de producir un ZIP de entrega.

Web de configuración y generación de un userscript para Gladiatus, hecha con Astro y publicada en GitHub Pages. El generador compone el archivo dentro del navegador con los módulos y objetivos marcados; no envía la configuración a un servicio.

## Qué hace

- Desarrollo de forja: existe una fase experimental de recogida que exige capturas completas de paquetes, identidad de pieza y hueco verificados; guarda la intención antes de mover y confirma el resultado en el baúl. El recorrido experimental captura páginas consecutivas antes y después, rechaza duplicados y vuelve a la página de la pieza; sus pruebas son simuladas. El controlador experimental enlaza pago, carga de recursos estándar, inicio y envío al paquete, guardando cada intención antes de actuar. Una orden `forge_once` prepara un solo ciclo ligado al personaje; tras identificar un paquete nuevo único por nombre y tipo, registra su calidad real antes de recogerlo. La operación se bloquea ante datos ambiguos. Falta contrastar los controles y el ciclo con el juego. La telemetría local reconoce la ruta general sin submod si están presentes los controles de forja. Los cambios del controlador y de la orden no están publicados ni validados en juego.
- Desarrollo local: los bloqueos de vista previa anteriores al pago se revisan de nuevo tras dos minutos, verificando el objeto en baúl II y el hueco; un pago incierto no se repite. El registro distingue la comprobación fallida. Probado en simulación; pendiente de publicar, instalar y validar en juego.
- Desarrollo: perfil independiente de venta de alimentos con límite configurable (10 por defecto), sin consultar permisos administrativos de alianza. Cuenta todos los anuncios propios; registra la intención y conserva ventas sin confirmar. En Bot 2 se observaron dos anuncios confirmados; una tercera venta quedó pendiente de verificación sin repetirla.
- Extensión 0.12.109: sustituye los iteradores URL incompatibles con el ámbito aislado de Firefox por comprobaciones con `forEach`, conservando los filtros y evitando repetir acciones inciertas. Se observaron expediciones y mazmorras ganadas, reparaciones reequipadas y fundiciones iniciadas en Bot 2; compra de oro completa pendiente de validación real.
- Extensión 0.12.108: grupos combinables de combate, subastas y fundición, además de interruptores individuales. Una puja enviada se comprueba antes de cambiar de tarea; fundición obtiene turno tras una espera prolongada y revisa equipo apto del baúl II. PvE puede volver al territorio por un enlace visible validado para buscar su ruta. Pruebas simuladas; ciclos instalados pendientes de validar.
- La venta automática de alimentos del bot beta aún no está integrada en la extensión. Se conservan las protecciones de materiales y pergaminos.
- Explica las funciones del bot, sus dependencias y sus límites.
- Permite elegir módulos con casillas y genera un `.user.js` descargable.
- Arena Provinciarum y Circo Turma Provinciarum se activan por separado; los enlaces anteriores con ambos conservan esa selección.
- Versión 0.12.73: admite s35-pt y nombres observados de Caravana y tres enemigos de África. El combate automático y los demás módulos en ese servidor siguen pendientes de validación instalada.
- Deja declarar un nivel de personaje entre 1 y 104 y filtra zonas/mazmorras por requisito de acceso.
- Usa una única región PvE para expedición y mazmorra, con listas filtradas por Italia, África o Germania.
- Permite escoger el enemigo de expedición, la mazmorra y su modo normal o avanzado.
- Muestra por separado el nivel de acceso y el rango de aparición del enemigo o jefe.
- Publica un catálogo trazable de 22 zonas, 88 enemigos de expedición y 23 mazmorras.

El Gist anterior queda como copia personal/histórica. Esta web y este repositorio son la vía de generación y distribución del proyecto.

## Exclusiones de mercado

El perfil opcional «huggin», desmarcado por defecto, excluye FanCarrazera, PrefectAcilius, CarrazeraFan, CurioUmbrius y CassianVesper de las compras de oro y alimento. El panel permite añadir otros nombres por personaje y navegador. Las exclusiones del perfil se conservan mientras esté instalado; para quitarlas, genera otro script sin el perfil. El reinicio total conserva las exclusiones manuales. Esta función está probada en simulación, pendiente de validación instalada, y no garantiza evitar sanciones.

## Desarrollo

Requiere Node.js compatible con Astro y pnpm.

```powershell
pnpm install
pnpm dev
```

`src/bot/` contiene ocho fragmentos (inicio, misiones, curación, mercado, PvE, combate, tema del panel y panel) que se ensamblan dentro del mismo userscript para conservar el ámbito compartido. `src/lib/build-config.mjs` valida la selección y `src/data/catalog.json` contiene la procedencia y los datos PvE.

```powershell
pnpm test
pnpm build
```

`pnpm build` genera una configuración predeterminada para comprobar que el ensamblado funciona y después construye Astro. El archivo de compilación queda en `.generated/` y se ignora en Git. El generador interactivo permite descargar una configuración distinta desde la web.

## Datos PvE y límites

En 0.12.28, las compras de oro y alimento se preparan con una búsqueda previa de paquetes. Tras comprar, el bot exige oferta ausente, descuento exacto y un paquete de mercado único con la identidad esperada antes de continuar. Si la señal es ambigua, conserva la operación sin repetir la compra. En s64-es se observó un ciclo automático completo de oro: compra de 100.000, recepción en baúl I y anuncio a 24 horas. La compra automática de alimento y recuperación tras reinicio siguen pendientes de validación en juego.

En 0.12.29, la comprobación de una compra de alimento ambigua se aplaza y vuelve a intentarse sin repetir la compra. Si la búsqueda previa encuentra alimento igual, intenta recogerlo en lugar de comprarlo. Estos cambios están probados en simulación y pendientes de validación instalada.

En 0.12.30, la compra de apoyo a la alianza omite las búsquedas de paquetes antes y después de cada compra: comprueba la desaparición del anuncio y el descuento exacto para continuar. Una compra incierta queda pendiente sin repetirse. La compra para curación conserva su comprobación de paquetes. La nueva ruta rápida está probada en simulación y pendiente de validación en juego.

En 0.12.31, el módulo de oro seleccionado funciona al activar el bot sin otro interruptor; las nuevas ofertas se limitan a anillos de nivel 1. La recogida periódica de utilizables y la pausa de Circo tras tres listas fallidas están probadas en simulación, pendientes de validación instalada. Con la versión anterior instalada en CassiusFerox se observó la compra, recepción y anuncio a 24 horas de un anillo de 300.000; no se observó un ciclo de 500.000.

En 0.12.32, la compra de apoyo se limita a tres alimentos confirmados por ciclo de oro. Las compras inciertas no cuentan ni se repiten. La limitación está probada en simulación y pendiente de validación en juego.

En 0.12.34, la curación reconoce alimentos por su efecto sin descartar los de nivel superior, y aplaza los errores de acceso a paquetes o baúl. Las curaciones sin confirmar no se repiten con el mismo objeto. La web explica las paradas y cómo detener el bot. Comprobado en simulación; pendiente de validar instalado en juego.

En 0.12.35, misiones puede visitar el Panteón sin activar Arena, y PvE no espera a Arena cuando ese módulo está desactivado. Las combinaciones están comprobadas en simulación; su funcionamiento en personajes de nivel bajo sigue pendiente de validar en juego.

En 0.12.36, la selección de rivales reutiliza un índice en memoria para calcular victorias, derrotas, daño y experiencia, sin cambiar la ordenación ni los tiempos de espera del juego. Está comprobado en simulación; falta validarlo instalado.

En 0.12.37, el generador acepta niveles 1–99; PvE exige nivel real visible suficiente y la expedición comprueba el nombre y la posición del enemigo. Si no coinciden, se aplaza. Un informe de mazmorra desconocido pausa ese módulo hasta revisión y conserva la última cuenta de derrotas sin usarla como una racha continua. Pruebas simuladas; pendiente de validación instalada y de comprobar variantes reales de nombres y navegación.

En 0.12.38, el panel evita volver a guardar una lista de rivales idéntica durante la misma carga y omite las actualizaciones visuales periódicas mientras la pestaña está oculta. Al volver a verla, actualiza el panel; el ciclo de juego mantiene su temporizador. Comprobado en simulación, sin medición de batería ni validación instalada o en móvil real. La revisión de GladiusBot sirvió como referencia general de gestión de pestañas y tareas; no se incorporó su código.

En 0.12.39, el panel detecta cambios del historial y estadísticas por su tamaño, sin serializar todo el historial en cada revisión visual. Un resultado de combate también actualiza la pestaña de estadísticas. Los registros se añaden sin modificar los anteriores y el reinicio invalida el panel. Probado en simulación; pendiente de validación instalada y medición en móvil.

En 0.12.40, la búsqueda de ofertas de oro recorre páginas del mercado cuando no encuentra una oferta válida en la actual. Conserva la página y el orden de la oferta elegida para volver antes de comprar y comprobar el resultado. Si la paginación o el orden no son verificables, no compra ni confirma una compra incierta. Sigue eligiendo la oferta válida más cara de la primera página que contiene alguna, no necesariamente la más cara de todo el mercado. La idea de recorrer páginas se contrastó con GLDbot; las comprobaciones y el código son propios. Probado en simulación; falta validar instalado y en móvil. No se han medido mejoras de velocidad.

En 0.12.41, si falta el enlace a Circo tras visitar misiones, el planificador deja continuar a PvE y espera antes de volver a revisar el Panteón. Si los temporizadores de Arena no se reconocen, también puede visitar misiones sin asumir que hay un combate disponible. Una búsqueda de alimentos de apoyo aplazada deja continuar al oro, salvo que exista una compra pendiente. Estas correcciones están probadas en simulación; no se ha confirmado que expliquen un atasco observado ni se han validado instaladas. Ante CAPTCHA o verificación sigue deteniéndose y requiere intervención humana.

En 0.12.42, históricamente se admitieron objetos individuales identificables de cualquier nivel y tipo permitido. Tras confirmar el anuncio se esperan cinco segundos antes de revisar de nuevo. La búsqueda previa se detiene al hallar un paquete idéntico y reutiliza cálculos de espacio y tarifa. Probado en simulación; sin medición de velocidad ni validación instalada de objetos adicionales.

En 0.12.43, las ofertas nuevas se limitan a objetos de nivel 1 o utilizables identificados de cualquier nivel. Las operaciones iniciadas en versiones anteriores conservan su comprobación de identidad para permitir terminarlas. Mantiene reserva, tarifa y exclusiones de materiales y botín reservado. Comprobado en simulación, pendiente de validación instalada.

En 0.12.44, si la compra de oro no se confirma por saldo y mercado, el bot comprueba automáticamente los paquetes sin volver a comprar. Solo continúa si había una búsqueda previa vacía y aparece una coincidencia única del mercado; si sigue sin poder identificarla, aplaza la comprobación. Esto depende de que la búsqueda del juego muestre el objeto y no garantiza resolver todas las ambigüedades. Probado en simulación; pendiente de validación instalada.

También intenta cerrar avisos informativos de logro, título o nivel cuando el control presenta una función de cierre reconocible. No automatiza cofres ni selección de recompensas; si el aviso no coincide, usa la recuperación anterior. Controles probados en simulación, pendientes de observar en juego. Las herramientas de forja de tipo 19 quedan excluidas de los paquetes de oro.

En 0.12.45, un control no verificable de mazmorra aplaza esa tarea y permite continuar las demás. Una cancelación enviada sin confirmación queda aislada sin repetirse. Si falla una reparación pero la pieza original o reparada se verifica en su ranura, la reparación se aplaza y el bot continúa. Si no puede comprobar la pieza, conserva la parada para evitar combatir sin equipo. Un aviso persistente mantiene el bot activo y reintenta la recuperación con intervalos, sin seguir actuando mientras el diálogo bloquea la pantalla. Probado en simulación; funcionamiento continuo durante 8–10 horas y recuperación instalada siguen sin verificar.

En 0.12.46, la curación y la recogida de utilizables esperan como máximo 15 segundos si el baúl I no llega a seleccionarse. El bot aplaza esa tarea, continúa la cola y conserva las referencias de curaciones o traslados sin confirmar para no repetirlos. Probado en simulación; falta validar selección de baúl y funcionamiento prolongado en juego.

En 0.12.47, cuando curación está activada y la vida es del 40 % o menos, el bot espera a recuperarla antes de iniciar nuevos combates, incluso si la curación está aplazada. Misiones y operaciones independientes pueden seguir. Probado en simulación; pendiente de validación en juego.

En 0.12.48, tras seleccionar el baúl I, curación espera cinco segundos antes de leerlo, incluso si la pestaña se marca activa inmediatamente. Esto reduce el riesgo de usar datos de la pestaña anterior. Probado en simulación; carga y contenido reales pendientes de validación en juego.

En 0.12.49, el generador solo inserta el código completo en la página si se abre su vista previa. El panel ocupa menos altura en pantallas estrechas y aumenta el texto de estado. No cambia las acciones ni los tiempos de autonomía del bot; pendiente de validación en móvil real.

En 0.12.33, los pasos de acceso a la zona y a la mazmorra tienen contadores independientes. Si una ruta realmente no progresa, solo se aplaza la mazmorra cinco minutos y las demás tareas continúan; el bot no cancela la instancia. La parada antigua por ruta repetida se recupera automáticamente. Probado en simulación; pendiente de validar instalado en juego.

En 0.12.25, cuando la página no muestra los puntos de vida en texto, el bot lee los atributos numéricos de la barra y rechaza valores inválidos. La barra se observó en el territorio de CassiusFerox; el cambio está pendiente de instalar y validar en juego.

El nivel que se escribe en el formulario es una declaración para filtrar requisitos; la web no lee la cuenta. Los rangos de nivel de los bichos proceden de guías comunitarias, incluida una publicación en el foro oficial de Gameforge. Las bandas de mazmorra se contrastan con una referencia comunitaria actual. Consulta [la investigación PvE](docs/investigacion-pve.md) para fechas, fuentes y discrepancias.

El bot comprueba la zona y el control de ataque de la posición elegida antes de atacar una expedición; muestra el nombre observado cuando está disponible. Para mazmorra valida la ruta observada, la zona y el modo que se seleccionó. Si algo no coincide, espera sin iniciar el ataque. No predice victorias y no se ha validado este flujo instalado en juego ni en un móvil real.

## Publicación

Web: https://gladibot.yampi.eu/los-dioses-te-sonrien/

El historial de rivales permanece en el almacenamiento local del navegador por personaje. El panel usa un índice temporal en memoria, reconstruido tras una recarga, y no elimina registros antiguos automáticamente. En Rivales se puede exportar el historial a JSON: contiene nombres de rivales y resultados, por lo que debe tratarse como información privada. El reinicio total elimina el historial de ese personaje tras confirmación; exportar no lo borra.

Para comparar el índice con el filtrado anterior sin datos de jugadores, ejecuta `node scripts/benchmark-rivals.mjs`. En Node 24.11.1 para Windows x64, con 100 rivales y mediana de siete ejecuciones, el filtrado y la creación del índice tardaron respectivamente 0,087/0,135 ms para 100 registros; 0,609/0,172 ms para 1.000; y 6,274/0,547 ms para 10.000. Son cifras locales, no mediciones del navegador ni una promesa de rendimiento en móviles.

Para la selección de combate, `node scripts/benchmark-combat-rivals.mjs` compara los cálculos completos con el índice. En esta máquina, Node 24.11.1 y 100 rivales, la mediana con 10.000 registros fue 6,167 ms mediante filtrado, 2,019 ms creando el índice y 0,007 ms reutilizándolo. Es una medición sintética local, no mide tiempos de red ni de combate.

GitHub Actions ejecuta `pnpm test`, genera el userscript y construye Astro. Después publica el commit comprobado en `ci/production`, solicita el despliegue a Dokploy, espera el resultado y comprueba la web. El despliegue directo por push de Dokploy debe seguir desactivado. El secreto `DOKPLOY_API_KEY` actual pertenece a la cuenta propietaria y caduca el 12 de febrero de 2027; sustituirlo por una credencial limitada al servicio cuando esté disponible. La ruta base está definida en `astro.config.mjs`.

El flujo se ejecuta al hacer push a `main` y también puede iniciarse manualmente desde la pestaña Actions.

## Límites de seguridad

- No gasta rubíes/diamantes ni usa opciones premium o reduce tiempo.
- Se detiene ante CAPTCHA o una verificación.
- Los ciclos pendientes de comida y oro se comprueban antes de iniciar acciones nuevas.
- No vender, destruir ni transferir materiales de forja, pergaminos, herramientas o botín reservado.
- Ciertas transferencias requieren Crazy Addon. El userscript no invoca Forge Master; la convivencia no está validada.

## Enlaces de instalación

La web puede mostrar un enlace HTTPS copiable para instalar la configuración elegida. El enlace contiene nivel, módulos y objetivos; no incluye credenciales. El servicio valida esa configuración y entrega el userscript. Un enlace antiguo usa la versión del servicio desplegada en ese momento. Conserva la descarga local como alternativa. La instalación mediante enlace depende del gestor y no se ha validado en móvil real.

El Dockerfile prepara la web y el servicio Node para ejecutarlos juntos en el VPS; `PUBLIC_INSTALL_ORIGIN=same-origin` habilita los enlaces durante la compilación. La aplicación escucha en el puerto 3000 y necesita un proxy HTTPS. Actualiza la web y el servicio juntos cuando cambien los fragmentos o el catálogo. Sin configurar el origen, la web estática oculta el enlace y conserva la descarga local.

## Reinicio de mazmorra (0.12.2)

Tras el número de derrotas consecutivas confirmadas contra el mismo enemigo elegido en el formulario (1–10; por defecto 3), el bot intenta cancelar la mazmorra configurada una sola vez. Si aparece el formulario de entrada, espera disponibilidad y vuelve a iniciarla con la dificultad elegida. Los resultados ambiguos no cuentan; si no puede verificar la cancelación se detiene. El botón de cancelación se observó en s64-es; el ciclo completo solo se ha probado en simulación y queda pendiente de validación instalada.

## Paquetes de oro (0.12.4)

En 0.12.70, la búsqueda de objetos de oro revisa como máximo las dos primeras páginas, comenzando por la más reciente. Una coincidencia única en la primera página tiene prioridad; varias coincidencias en la misma página son ambiguas. La referencia previa cubre solo esas páginas y presupone el orden LIFO; no demuestra ausencia en páginas antiguas. Si hay páginas sin revisar, una compra incierta no se confirma solo por encontrar un paquete. Requiere validación instalada.

El módulo admite ofertas de 100.000 a 1.000.000 de oro, sin limitarse a importes fijos. Selecciona la oferta válida más alta que deje una reserva de 100.000 después de compra y tarifa verificada, y anuncia el objeto al mismo precio durante 24 horas. Se conservan las demás comprobaciones de identidad y de operación pendiente. Este intervalo ampliado está probado en simulación; su aceptación y reventa en juego quedan pendientes de validar.

## Objetos de nivel 1 (0.12.5)

Admite objetos de nivel 1 de cualquier tamaño que quepan en el baúl I, salvo materiales, pergaminos, herramientas y botín reservado. Para objetos de varias casillas exige comprobar un hueco rectangular visible antes de comprar y de trasladar. Reanuncia por el precio pagado durante 24 horas. Validado en simulación; traslado y reventa de objetos grandes no verificados en juego.
## Fundición experimental 0.12.8

El generador permite activar fundición y elegir cristal, tintura o equipo verde/azul. En cristal comienza por Servius, observado en esta cuenta; revisa un prefijo por ciclo y recorre sus páginas de resultados hasta un máximo de 50. Solo considera equipo de expedición o mazmorra, no comida, materiales, herramientas, recetas ni calidad púrpura o superior. Usa Crazy Addon para traslado a baúl II, guarda recursos de huecos terminados y conserva 100.000 de oro al iniciar una fundición. Si un traslado, recogida o pago no se confirma, bloquea esa operación sin repetirla. La acción en juego es irreversible.

La secuencia automática se ensayó en simulación con DOM simplificado. En s64-es se observaron traslados e inicios de fundición de equipo Servius y retorno a expedición y mazmorra con 0.12.8. **Aún no se han confirmado los materiales producidos ni su recogida automática**, y otras cuentas y prioridades siguen sin validar. Puede no funcionar si cambian selectores, identificación del objeto o respuesta del servidor. La web y el servicio de enlaces deben actualizarse juntos cuando se use el servicio de instalación.

## Búsqueda de paquetes (0.12.10)

Una operación de oro pendiente al actualizar requiere revisión manual. En s64-es se observó que el filtro por nombre también muestra otros objetos y que los enlaces de paginación pueden llevar números repetidos. El bot compara la identidad y el origen de cada resultado, construye enlaces con un único número de página y detiene la operación si recibe páginas ambiguas o repetidas. Solo retira un objeto de oro si encuentra una coincidencia única en las páginas revisadas. Fundición también rechaza páginas ambiguas. La respuesta del filtro y la navegación limpia a la página 2 se observaron en el juego; la recuperación y reventa automáticas completas de esta versión solo se han probado parcialmente en simulación y siguen pendientes de validación instalada. No se ha confirmado que el filtro incluya todas las coincidencias existentes.

## Recuperación de avisos (0.12.11)

Ante un aviso no reconocido en los cuadros del juego que el bot detecta, vuelve una vez a una página segura para intentar retirarlo y continuar. Conserva las operaciones pendientes y no confirma sus resultados por recargar. Si el aviso persiste se detiene para evitar un bucle; ante CAPTCHA o indicios de verificación pide intervención. La recuperación se ha probado en simulación, no con todos los avisos reales. Los diálogos nativos del navegador pueden bloquear JavaScript y no están cubiertos.

## Refinamiento experimental (0.12.12)

En 0.12.70, si Crazy Addon confirma falta de materiales estándar y Ceres, se cancela la ranura y se recupera el paquete del banco para reequipar la pieza original. El ciclo termina solo al comprobar la pieza en su ranura. La cancelación y el refinamiento con reequipamiento se observaron manualmente en ComesAgapitus; la automatización modificada necesita validación instalada.

Módulo opcional apagado por defecto. Vigila solo el equipo del personaje principal y selecciona una pieza con refinamiento del 50 % o menos. Utiliza el baúl III vacío, un hueco del banco de trabajo, oro dejando 100.000 de reserva y materiales del depósito estándar o Ceres mediante Crazy Addon. Solo inicia cuando la vista previa indica refinamiento final del 100 %. Recupera el paquete del banco y verifica que la pieza se equipa en su ranura original antes de continuar otras tareas. Una operación ambigua detiene el bot y conserva el estado para revisión; si no hay hueco o la tarifa no es verificable antes de pagar, intenta reequipar la pieza original.

En s64-es se comprobó manualmente el ciclo completo de unas botas: 1.000 de oro, 1 cobre, 30 tinturas de resistencia y 6 pociones de percepción estándar, además de refinamiento, paquete y reequipamiento confirmados. Esos importes no son universales. En la 0.12.13 se corrige una alternancia entre los baúles I y III y se programa la visita a Visión general para revisar el refinamiento. El ciclo automático solo se ha ensayado con un DOM simulado y requiere validación instalada; el filtro de paquetes no garantiza que estén representadas todas las coincidencias. Si el recurso o la identificación no se confirman, puede quedar una pieza fuera del personaje y es necesaria intervención manual.

Durante la supervisión de la 0.12.13, una pieza se retiró y sus recursos se cargaron, pero el ciclo se detuvo porque Crazy Addon restableció el selector de calidad. La pieza se reparó y reequipó manualmente en su ranura, con refinamiento al 100 %. La 0.12.14 conserva la calidad solicitada antes de cargar y permite cerrar una operación bloqueada solo tras verificar la pieza en su ranura; la corrección necesita validación instalada.

En una prueba de la 0.12.14, el bot retiró otro anillo y quedó detenido porque el menú de la ciudad estaba cerrado. El anillo se devolvió manualmente a la misma ranura sin repararlo. La 0.12.15 intenta abrir la ciudad antes del banco y, si no puede llegar, intenta reequipar la pieza original; queda pendiente validar el ciclo instalado.

En la prueba instalada de 0.12.15, el banco reparó el anillo, pero la búsqueda no reconoció el origen del paquete porque el texto incluía espacios iniciales. El anillo reparado se recogió y reequipó manualmente al 100 %. La 0.12.16 corrige esa comparación; la recuperación automática completa queda pendiente de validar instalada.

En la supervisión de 0.12.16, una armadura se detuvo antes de iniciar porque el banco mostraba el porcentaje añadido (64 %), no el porcentaje final. La armadura se refinó y reequipó manualmente al 100 %. La 0.12.17 compara el valor final previsto con el máximo leído de la pieza antes de retirarla; queda pendiente validar el ciclo automático instalado.

## Filtro de paquetes (0.12.18)

Para recuperar equipo de oro o refinamiento, se busca por un término del nombre y por tipo cuando este se reconoce. Se conserva la comparación completa de identidad y origen y se revisan todas las páginas antes de mover una coincidencia única. Si la búsqueda precisa no encuentra la pieza, se vuelve a buscar con el nombre completo y todos los tipos. En una prueba manual en s64-es, la búsqueda del nombre completo de unas botas devolvió más resultados; el término «Lulus» devolvió una coincidencia y «Elíseos», dos. No se movió esa pieza durante la prueba. El ciclo automático de recuperación con este filtro no está validado instalado.

## Versión 0.12.24

La mazmorra usa el acceso de la zona seleccionada y aplaza una instancia activa en otra zona sin cancelarla. Las operaciones de oro inciertas requieren revisión manual, sin repetir la compra. La compra de alimentos del mercado de alianza es una opción independiente, desactivada por defecto: requiere curación y puede gastar todo el saldo. Las compras confirmadas continúan automáticamente; las inciertas quedan pendientes sin repetirse. Crazy Addon sigue siendo necesario para recoger alimentos de paquetes. Las pruebas son simuladas; no garantizan aceptación del servidor ni un ciclo completo real.

### Comprobación de espacio en el mercado de alianza

La versión local calcula la cuadrícula lógica con las dimensiones de layout del baúl y usa la geometría visible para ubicar objetos, incluso con escalado. Comprueba huecos contiguos también para objetos de una casilla y rechaza posiciones ambiguas o solapadas. Las pruebas son simuladas: falta verificar una compra y el traslado completos en el juego, incluida la carga del baúl.

## Cambios locales: oro y Turma

En la versión histórica 0.12.31, las nuevas ofertas de oro usaban anillos de nivel 1 entre 100.000 y 1.000.000 y mantenían la reserva y la tarifa. Tras tres búsquedas sin rival reconocible, Turma Provinciarum se aplaza cinco minutos y las demás tareas continúan. Pendiente de validación en juego.

Con curación activada, el bot revisa periódicamente la categoría Utilizable y traslada un objeto al baúl I cuando hay espacio verificable. La recogida no filtra por nivel ni consume el objeto; la curación identifica alimentos por su efecto, sin descartar niveles superiores; una curación incierta no se repite con el mismo objeto. Los traslados inciertos no se repiten. Pendiente de validación del nuevo flujo en juego.

En 0.12.50, las revisiones manuales de operaciones inciertas ceden automáticamente. Los resultados desconocidos no se cuentan como éxitos; la pieza de reparación pendiente y las ofertas identificadas se conservan para evitar repeticiones. CAPTCHA e identidad siguen deteniendo el bot. Probado en simulación; autonomía prolongada en el juego pendiente.

En 0.12.51, el aviso de subida de nivel observado puede aceptarse aunque su botón no tenga un atributo onclick; la prueba reproduce su estructura y contenido. Pendiente de confirmar el cierre en el juego real.

En 0.12.52, avisos reconocidos de objetivos, logros, títulos y baúles se cierran con Aceptar, Cerrar, Continuar u OK. La estructura del aviso de objetivo se ha simulado a partir de la captura; selectores y textos de avisos reales pendientes de comprobar.

En 0.12.53, el aviso observado de pieza de disfraz se cierra con No para continuar el ciclo. Su HTML se ha probado en simulación; falta comprobarlo instalado en el juego.

En principal 0.12.54 y beta 0.5.6, el principal cede el control a la beta tras finalizar acciones pendientes y lo recupera al detenerla. La beta intenta acceder a ciudad si no ve al alquimista y aplaza tras esperar rutas o baúles. No se ha confirmado una venta real.

Beta 0.5.7: búsqueda de pergaminos en baúl I antes de paquetes, comerciantes alternativos y retirada del módulo de mercado de alianza. La venta en juego requiere comprobación.

Beta 0.5.8: si hay menos de 1.000 de oro y subasta o fundición activas, busca un pergamino para evitar depender de una puja detectable.

En la versión 0.12.56 el bot comprueba la participación de Circo Turma cada hora; si está en pasivo, sigue con Arena y las demás tareas. El botón «Comprobar estado de Turma» adelanta la consulta sin cambiar la participación. Antes de curar o manipular equipo comprueba la selección de batalla estándar del gladiador. También reduce lecturas y guardados repetidos. Probado en simulación; pendiente de validar instalado en el juego.

Paquetes de oro: busca ofertas de nivel 1 con precio superior a 100.000, sin límite máximo fijo; excluye utilizables y bienes de forja y mantiene 100.000 de reserva más tarifa. Acepta objetos vinculados al personaje sin exigir un aviso que el juego no muestre y recorre páginas de paquetes. Probado en simulación; pendiente de validar instalado.

En 0.12.58 el planificador revisa tareas cada 1,5 segundos y limita la navegación a una acción cada 3 segundos. Mantiene esperas y comprobaciones de operaciones inciertas. Probado en simulación; la rapidez y el consumo reales siguen pendientes de medir.

En 0.12.59, oro conserva las operaciones que avanzan y omite temporalmente ofertas con paquetes idénticos previos. La búsqueda de alimentos recorre páginas y cede ante oro si su revisión anterior está aplazada. Reparación espera y comprueba el baúl III; las búsquedas y paginaciones de mercado y paquetes esperan respuesta antes de repetir una navegación. Probado en simulación; pendiente de validar instalado.

La 0.12.59 también recorre páginas de paquetes para recuperar la pieza reparada y buscar alimento. Reparación exige una coincidencia única tras revisar todas las páginas; curación busca un alimento trasladable antes de decidir que no hay. La navegación en curso no se repite mientras carga. Simulado; falta validar con Crazy Addon y juego real.

La 0.12.60 reconoce nombres de expedición abreviados mediante el nombre completo del tooltip, si coincide el prefijo. Si Arena figura disponible pero no llega a combatir, PvE puede continuar tras 30 segundos. Una vigilancia recarga mediante GET una página segura tras 90 segundos sin progreso o desajustes repetidos de expedición y limita las recargas a una cada cinco minutos; no actúa ante CAPTCHA ni repite deliberadamente operaciones pendientes. Simulado; pendiente de validar instalado.

La 0.12.61 reserva una casilla del baúl I durante la recogida periódica y aplaza su revisión diez minutos cuando no queda espacio adicional; la curación urgente puede usarla. Evita recoger utilizables mientras se espera curación con vida baja, permite al módulo de oro avanzar si el mercado de comida está desactivado y evita navegar entre arenas mientras ambas esperan. Comprobado en simulación; pendiente de validar instalado en juego.

La 0.12.62 espera informes de combate incompletos, reconoce como derrota la victoria de un defensor identificado y confirma la cancelación aunque la entrada esté deshabilitada por espera. El reinicio al límite está comprobado en simulación; un informe real de derrota y el ciclo completo siguen pendientes de validación en juego.
# Cambios 0.12.64

Versión 0.12.69: un pendiente reparado llegó al baúl III desde paquetes con `data-container-number` ausente; la comprobación quedó bloqueada en `collect`. La corrección admite ese atributo ausente únicamente para la pieza reparada identificada y permite reanudar la comprobación sin repetir recogida. Pruebas simuladas; reequipamiento real pendiente.

Versión 0.12.68: una revisión anterior exigía que todos los objetos declarasen el baúl III, incluso si la pieza de reparación estaba identificada allí. El cambio acepta esa pieza si es única, coincide con la identidad guardada y declara el contenedor III; confirma el reequipamiento desde la ranura. No se reprodujo el fallo original en vivo y el ciclo completo sigue pendiente de validar instalado.

Versión 0.12.67: mientras exista una reparación pendiente, incluso bloqueada, la cola no procesa otras tareas ni fundición. Los efectos de fundición pendientes se conservan sin repetir y se revisan tras resolver la reparación. Probado en simulación; pendiente de instalación y validación de reparación completa en juego.

Versión 0.12.66: reintenta seleccionar el baúl III y reanuda automáticamente etapas seguras bloqueadas por falta de confirmación del baúl. No reenvía pagos, traslados ni acciones de resultado incierto. Probado en simulación; no demuestra que el ciclo real de reparación se complete.

La versión 0.12.65 busca la pieza reparada desde la primera página y recoge la primera coincidencia inequívoca sin recorrer las siguientes. Varios objetos coincidentes en la misma página bloquean la recogida. Si el baúl no se confirma antes de enviar la pieza al banco, intenta devolver la pieza original. El orden reciente se observó para paquetes con la misma duración; no se ha demostrado para todas las categorías o duraciones. Pendiente de validación instalada.

La reparación comprueba huecos contiguos en el baúl III y apunta al espacio libre, incluso si hay otros objetos. Las búsquedas previas de oro y alimento para curación terminan al encontrar una coincidencia. Un vigilante de PvE intenta recuperar la navegación tras cinco minutos disponibles sin bajar puntos, pausando su reloj durante operaciones pendientes. Pruebas simuladas; quedan pendientes ciclos reales con baúles parcialmente ocupados y recuperación de atascos.


En 0.12.71, el generador admite nivel 102, Mina y sus cuatro rivales, y Externsteine avanzada. En Externsteine prioriza al Pastor del Árbol y omite los tres fanáticos para acortar la ruta; comprueba el nombre de la instancia. La ruta completa y la automatización instalada requieren validación en juego.

En 0.12.72, la instancia de Externsteine se identifica por el elemento de nombre real del juego, que aparece unido al texto de apertura; la cancelación también lee ese elemento. Pendiente de validación automática instalada.
# Sincronización opcional de taberna

En el configurador, «Participar en la taberna» está desactivado por defecto. Si se selecciona, el panel ofrece un botón que publica nombre, servidor y nivel en `https://taberna.yampi.eu`, visibles para todos. Solo se envían desde el navegador al pulsarlo. Se genera y conserva localmente un identificador aleatorio por personaje y servidor para actualizar el mismo registro; si se borran los datos del navegador se crea otro. No se envían contraseñas, cookies ni URL de la sesión. El backend trata los perfiles como declarados, no como cuentas verificadas. La publicación con el userscript 0.12.77 instalado aún requiere validación real.

A partir de **0.12.78**, el configurador añade también la casilla opcional «Chat de alianza IA (Taberna · opcional)», desactivada por defecto y no obligatoria. Si se marca, el bot escucha menciones `@TuPersonaje` en la pestaña Alianza (`#chat_guild`), consulta `https://taberna.yampi.eu/api/chat/trigger` con deduplicación y tope anti-bucle, recoge la respuesta encolada en `/api/outbox`, la envía solo por el canal de alianza (`window.chat.sendMessage()`) y confirma `/api/outbox/ack`. Ofrece un botón de pausa/activación en el panel.

En 0.12.75, el botón reemplaza identificadores locales con formato inválido y genera el hexadecimal sin depender de conversiones modificables por la página. Pendiente de comprobar en la instalación afectada.

En 0.12.76, la generación también evita depender de `Array.from`, que puede estar modificado por la página; pendiente de validar instalado.

En 0.12.88, el generador admite nivel 104 y Campamento Teutón, con sus cuatro rivales. Una victoria manual contra Bárbaro fue observada en s64-es; la automatización instalada requiere validación en juego.


El generador y el servicio de instalación admiten cualquier nombre sin comprobar pertenencia a una alianza. El bot principal y la extensión permiten servidores de Gladiatus sin filtrar país; las funciones dependen del idioma y de la interfaz y no se han validado en todos los servidores. Los datos siguen aislados por personaje y servidor.
# Editor y recuperación (desarrollo local)

La espera de cuenta auxiliar permite mantener el control remoto activo con todos los módulos de juego desactivados. El panel ofrece «Preparar cuenta auxiliar»; los cambios se aplican al guardar. El bot continúa revisando órdenes y operaciones pendientes, sin iniciar tareas nuevas mientras permanece en espera. Esta opción está en desarrollo local y aún no está publicada ni validada instalada.

El editor de la extensión conserva el desplazamiento al cambiar opciones y detiene la cola mientras está abierto; al cerrarlo, el bot conserva su estado activo o pausado. Una reparación bloqueada antes del pago puede comprobar si la pieza original sigue equipada sin repetir movimientos ni pagos. Estas mejoras están probadas en simulación y pendientes de publicación y validación instaladas.


Desarrollo: búsqueda opcional de Gaius y Marcellus y coordinación de pujas por reserva en el gestor local. La nueva coordinación requiere un gestor actualizado y bots compatibles; ante fallo del gestor, las pujas coordinadas se aplazan. Las versiones anteriores no participan en las reservas. Pendiente de publicación, instalación y validación real de las pujas.


Auditoría de equipo en desarrollo: las capturas distinguen ranuras equipadas de contratos, conservan atributos anidados de piezas refinadas y registran solo equipo en el baúl visible. La telemetría de herrería muestra la receta vista y si el control de inicio parece habilitado; no automatiza fabricación. Pendiente de prueba instalada y de ciclo completo de forja y equipo.
# Escaneo remoto de equipo

El escaneo de gladiador y mercenarios se revisa periódicamente. Si un paso no avanza durante 60 segundos, se cancela el escaneo, se comunica el fallo al gestor cuando hay conexión e identidad verificada y se libera el resto del bot. La puja enviada y el movimiento de equipo solo se consideran confirmados cuando aparece evidencia observable; un resultado incierto requiere comprobación y no demuestra éxito.
