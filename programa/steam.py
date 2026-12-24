"""Lee lo que guarda Steam en este PC: logros y minutos jugados.

Solo lectura. No usa internet ni ninguna clave, y solo mira la cuenta elegida.
"""

import re
import struct
from datetime import date
from functools import lru_cache
from pathlib import Path


def buscar_steam(carpeta=""):
    if carpeta:
        return Path(carpeta)
    try:
        import winreg
        with winreg.OpenKey(winreg.HKEY_CURRENT_USER, r"Software\Valve\Steam") as clave:
            return Path(winreg.QueryValueEx(clave, "SteamPath")[0])
    except (ImportError, OSError):
        return Path(r"C:\Program Files (x86)\Steam")


def cuentas(steam):
    """Los números de las cuentas que se han usado en este PC."""
    return sorted(carpeta.name for carpeta in steam.glob("userdata/[1-9]*") if carpeta.is_dir())


# ---------- Formatos de Steam ----------

def leer_binario(datos, inicio=0):
    """Convierte un .bin de Steam en diccionarios: (contenido, dónde acaba).

    Cada dato es un byte con su tipo, un nombre acabado en cero y su valor.
    """
    grupo, i = {}, inicio
    while i < len(datos):
        tipo, i = datos[i], i + 1
        if tipo == 8:  # fin del grupo
            break
        fin = datos.index(0, i)
        nombre, i = datos[i:fin].decode("utf-8", "replace"), fin + 1
        if tipo == 0:  # otro grupo dentro
            grupo[nombre], i = leer_binario(datos, i)
        elif tipo == 1:  # texto
            fin = datos.index(0, i)
            grupo[nombre], i = datos[i:fin].decode("utf-8", "replace"), fin + 1
        elif tipo in (2, 3, 4, 6):  # números de 4 bytes
            grupo[nombre], i = struct.unpack_from("<f" if tipo == 3 else "<i", datos, i)[0], i + 4
        elif tipo in (7, 10):  # números de 8 bytes
            grupo[nombre], i = struct.unpack_from("<q", datos, i)[0], i + 8
        else:
            raise ValueError(f"tipo de dato desconocido: {tipo}")
    return grupo, i


def leer_texto(texto):
    """Convierte un .vdf de Steam en diccionarios. Los nombres quedan en minúsculas."""
    raiz = {}
    abiertos, nombre = [raiz], None
    for valor, llave in re.findall(r'"((?:[^"\\]|\\.)*)"|([{}])', texto):
        if llave == "{":
            abiertos.append(abiertos[-1].setdefault(nombre, {}))
            nombre = None
        elif llave == "}":
            abiertos.pop()
        elif nombre is None:
            nombre = valor.lower()
        else:
            abiertos[-1][nombre], nombre = valor, None
    return raiz


@lru_cache(maxsize=64)
def _leer(ruta, modificado):
    if ruta.suffix == ".bin":
        return leer_binario(ruta.read_bytes())[0]
    return leer_texto(ruta.read_text(encoding="utf-8", errors="replace"))


def leer(ruta):
    """Lee un archivo de Steam. Si no ha cambiado desde la última vez, no lo repite."""
    try:
        return _leer(ruta, ruta.stat().st_mtime_ns)
    except (OSError, ValueError, IndexError, struct.error):
        return {}  # no existe o Steam lo está escribiendo: se leerá en la siguiente vuelta


# ---------- Lo que necesita la biblioteca ----------

def logros(steam, cuenta, juego):
    """{nombre interno del logro: fecha} de los que ya tiene la cuenta.

    Un archivo dice qué logros hay y en qué grupo y posición está cada uno.
    El otro, el de la cuenta, tiene un número por grupo: cada bit es un logro.
    """
    lista = leer(steam / f"appcache/stats/UserGameStatsSchema_{juego}.bin").get(str(juego), {}).get("stats", {})
    mios = leer(steam / f"appcache/stats/UserGameStats_{cuenta}_{juego}.bin").get("cache", {})
    hechos = {}
    for numero, grupo in lista.items():
        conseguidos = mios.get(numero, {})
        for posicion, logro in grupo.get("bits", {}).items():
            if conseguidos.get("data", 0) >> int(posicion) & 1:
                momento = conseguidos.get("AchievementTimes", {}).get(posicion)
                hechos[logro["name"]] = (date.fromtimestamp(momento) if momento else date.today()).isoformat()
    return hechos


def tiempo_jugado(steam, cuenta):
    """{número del juego: {minutos, ultima}} de la cuenta."""
    datos = leer(steam / f"userdata/{cuenta}/config/localconfig.vdf")
    for nombre in ("userlocalconfigstore", "software", "valve", "steam", "apps"):
        datos = datos.get(nombre, {})
    return {
        int(juego): {"minutos": int(d["playtime"]), "ultima": date.fromtimestamp(int(d["lastplayed"])).isoformat()}
        for juego, d in datos.items()
        if juego.isdigit() and int(d.get("playtime", 0)) and int(d.get("lastplayed", 0))
    }
