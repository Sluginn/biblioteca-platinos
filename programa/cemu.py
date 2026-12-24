"""Lee lo que guarda Cemu: minutos jugados y partidas. Solo lectura."""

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


def carpeta_partida(mlc, titulo):
    return mlc / "usr/save" / titulo[:8] / titulo[8:]
