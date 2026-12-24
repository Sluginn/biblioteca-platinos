"""Lee los archivos .sky de las figuras. Solo lectura: nunca los modifica.

Formato: https://skylandersnfc.github.io/Docs/Skylander_Format
Un archivo son 64 bloques de 16 bytes. Desde el bloque 8 van cifrados con AES,
menos uno de cada cuatro. Los datos están por duplicado: vale la copia más nueva.
"""

import hashlib
import struct
from pathlib import Path

from cryptography.hazmat.primitives.ciphers import Cipher, algorithms, modes

FRASE = b" Copyright (C) 2010 Activision. All Rights Reserved. "

# Experiencia total necesaria para cada nivel, del 1 al 20.
NIVELES = [0, 1000, 2200, 3800, 6000, 9000, 13000, 18200, 24800, 33000,
           42700, 53900, 66600, 80800, 96500, 113700, 132400, 152600, 174300, 197500]

MEJORAS = 0b11_1111_1101  # camino elegido, 4 básicas, 3 del camino y gema del alma


def es_vehiculo(id_figura):
    return 3200 <= id_figura < 3300


def es_personaje(id_figura):
    rangos = [(0, 32), (100, 115), (404, 430), (450, 485), (502, 543), (601, 631),
              (1000, 1015), (2000, 2015), (3000, 3015), (3400, 3428)]
    return any(desde <= id_figura <= hasta for desde, hasta in rangos)


def crc16(datos):
    crc = 0xFFFF
    for byte in datos:
        crc ^= byte << 8
        for _ in range(8):
            crc = (crc << 1 ^ 0x1021 if crc & 0x8000 else crc << 1) & 0xFFFF
    return crc


def descifrar(datos):
    claro = bytearray(datos)
    for bloque in range(8, 64):
        if bloque % 4 == 3:
            continue  # estos bloques no llevan datos
        trozo = datos[bloque * 16:bloque * 16 + 16]
        if not any(trozo):
            continue  # figura recién creada: aún está a ceros
        clave = hashlib.md5(datos[:32] + bytes([bloque]) + FRASE).digest()
        lector = Cipher(algorithms.AES(clave), modes.ECB()).decryptor()
        claro[bloque * 16:bloque * 16 + 16] = lector.update(trozo) + lector.finalize()
    return bytes(claro)


def _bloques(claro, primero, cantidad):
    """Junta bloques seguidos, saltando los que no llevan datos."""
    numeros = [n for n in range(primero, 64) if n % 4 != 3][:cantidad]
    return b"".join(claro[n * 16:n * 16 + 16] for n in numeros)


def _mas_nueva(copias, contador, correcta):
    """De las copias correctas, la del contador más alto (después de 255 va 0)."""
    buenas = [c for c in copias if any(c) and correcta(c)]
    if len(buenas) == 2:
        a, b = buenas
        return b if (b[contador] - a[contador]) % 256 == 1 else a
    return buenas[0] if buenas else None


def leer(ruta):
    """Devuelve los datos de la figura, o None si no se puede leer bien ahora mismo."""
    datos = Path(ruta).read_bytes()
    if len(datos) != 1024:
        return None
    id_figura = struct.unpack_from("<H", datos, 0x10)[0]
    figura = {"id": id_figura, "clave": Path(ruta).stem.rsplit(" ", 1)[-1],
              "nombre": Path(ruta).stem.rsplit(" ", 1)[0].removesuffix(" (entero)"),
              "nivel": 1, "oro": 0, "segundos": 0, "mejoras": 0, "heroicos": 0, "vehiculo": 0}
    if not any(datos[0x80:0xB0] + datos[0x240:0x270]):
        return figura  # sin estrenar

    claro = descifrar(datos)
    principal = _mas_nueva(
        [_bloques(claro, 0x08, 7), _bloques(claro, 0x24, 7)], 0x09,
        lambda c: crc16(c[:14] + b"\x05\x00") == struct.unpack_from("<H", c, 0x0E)[0])
    segunda = _mas_nueva(
        [_bloques(claro, 0x11, 4), _bloques(claro, 0x2D, 4)], 0x02,
        lambda c: crc16(b"\x06\x01" + c[2:]) == struct.unpack_from("<H", c)[0])
    if principal is None:
        return None  # a medio escribir: se probará en la siguiente vuelta

    experiencia = int.from_bytes(principal[0:3], "little")
    marcas = int.from_bytes(principal[0x10:0x13], "little")
    figura["oro"], figura["segundos"] = struct.unpack_from("<HI", principal, 3)
    if es_vehiculo(id_figura):
        figura["vehiculo"] = marcas & 0x3FF
        return figura
    figura["mejoras"] = marcas & 0x3FF
    if segunda:
        experiencia += struct.unpack_from("<H", segunda, 0x03)[0] + struct.unpack_from("<I", segunda, 0x08)[0]
        figura["heroicos"] = int.from_bytes(segunda[0x14:0x17], "little")
    figura["nivel"] = sum(experiencia >= minimo for minimo in NIVELES)
    return figura


def cumple(regla, tocadas, todas):
    """¿Se cumple la regla "auto" de un objetivo?

    tocadas: figuras que han cambiado jugando a ese juego. todas: la colección entera.
    """
    ids = regla.get("ids")
    validas = [f for f in tocadas if es_personaje(f["id"]) and (not ids or f["id"] in ids)]
    tipo = regla["tipo"]
    if tipo == "nivel":
        return any(f["nivel"] >= regla["valor"] for f in validas)
    if tipo == "oro":
        return any(f["oro"] >= regla["valor"] for f in validas)
    if tipo == "mejoras":
        return any(f["mejoras"] & MEJORAS == MEJORAS for f in validas)
    if tipo == "heroico":
        return any(f["heroicos"] for f in validas)
    if tipo == "gemas":  # hace falta la gema de todas las figuras de la lista
        con_gema = {f["id"] for f in todas if f["mejoras"] & 1 << 9}
        return bool(validas) and set(ids) <= con_gema
    if tipo == "vehiculo":
        return any(f["vehiculo"] == 0x3FF for f in tocadas)
    return False
