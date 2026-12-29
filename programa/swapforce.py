"""Lee en la partida de Swap Force qué estrellas tiene cada capítulo y en qué dificultad se ha pasado. Solo lectura.

El juego no explica cómo guarda la partida. Esto se averiguó comparando copias de antes y después de
acabar un capítulo. El archivo va por bloques, uno detrás de otro: un resumen, los textos, los tipos de
objeto que usa y los objetos. Cada capítulo es un objeto de tipo CZoneInfoSave.
"""

import struct

ID = "skylanders-swap-force"
CAPITULOS = {
    "tutorial_b": "mount-cloudbreak",
    "ww1": "cascade-glade", "ww2": "mudwater-hollow", "ww3": "rampant-ruins", "ww4": "jungle-rumble",
    "brn1": "iron-jaw-gulch", "brn2": "motleyville", "brn3": "twisty-tunnels", "brn4": "serpents-peak",
    "fg1": "boney-islands", "winterkeep02": "winter-keep", "fg3": "frostfest-mountains", "fg4": "mesmeraldas-show",
    "verdant1": "fantasm-forest",
    "outlands01": "kaos-fortress", "outlands02": "motherly-mayhem", "finale01": "cloudbreak-core",
}
ESTRELLAS = 3 * len(CAPITULOS)
DIFICIL, PESADILLA = 2, 3  # 0 es Fácil y 1, Normal


def leer(datos):
    """{capítulo: (estrellas conseguidas, dificultad más alta)}, solo de los que se han pasado."""
    entero = lambda sitio: struct.unpack_from(">I", datos, sitio)[0]
    cabecera = struct.unpack_from(">12I", datos)
    if cabecera[10] != 0xFADA:
        raise ValueError("no es una partida de Swap Force")
    largo_entradas, _, largo_tipos, cuantos_tipos, largo_objetos, *_, largo_campos, _, _, _ = cabecera

    # El resumen: su tercer dato es la parte de las estrellas de capítulo que se tienen, de 0 a 1.
    sitio = 0x78 + entero(0x74)
    total = round(struct.unpack_from("<f", datos, sitio + 12)[0] * ESTRELLAS)

    textos, sitio = [], sitio + 24
    campos, donde = sitio + entero(sitio), sitio + 12
    for _ in range(entero(sitio + 4)):
        largo = entero(donde)
        textos.append(datos[donde + 4:donde + 4 + largo].split(b"\0")[0].decode())
        donde += 4 + largo

    tipos = campos + largo_campos
    nombres, donde = [], tipos + 24 * cuantos_tipos
    for n in range(cuantos_tipos):
        largo, _, _, cuantos_campos = struct.unpack_from(">4I", datos, tipos + 24 * n)
        nombres.append(datos[donde:donde + largo].split(b"\0")[0])
        donde += largo + 6 * cuantos_campos
    capitulo = nombres.index(b"CZoneInfoSave")

    sitio = tipos + largo_tipos
    sitio += entero(sitio)
    sitio += entero(sitio) + largo_entradas
    sitio += entero(sitio) + 4  # aquí empiezan los objetos
    final, pasados = sitio + largo_objetos, {}
    while sitio < final:
        tipo, largo = struct.unpack_from(">2I", datos, sitio)
        if tipo == capitulo:
            nombre, estrellas, _, dificultad = struct.unpack_from(">4I", datos, sitio + 8)
            zona = textos[nombre - 1].split("/")[-1]
            if zona in CAPITULOS and estrellas:
                pasados[CAPITULOS[zona]] = (estrellas, dificultad)
        sitio += largo
    return {id_: (separar(estrellas, pasados, total), dificultad) for id_, (estrellas, dificultad) in pasados.items()}


def separar(valor, pasados, total):
    """Qué estrellas son. Aún no se ha visto ningún capítulo con dos o tres, así que hay dos posibilidades:

    - cada bit del número es una estrella: 1 historia, 2 desafíos y 4 colecciones;
    - el número es cuántas hay, y con dos no se sabe cuál falta.
    El total del resumen dice cuál de las dos es.
    """
    if sum(estrellas.bit_count() for estrellas, _ in pasados.values()) == total:
        return {nombre for bit, nombre in ((1, "historia"), (2, "desafios"), (4, "colecciones")) if valor & bit}
    return {"historia", "desafios", "colecciones"} if valor == 3 else {"historia"}


def casillas(datos, juego):
    """Lo que esta partida demuestra, con los nombres que usa la web en progreso.json."""
    objetivos = {capitulo["id"]: capitulo["objetivo"] for capitulo in juego["ruta"]["capitulos"]}
    hechas = []
    for capitulo, (estrellas, dificultad) in leer(datos).items():
        hechas.append(objetivos[capitulo])
        hechas += [f"estrella-{estrella}:{capitulo}" for estrella in ("desafios", "colecciones") if estrella in estrellas]
        if dificultad in (DIFICIL, PESADILLA):
            hechas.append(f"{'dificil' if dificultad == DIFICIL else 'pesadilla'}:{capitulo}")
    return hechas
