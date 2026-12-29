"""Mantiene la biblioteca al día mientras juegas.

Cada 20 segundos mira lo que guardan Cemu, las figuras y Steam, marca los
objetivos que puede comprobar y guarda el resultado en datos/.
Si este código cambia, se reinicia solo.
También abre la web en este PC, donde lo que marques se guarda solo.
"""

import hashlib
import json
import os
import struct
import subprocess
import sys
import threading
import time
import webbrowser
import zipfile
from datetime import date, datetime
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import unquote, urlsplit
from urllib.request import urlopen

import cemu
import figuras
import steam
import swapforce

PROGRAMA = Path(__file__).resolve().parent
WEB = PROGRAMA.parent
DATOS = WEB / "datos"
ESTADO = PROGRAMA / "estado.json"

CONFIG_INICIAL = {
    "carpeta_cemu": "",  # vacía: la busca en %APPDATA%\Cemu
    "carpeta_figuras": r"C:\projects\skylanders\figuras",
    "carpeta_copias": r"C:\projects\skylanders\copias-partidas",
    "carpeta_steam": "",  # vacía: la busca sola
    "cuenta_steam": "",  # vacía: si en este PC solo hay una cuenta, usa esa
    "puerto": 8765,
    "publicar": False,  # True: sube los cambios a GitHub al terminar de jugar
}
SEGUNDOS_ENTRE_VUELTAS = 20
SEGUNDOS_PARA_PUBLICAR = 180  # sin cambios durante este rato
SEGUNDOS_ENTRE_COPIAS = 600
SEGUNDOS_MAXIMOS_DE_USO = 24 * 3600  # un salto mayor es un dato mal guardado
MINUTOS_MAXIMOS_DE_GOLPE = 3  # si han pasado más, se jugó sin el programa y no se sabe con quién

cerrojo = threading.RLock()  # la web y el vigilante no escriben a la vez


def leer_json(ruta, por_defecto):
    try:
        return json.loads(ruta.read_text(encoding="utf-8"))
    except FileNotFoundError:
        return por_defecto


