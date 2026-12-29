# Biblioteca de platinos

**[Ver la web](https://sluginn.github.io/biblioteca-platinos/)**

Web estática para seguir mi progreso hacia el platino o el 100 % de cada juego, con un ranking de mis personajes más usados. HTML, CSS y JavaScript, sin librerías.

## Archivos

| Archivo | Qué contiene |
|---|---|
| `index.html` | La estructura de la página |
| `css/estilos.css` | El diseño, con modo claro y oscuro |
| `js/datos.js` | Carga los datos, calcula los porcentajes y guarda los cambios |
| `js/pintar.js` | Convierte los datos en HTML |
| `js/hoy.js` | Propone qué jugar hoy, según lo que llevas |
| `js/ruta.js` | Pinta la ruta al platino de cada juego |
| `js/completo.js` | Pinta el 100 % de los juegos que lo llevan aparte del platino |
| `js/tierlist.js` | La tier list de cada juego: pintarla y mover personajes |
| `js/ranking.js` | Calcula y pinta el ranking de personajes |
| `js/app.js` | El arranque y lo que pasa al pulsar cada cosa |
| `datos/juegos.json` | Los juegos y sus objetivos |
| `datos/progreso.json` | Los objetivos conseguidos y las casillas de la ruta, con su fecha, y las cuentas del 100 % |
| `datos/partidas.json` | Horas jugadas y uso de cada personaje; lo escribe el programa |
| `datos/personajes.json` | Nombre, elemento e imágenes de cada personaje |
| `datos/tierlists.json` | Las tier lists, con cada fila ordenada del mejor al peor |
| `datos/apodos.json` | El apodo con el que se le pide cada personaje a Zero |
| `datos/ejemplo.json` | Datos inventados para el botón «Ver un ejemplo» |
| `img/` | Carátulas, logos, fondos, elementos y personajes |
| `programa/` | Lo que lee Cemu y Steam y actualiza los datos (Python) |

## Verla en tu PC

El navegador no deja leer los `.json` si abres `index.html` con doble clic. En Visual Studio Code, usa la extensión **Live Server**.

## Actualización automática

Abre `programa/iniciar.bat` antes de jugar. Necesita Python. El programa:

- lee en Cemu y en Steam los minutos jugados a cada juego;
- marca los logros de Steam con la fecha en que los conseguiste;
- mide cuánto usas cada personaje en cada juego, para el ranking;
- lee el nivel, el oro y las mejoras de cada figura, y marca los objetivos que dicen «Se marca solo»;
- lee en la partida de Swap Force los capítulos pasados, con sus estrellas y su dificultad, y los marca;
- abre la web en `http://localhost:8765`, donde lo que marques se guarda solo;
- guarda copias de las partidas, para averiguar cómo apunta cada juego los capítulos;
- si `publicar` es `true`, sube los cambios a GitHub cuando dejas de jugar;
- si llega una versión nueva suya con un `git pull`, se reinicia solo. Antes prueba que arranca; si no, sigue con la que tenía.

La primera vez crea `programa/config.json` con las carpetas. Si Cemu está en modo portable, pon su carpeta en `carpeta_cemu`.
Si en el PC se usan varias cuentas de Steam, pon el número de la tuya en `cuenta_steam`. El programa te dice cuáles hay y no mira las demás.
Para que arranque con Windows, sin ventana: pulsa Win+R, escribe `shell:startup` y crea ahí un acceso directo a `pyw "C:\ruta\programa\actualizar.py" --sin-abrir`. Con él en marcha, `iniciar.bat` solo abre la web.

El programa solo lee los archivos de Cemu, de Steam y de las figuras; nunca los cambia. Para Steam no hace falta clave ni tener el perfil en público: los logros están guardados en el PC.

## Cambiar a una versión nueva de la web

Para no perder tu progreso, copia de la carpeta vieja a la nueva `datos/progreso.json`, `datos/partidas.json`, `datos/tierlists.json`, `programa/config.json` y `programa/estado.json`.
Si has añadido juegos desde la web, están en `datos/juegos.json`: pásalos también a la lista nueva.

## Actualización a mano

Sin el programa, pulsa **Editar progreso**, marca lo conseguido, pulsa **Guardar cambios** y pega cada texto en su archivo.

`progreso.json` tiene esta forma:

```json
{ "skylanders-giants": { "rumbletown-ranger": "2026-12-24" } }
```

El platino no se guarda: la web lo da por conseguido cuando están todos los demás objetivos.
El porcentaje es objetivos conseguidos entre objetivos totales; todos valen lo mismo.
Para que un objetivo imposible no cuente, añádele `"noDisponible": true` en `juegos.json`.
Los de contenido descargable llevan `"dlc": "Nombre"` y tampoco cuentan, igual que en el platino de PlayStation. Si quieres que cuenten, quítaselo.
Los que llevan `"oculto": true` salen tapados hasta conseguirlos o pulsar en ellos, para no destripar la historia. Con `"online": true` se avisa de que piden jugar con otros.
Marcar un objetivo da por hechos los de su lista `incluye`: terminar la historia incluye sus capítulos.

## Añadir más juegos

Pulsa **Editar progreso** y **Añadir juego**. El campo «Pestaña» agrupa los juegos: con más de un grupo salen las pestañas arriba, y con más de seis juegos, el buscador.

El aspecto de cada juego se pone en `juegos.json`. Todo es opcional:

| Campo | Para qué sirve |
|---|---|
| `imagen` | La carátula, con proporción 5:7 |
| `caja` | El color de la caja de la carátula |
| `logo` | El título, como imagen sin fondo |
| `fondo` | El paisaje de detrás |
| `foco` | Si en el paisaje ya sale el personaje, en qué punto del ancho está, de 0 a 1. El paisaje debe medir 1920 × 620, como los de Steam |
| `color` | El color de fondo mientras no hay paisaje |
| `noche` | El tono oscuro de la página, si no pega el azul |
| `plataforma` | Dónde se juega |
| `tierlist` | El nombre de su lista en `tierlists.json` |
| `personaje` | El personaje que sale hasta que haya uno más usado. Solo los juegos que lo tienen salen en el ranking |

Para que un juego de Steam se marque solo, pon su número en `steam` (está en la dirección de su tienda) y, como `id` de cada objetivo, el nombre interno del logro.

## Qué jugar hoy

De los juegos que tienes a medias, enseña tres propuestas. En los de Steam propone el logro pendiente con más `rareza`: el porcentaje de jugadores que lo tiene, apuntado en `juegos.json` el 26 de diciembre de 2026. En los demás, lo que toca en su ruta. No propone los ocultos, los de DLC ni los que piden jugar con más gente.

El último juego que has abierto sale el primero. Los demás, de más a menos gente que tiene ese logro.

## Ruta al platino

Un juego puede llevar en `ruta` una guía por pasos, con casillas para no repetir niveles. La tienen los once juegos. En los que no llevan un 100 % aparte se titula «Ruta al 100 %».

- `capitulos`: los niveles, con lo que hay que hacer en cada uno (`apuntes`, pares de título y texto) y, si hace falta, el tiempo de las 3 estrellas en contrarreloj (`tiempo`). Un juego sin orden fijo, como Outer Wilds, no los lleva: solo salen sus listas.
- `tramo`: cómo se llaman esos niveles si no son capítulos. Con `"misión"`, la web titula «Misión a misión».
- `pasos`: con `"porCapitulo": true`, el paso tiene una casilla por capítulo y sale como columna de la tabla. Si es una lista, como `["2", "3"]`, solo la tienen esos capítulos. Los demás pasos llevan su lista de `casillas`.
- En los juegos de Steam, una casilla con el `id` de un logro se marca sola al conseguirlo.
- `figuras`, las que hacen falta en los Skylanders; `nota`, una aclaración sobre los nombres; y `sinNumeros`, para que la tabla no numere los capítulos.
- `trofeos`: en ese paso, la casilla de cada capítulo es su propio trofeo (`trofeo`).
- `metas`: los objetivos que se cumplen al marcar cierto número de casillas. `{ "3": ["speed-demon"] }` quiere decir que con tres se consigue «Speed Demon».

La web enseña arriba el siguiente paso sin hacer. Las casillas se guardan en `progreso.json`, por ejemplo `"dificil:mount-cloudbreak": "2026-12-26"`, y marcan solas sus objetivos.

## 100 % del juego

El porcentaje grande es el del platino: solo cuenta los logros. Los Skylanders llevan además otro, con todo lo que se puede hacer en el juego: `completo`, en `juegos.json`.

- `estrellas`: las que da cada capítulo. Salen como una tabla, igual que la ruta, y `capitulos` dice qué pide cada una. La de `historia` es la del capítulo terminado, así que se marca sola con la ruta o con el logro.
- `partes`: lo demás. Con `total` se apunta con un número; con `paso` sale de un paso de la ruta, y `cada` dice cuánto vale cada casilla.
- `pasoEstrellas`: el paso de la ruta que da por hechas todas las estrellas de un capítulo.
- `resumen`, `nota` y `fuentes`: los textos.

Cada parte vale lo mismo, tenga 10 cosas o 266. En `progreso.json` las estrellas llevan fecha, `"estrella-desafios:mount-cloudbreak": "2026-12-29"`, y las cuentas, un número: `"cuenta:zonas-swap": 12`.

En Swap Force las estrellas de los capítulos se marcan solas: `programa/swapforce.py` explica cómo se lee la partida.

## Tier lists

Cada juego de Skylanders tiene la suya. En modo edición, un personaje se mueve de tres formas: arrastrándolo (en el móvil, manteniendo el dedo), pulsándolo y pulsando después su sitio, o eligiéndolo con Intro y moviéndolo con las flechas.

Las usa también Zero, mi asistente de voz: lee `datos/tierlists.json` en el PC y, en cada zona del juego, elige al primero de su elemento. Por eso hay que mover los personajes en `http://localhost:8765`, con el programa abierto; en la web pública el cambio se queda en el navegador.

El programa solo acepta listas con los mismos personajes que había, para no perder ninguno. Para añadir uno nuevo, escríbelo en la fila `Sin colocar`, con el nombre que tenga en `personajes.json`.

Se puede enlazar a una parte de la página: `#skylanders-giants/tierlist`. También valen `ruta`, `lista`, `completo` y `ranking`.

## Ranking

Cemu apunta cada minuto que juegas. El programa mira en ese momento qué figuras hay en el portal y les suma el minuto, en el juego que está abierto. Sabe cuáles son porque Cemu tiene abierto el archivo de cada una mientras está puesta.

El juego también guarda en la figura su tiempo, su nivel y su oro, pero solo de vez en cuando: por ejemplo, al terminar un nivel o al reunir bastante oro. Si la quitas o cierras el juego antes, eso se pierde. Por eso el tiempo se mide aparte; el nivel y el oro solo salen de la figura.

En Swap Force cada figura son dos mitades: cuentan como un solo personaje, con el tiempo de la mitad más usada.

Las imágenes están en `img/personajes/`, con el número de la figura como nombre, y en `mini/` hay una copia pequeña.
Las versiones especiales de una figura pueden tener su propia imagen: `16-6145.webp` es Spyro de la serie 2. Su número va en `personajes.json`, detrás del elemento: `"16": ["Spyro", "magia", ["6145"]]`. Sin ella sale la imagen normal.

## Créditos

Los juegos, sus personajes y sus imágenes son de sus creadores: Activision, Rockstar Games, Mobius Digital, Supergiant Games, CD PROJEKT RED y Techland. Este es un proyecto de aficionado, sin ánimo de lucro.

- Personajes, logos y fondos: [Portal Master Collection Vault](https://github.com/pinklemonade45/portal-master-collection-vault). El fondo de los personajes está quitado.
- Logo de Imaginators: [Skylanders Collector](https://github.com/karasu-huginn/skylanders_collector).
- Carátulas: [libretro-thumbnails](https://github.com/libretro-thumbnails) y, la de Swap Force, [PriceCharting](https://www.pricecharting.com/game/pal-wii-u/skylanders-swap-force).
- Logros, carátulas, logos y paisajes de los juegos de Steam: [Steam](https://store.steampowered.com/). Los textos del DLC de Outer Wilds están traducidos, porque Steam solo los tiene en inglés.
- Letras: [Lilita One](https://fonts.google.com/specimen/Lilita+One) y [Nunito Sans](https://fonts.google.com/specimen/Nunito+Sans), con licencia OFL.
