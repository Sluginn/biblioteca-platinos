"""Lee lo que guarda Cemu: minutos jugados y partidas, y qué figuras tiene en el portal. Solo lectura."""

import ctypes
import datetime
import os
import struct
import xml.etree.ElementTree as ET
from pathlib import Path


def buscar_mlc(carpeta_cemu=""):
    """Encuentra la carpeta mlc01, donde Cemu guarda partidas y tiempo de juego.

    Cemu usa la carpeta "portable" que haya junto a Cemu.exe. Si no hay, usa la de Windows.
    """
    posibles = [Path(os.environ.get("APPDATA", "")) / "Cemu"]
    if carpeta_cemu:
        posibles = [Path(carpeta_cemu) / "portable", Path(carpeta_cemu)] + posibles
    base = next((carpeta for carpeta in posibles if (carpeta / "settings.xml").is_file()), posibles[-1])
    try:
        elegida = ET.parse(base / "settings.xml").getroot().findtext("mlc_path")
        if elegida:
            return Path(elegida)
    except (OSError, ET.ParseError):
        pass
    return base / "mlc01"


def tiempo_jugado(mlc):
    """{título: {minutos, veces, ultima}} a partir de PlayStats.dat."""
    try:
        datos = (mlc / "usr/save/system/pdm/80000001/PlayStats.dat").read_bytes()
        cantidad = min(struct.unpack_from(">I", datos)[0], (len(datos) - 4) // 20)
    except (OSError, struct.error):
        return {}
    juegos = {}
    for n in range(cantidad):
        titulo, minutos, veces, _, ultimo_dia = struct.unpack_from(">QIHHH", datos, 4 + n * 20)
        ultima = datetime.date(2000, 1, 1) + datetime.timedelta(days=ultimo_dia)
        juegos[f"{titulo:016x}"] = {"minutos": minutos, "veces": veces, "ultima": ultima.isoformat()}
    return juegos


def en_el_portal(figura):
    """¿Está ahora esta figura en el portal de Cemu?

    Cemu tiene abierto su archivo todo ese rato, por si el juego quiere escribir en él.
    Aquí se pide leerlo con la condición de que nadie más pueda escribir: si Cemu lo
    tiene abierto, Windows contesta que no.
    """
    if os.name != "nt":
        return False
    LEER, COMPARTIR_SOLO_LECTURA, SI_EXISTE = 0x80000000, 1, 3
    NO_ABIERTO, LO_USA_OTRO = ctypes.c_void_p(-1).value, 32
    kernel32 = ctypes.WinDLL("kernel32", use_last_error=True)
    kernel32.CreateFileW.restype = ctypes.c_void_p
    archivo = kernel32.CreateFileW(str(figura), LEER, COMPARTIR_SOLO_LECTURA, None, SI_EXISTE, 0, None)
    if archivo == NO_ABIERTO:
        return ctypes.get_last_error() == LO_USA_OTRO
    kernel32.CloseHandle(ctypes.c_void_p(archivo))
    return False


def carpeta_partida(mlc, titulo):
    return mlc / "usr/save" / titulo[:8] / titulo[8:]