def escribir_json(ruta, contenido):
    """Escribe en un archivo temporal y lo cambia de golpe, para no dejarlo a medias."""
    temporal = ruta.with_suffix(".tmp")
    temporal.write_text(json.dumps(contenido, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    os.replace(temporal, ruta)


def codigo():
    return {ruta.name: ruta.read_bytes() for ruta in PROGRAMA.glob("*.py")}


def cargar_config():
    ruta = PROGRAMA / "config.json"
    config = CONFIG_INICIAL | leer_json(ruta, {})
    escribir_json(ruta, config)
    return config


# ---------- Vigilante ----------

class Vigilante:
    def __init__(self, config):
        self.config = config
        self.mlc = cemu.buscar_mlc(config["carpeta_cemu"])
        self.steam = steam.buscar_steam(config["carpeta_steam"])
        cuentas = steam.cuentas(self.steam)
        self.cuenta = str(config["cuenta_steam"]) or (cuentas[0] if len(cuentas) == 1 else None)
        # Lo que se vio la última vez, para saber qué ha cambiado.
        self.estado = {"tiempos": {}, "huellas": {}, "segundos": None, "medidos": {}, "juego": None, "ultimo": None, "copias": {}} | leer_json(ESTADO, {})
        self.partidas_vistas = {}
        self.partida_leida = None  # cuál fue la última partida de Swap Force que se leyó, y de cuándo era
        self.sin_publicar = config["publicar"]
        self.ultimo_cambio = time.time()

    def vuelta(self):
        self.mlc = cemu.buscar_mlc(self.config["carpeta_cemu"])  # por si Cemu se abre después por primera vez
        with cerrojo:
            juegos = leer_json(DATOS / "juegos.json", [])
            de_cemu = self.leer_tiempos(juegos)
            tiempos = de_cemu | self.leer_tiempos_steam(juegos)
            minutos = self.averiguar_juego(tiempos, de_cemu)
            todas, tocadas = self.leer_figuras()
            nuevos = self.marcar_objetivos(juegos, todas, tocadas) + self.marcar_partida(juegos) + self.marcar_logros(juegos)
            self.guardar_partidas(juegos, tiempos, todas, self.medir_uso(todas, minutos))
            self.copiar_partidas(juegos)
            escribir_json(ESTADO, self.estado)
        for nombre in nuevos:
            print(f"{datetime.now():%H:%M}  Conseguido: {nombre}")
        self.publicar_si_toca()

    def leer_tiempos(self, juegos):
        """Suma los minutos de las versiones europea y americana de cada juego."""
        por_titulo = cemu.tiempo_jugado(self.mlc)
        tiempos = {}
        for juego in juegos:
            vistos = [por_titulo[t] for t in juego.get("titulosCemu", []) if t in por_titulo]
            if vistos:
                tiempos[juego["id"]] = {
                    "minutos": sum(v["minutos"] for v in vistos),
                    "veces": sum(v["veces"] for v in vistos),
                    "ultima": max(v["ultima"] for v in vistos),
                }
        return tiempos

    def leer_tiempos_steam(self, juegos):
        if not self.cuenta:
            return {}
        por_numero = steam.tiempo_jugado(self.steam, self.cuenta)
        return {j["id"]: por_numero[j["steam"]] for j in juegos if j.get("steam") in por_numero}

    def averiguar_juego(self, tiempos, de_cemu):
        """El último juego es el que ha movido su contador de tiempo. Devuelve cuántos minutos ha sumado en Cemu."""
        movidos = [id_ for id_, t in tiempos.items() if t != self.estado["tiempos"].get(id_)]
        if movidos:
            self.estado["ultimo"] = max(movidos, key=lambda id_: tiempos[id_]["ultima"])
        # Las figuras solo se usan en Cemu. Si se mueven dos juegos a la vez, no se puede saber cuál fue.
        en_cemu = [id_ for id_ in movidos if id_ in de_cemu]
        if en_cemu:
            self.estado["juego"] = en_cemu[0] if len(en_cemu) == 1 else None
        minutos = 0
        if len(en_cemu) == 1:
            minutos = tiempos[en_cemu[0]]["minutos"] - self.estado["tiempos"].get(en_cemu[0], {"minutos": 0})["minutos"]
        self.estado["tiempos"] = tiempos
        return minutos if 0 < minutos <= MINUTOS_MAXIMOS_DE_GOLPE else 0

    def leer_figuras(self):
        """Todas las figuras, y las que han cambiado desde la vuelta anterior."""
        todas, tocadas, huellas = [], [], self.estado["huellas"]
        for ruta in sorted(Path(self.config["carpeta_figuras"]).glob("*.sky")):
            try:
                figura = figuras.leer(ruta)
                if figura is None:
                    continue
                huella = hashlib.sha256(json.dumps(figura).encode()).hexdigest()
                figura["en_portal"] = cemu.en_el_portal(ruta)
            except OSError:
                continue  # el emulador la está usando: se leerá en la siguiente vuelta
            todas.append(figura)
            if huellas.get(ruta.name) != huella:
                tocadas.append(figura)
                huellas[ruta.name] = huella
        return todas, tocadas

    def marcar_objetivos(self, juegos, todas, tocadas):
        juego = next((j for j in juegos if j["id"] == self.estado["juego"]), None)
        if not juego or not tocadas:
            return []
        progreso = leer_json(DATOS / "progreso.json", {})
        hechos = progreso.setdefault(juego["id"], {})
        nuevos = [o for o in juego["objetivos"]
                  if "auto" in o and o["id"] not in hechos and figuras.cumple(o["auto"], tocadas, todas)]
        if nuevos:
            hechos.update({o["id"]: date.today().isoformat() for o in nuevos})
            escribir_json(DATOS / "progreso.json", progreso)
            self.anotar_cambio()
        return [o["nombre"] for o in nuevos]

    def marcar_partida(self, juegos):
        """Apunta los capítulos de Swap Force que ya están pasados en la partida, y sus estrellas."""
        juego = next((j for j in juegos if j["id"] == swapforce.ID), None)
        if not juego:
            return []
        carpetas = [cemu.carpeta_partida(self.mlc, titulo) for titulo in juego["titulosCemu"]]
        try:
            # Hay una por cada ranura del menú: se mira la última que se ha guardado.
            fecha, partida = max((ruta.stat().st_mtime, ruta) for carpeta in carpetas
                                 for ruta in carpeta.rglob("SWAPFORCE_*.sav") if ruta.stem[-1].isdigit())
            if self.partida_leida == (fecha, partida):
                return []
            casillas = swapforce.casillas(partida.read_bytes(), juego)
        except (OSError, ValueError, IndexError, struct.error):
            return []  # no hay ninguna, o Cemu la está escribiendo: se mira en la siguiente vuelta
        self.partida_leida = fecha, partida
        progreso = leer_json(DATOS / "progreso.json", {})
        hechos = progreso.setdefault(juego["id"], {})
        nuevas = [casilla for casilla in casillas if casilla not in hechos]
        if nuevas:
            hechos.update({casilla: date.today().isoformat() for casilla in nuevas})
            escribir_json(DATOS / "progreso.json", progreso)
            self.anotar_cambio()
        return nuevas

    def marcar_logros(self, juegos):
        """Apunta los logros de Steam con la fecha en que se consiguieron."""
        if not self.cuenta:
            return []
        progreso, nuevos = leer_json(DATOS / "progreso.json", {}), []
        for juego in juegos:
            if "steam" not in juego:
                continue
            en_steam = steam.logros(self.steam, self.cuenta, juego["steam"])
            faltan = [o for o in juego["objetivos"] if o["id"] in en_steam and o["id"] not in progreso.get(juego["id"], {})]
            if faltan:
                progreso.setdefault(juego["id"], {}).update({o["id"]: en_steam[o["id"]] for o in faltan})
                nuevos += faltan
        if nuevos:
            escribir_json(DATOS / "progreso.json", progreso)
            self.anotar_cambio()
        return [o["nombre"] for o in nuevos]

    def medir_uso(self, todas, minutos):
        """Segundos que ha sumado cada personaje desde la vuelta anterior.

        Cemu apunta cada minuto de juego: se lo lleva quien esté en el portal. El juego también
        guarda el tiempo en la figura, pero muy de vez en cuando, y si la quitas antes, lo pierde.
        Por eso de la figura solo se suma lo que no se haya medido ya.
        """
        antes, medidos = self.estado["segundos"], self.estado["medidos"]
        primera_vez = antes is None  # lo jugado antes de tener el programa no se puede repartir
        antes = antes or {}
        sumados = {}
        for figura in todas:
            if not figuras.es_personaje(figura["id"]):
                continue
            clave = figura["clave"]
            segundos = minutos * 60 if figura["en_portal"] else 0
            medidos[clave] = medidos.get(clave, 0) + segundos
            diferencia = figura["segundos"] - antes.get(clave, 0)
            if not primera_vez and 0 < diferencia < SEGUNDOS_MAXIMOS_DE_USO:
                segundos += max(0, diferencia - medidos[clave])
                medidos[clave] = max(0, medidos[clave] - diferencia)
            if not figura["en_portal"]:
                medidos.pop(clave)  # lo que el juego no haya guardado ya no lo guardará
            if segundos:
                sumados[clave] = {"segundos": segundos, "nivel": figura["nivel"]}
        self.estado["segundos"] = antes | {f["clave"]: f["segundos"] for f in todas}
        return sumados

    def guardar_partidas(self, juegos, tiempos, todas, sumados):
        ruta = DATOS / "partidas.json"
        antes = leer_json(ruta, {})
        uso = json.loads(json.dumps(antes.get("uso", {})))
        if self.estado["juego"]:
            for clave, datos in sumados.items():
                del_juego = uso.setdefault(self.estado["juego"], {})
                previo = del_juego.get(clave, {"segundos": 0})["segundos"]
                del_juego[clave] = {"segundos": previo + datos["segundos"], "nivel": datos["nivel"]}
        # Si un día falta una carpeta, se conserva lo que ya había, salvo de los juegos que ya no se leen.
        se_leen = {j["id"] for j in juegos if "steam" in j or "titulosCemu" in j}
        minutos = {id_: t for id_, t in (antes.get("juegos", {}) | tiempos).items() if id_ in se_leen}
        lista = [{campo: f[campo] for campo in ("clave", "id", "nombre", "nivel", "oro", "segundos")}
                 for f in todas if figuras.es_personaje(f["id"])]
        for figura in lista:
            medido = sum(del_juego.get(figura["clave"], {"segundos": 0})["segundos"] for del_juego in uso.values())
            figura["segundos"] = max(figura["segundos"], medido)
        ahora = {"ultimo": self.estado["ultimo"] or antes.get("ultimo"),
                 "juegos": minutos, "uso": uso,
                 "figuras": lista or antes.get("figuras", [])}
        if any(ahora[clave] != antes.get(clave) for clave in ahora):
            escribir_json(ruta, {"actualizado": datetime.now().isoformat(timespec="minutes")} | ahora)
            self.anotar_cambio()

    def copiar_partidas(self, juegos):
        """Guarda copias de las partidas, con el progreso de ese momento.

        Comparándolas se podrá averiguar dónde apunta cada juego los capítulos.
        """
        for juego in juegos:
            for titulo in juego.get("titulosCemu", []):
                carpeta = cemu.carpeta_partida(self.mlc, titulo)
                archivos = [a for a in sorted(carpeta.rglob("*")) if a.is_file()]
                if not archivos:
                    continue
                try:
                    contenido = {a.relative_to(carpeta).as_posix(): a.read_bytes() for a in archivos}
                except OSError:
                    continue
                resumen = hashlib.sha256()
                for nombre, datos in contenido.items():
                    resumen.update(nombre.encode() + hashlib.sha256(datos).digest())
                huella = resumen.hexdigest()
                estable = self.partidas_vistas.get(titulo) == huella  # igual que hace una vuelta
                self.partidas_vistas[titulo] = huella
                ultima = self.estado["copias"].get(titulo, {"huella": "", "hora": 0})
                if not estable or huella == ultima["huella"] or time.time() - ultima["hora"] < SEGUNDOS_ENTRE_COPIAS:
                    continue
                destino = Path(self.config["carpeta_copias"]) / juego["id"]
                destino.mkdir(parents=True, exist_ok=True)
                with zipfile.ZipFile(destino / f"{datetime.now():%Y-%m-%d_%H-%M-%S}.zip", "w", zipfile.ZIP_DEFLATED) as copia:
                    for nombre, datos in contenido.items():
                        copia.writestr(f"partida/{nombre}", datos)
                    copia.write(DATOS / "progreso.json", "progreso.json")
                self.estado["copias"][titulo] = {"huella": huella, "hora": time.time()}

    # ---------- GitHub ----------

    def anotar_cambio(self):
        self.sin_publicar = True
        self.ultimo_cambio = time.time()

    def publicar_si_toca(self):
        if self.config["publicar"] and self.sin_publicar and time.time() - self.ultimo_cambio > SEGUNDOS_PARA_PUBLICAR:
            self.publicar()

    def publicar(self):
        def git(*orden):
            sin_ventana = getattr(subprocess, "CREATE_NO_WINDOW", 0)  # solo existe en Windows
            return subprocess.run(["git", "-C", str(WEB), *orden], capture_output=True, text=True, timeout=120, creationflags=sin_ventana)

        self.ultimo_cambio = time.time()  # si falla, se reintenta pasado un rato
        try:
            with cerrojo:
                git("add", "datos")
                if git("diff", "--cached", "--quiet", "--", "datos").returncode:
                    git("commit", "-m", "Actualizar progreso", "--", "datos").check_returncode()
                # Por si la web ha cambiado en GitHub desde la última vez.
                if git("pull", "--rebase", "--autostash").returncode:
                    git("rebase", "--abort")
            git("push").check_returncode()
        except (OSError, subprocess.SubprocessError) as error:
            print("No se ha podido subir a GitHub:", getattr(error, "stderr", None) or error)
            return
        self.sin_publicar = False
        print(f"{datetime.now():%H:%M}  Web actualizada en GitHub")


# ---------- Web en este PC ----------

def ordenar_listas(cambiadas):
    """Las tier lists con los cambios de la web. Solo se pueden mover personajes: no puede faltar ni sobrar ninguno."""
    listas = leer_json(DATOS / "tierlists.json", {})
    for juego, filas in cambiadas.items():
        antes = listas[juego]
        nombres, nombres_antes = (sorted(n for fila in filas_ for n in fila) for filas_ in (filas.values(), antes.values()))
        if filas.keys() != antes.keys() or nombres != nombres_antes:
            raise ValueError
        listas[juego] = {fila: list(filas[fila]) for fila in antes}
    return listas


def comprobar_valor(valor):
    """Lo que se guarda de cada cosa: el día en que se consiguió o, en las cuentas del 100 %, cuántas se llevan."""
    if type(valor) is int and 0 < valor < 100_000:
        return valor
    return date.fromisoformat(valor).isoformat()


def aplicar_cambios(cambios):
    """Guarda lo que se ha marcado, añadido o movido en la web."""
    with cerrojo:
        listas = ordenar_listas(cambios.get("listas", {}))  # si están mal, no se guarda nada
        juegos = leer_json(DATOS / "juegos.json", [])
        ids = {j["id"] for j in juegos}
        anadidos = [j for j in cambios["juegos"] if isinstance(j["objetivos"], list) and j["id"] not in ids]
        if anadidos:
            escribir_json(DATOS / "juegos.json", juegos + anadidos)
        progreso = leer_json(DATOS / "progreso.json", {})
        for id_juego, marcas in cambios["progreso"].items():
            hechos = progreso.setdefault(id_juego, {})
            for id_, valor in marcas.items():
                if valor:
                    hechos[id_] = comprobar_valor(valor)
                else:
                    hechos.pop(id_, None)
        escribir_json(DATOS / "progreso.json", progreso)
        if cambios.get("listas"):
            escribir_json(DATOS / "tierlists.json", listas)  # Zero lee este mismo archivo


def crear_servidor(vigilante):
    puerto = vigilante.config["puerto"]
    direccion = f"localhost:{puerto}"

    class Web(SimpleHTTPRequestHandler):
        # Algunos Windows dicen mal de qué tipo es cada archivo, y el navegador lo rechaza.
        extensions_map = SimpleHTTPRequestHandler.extensions_map | {
            ".js": "text/javascript", ".json": "application/json", ".webp": "image/webp", ".woff2": "font/woff2"}

        def __init__(self, *args, **kwargs):
            super().__init__(*args, directory=str(WEB), **kwargs)

        def log_message(self, *args):
            pass

        def end_headers(self):
            # El navegador pregunta siempre si hay algo nuevo. Así no se queda con una versión vieja de la web.
            self.send_header("Cache-Control", "no-cache")
            super().end_headers()

        def do_GET(self):
            if self.path == "/estado":
                return self.responder(200, {"programa": True, "listas": True, "cuentas": True})
            super().do_GET()

        def send_head(self):
            # Solo se enseña la web: ni la carpeta del programa ni la de git.
            partes = unquote(urlsplit(self.path).path).replace("\\", "/").split("/")
            if ".." in partes or partes[1:2] not in ([""], ["index.html"], ["css"], ["js"], ["img"], ["datos"]):
                self.send_error(404)
                return None
            return super().send_head()

        def do_POST(self):
            # Solo se aceptan cambios de nuestra propia página, no de otras webs abiertas.
            if self.headers.get("Host") != direccion or self.headers.get("Origin") != f"http://{direccion}":
                return self.responder(403, {"error": "Origen no permitido"})
            try:
                largo = int(self.headers.get("Content-Length", 0))
                if self.path != "/guardar" or not 0 < largo < 2_000_000:
                    raise ValueError
                aplicar_cambios(json.loads(self.rfile.read(largo)))
            except (ValueError, KeyError, TypeError, AttributeError):
                return self.responder(400, {"error": "Datos no válidos"})
            vigilante.anotar_cambio()
            self.responder(200, {"guardado": True})

        def responder(self, codigo, contenido):
            cuerpo = json.dumps(contenido).encode()
            self.send_response(codigo)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(cuerpo)))
            self.end_headers()
            self.wfile.write(cuerpo)

    return ThreadingHTTPServer(("127.0.0.1", puerto), Web)


def ya_abierto(web):
    try:
        with urlopen(f"{web}estado", timeout=2) as respuesta:
            return json.load(respuesta).get("programa") is True
    except (OSError, ValueError):
        return False


def arranca():
    """¿Se puede cargar el código que hay ahora en el disco? Se prueba antes de cambiarse por él."""
    sin_ventana = getattr(subprocess, "CREATE_NO_WINDOW", 0)
    prueba = subprocess.run([sys.executable, __file__, "--probar"], capture_output=True, timeout=60, creationflags=sin_ventana)
    return prueba.returncode == 0


def principal():
    if "--probar" in sys.argv:
        return  # si ha llegado hasta aquí, el código se puede cargar
    visto = codigo()
    config = cargar_config()
    web = f"http://localhost:{config['puerto']}/"
    abrir_web = "--sin-abrir" not in sys.argv  # al arrancar con Windows, se queda en segundo plano
    if ya_abierto(web):  # dos a la vez se pisarían
        print("El programa ya estaba en marcha.")
        if abrir_web:
            webbrowser.open(web)
        return
    vigilante = Vigilante(config)
    servidor = crear_servidor(vigilante)
    threading.Thread(target=servidor.serve_forever, daemon=True).start()
    print(f"Biblioteca abierta en {web}\nDeja esta ventana abierta mientras juegas. Ctrl+C para cerrar.")
    if not vigilante.mlc.is_dir():
        print(f"Aún no encuentro los datos de Cemu en {vigilante.mlc}.")
    if not vigilante.cuenta:
        cuentas = steam.cuentas(vigilante.steam)
        print("Hay varias cuentas de Steam en este PC. Pon la tuya en cuenta_steam, en config.json: " + ", ".join(cuentas)
              if cuentas else f"Aún no encuentro los datos de Steam en {vigilante.steam}.")
    if abrir_web:
        webbrowser.open(web)
    try:
        while True:
            try:
                vigilante.vuelta()
                antes, visto = visto, codigo()  # cambia al llegar una versión nueva con git pull
                if visto != antes and arranca():
                    print("Hay una versión nueva del programa. Me reinicio.")
                    servidor.shutdown()
                    servidor.server_close()
                    subprocess.Popen([sys.executable, __file__, "--sin-abrir"])
                    return
            except (OSError, ValueError, subprocess.SubprocessError) as error:
                print("Fallo en esta vuelta, lo intento otra vez:", error)
            time.sleep(SEGUNDOS_ENTRE_VUELTAS)
    except KeyboardInterrupt:
        if config["publicar"] and vigilante.sin_publicar:
            vigilante.publicar()


if __name__ == "__main__":
    principal()
