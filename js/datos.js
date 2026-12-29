// Datos: cargarlos, combinarlos con lo que se edita y hacer las cuentas.
//
//   datos/juegos.json      los juegos y sus objetivos
//   datos/progreso.json    lo conseguido: { "id-juego": { "id-objetivo": "2026-12-24" } }, las casillas de la ruta
//                          y las cuentas del 100 % ("cuenta:zonas-swap": 12)
//   datos/partidas.json    horas jugadas y uso de cada personaje; lo escribe programa/actualizar.py
//   datos/personajes.json  { "id": [nombre, elemento, variantes con imagen propia] }
//   datos/tierlists.json   { "Giants": { "S": [nombres, del mejor al peor], "A": ... } }; lo lee también Zero
//   datos/apodos.json      { "Eye Brawl": "cíclope" }, cómo se le pide cada personaje a Zero
//
// Con el programa abierto en el PC, lo que se edita se guarda solo en esos archivos.
// Sin él, se queda en este navegador (localStorage) hasta que se copia a mano.

const CLAVE = "biblioteca-platinos";

let juegosPublicados = [];
let progresoPublicado = {};
let partidas = {};
let personajes = {};
let apodos = {};
let listasPublicadas = {};
let conPrograma = false; // true si la web la sirve programa/actualizar.py
let programaViejo = false; // true si ese programa aún no sabe guardar las tier lists
let programaSinCuentas = false; // true si aún no sabe guardar las cuentas del 100 %

const sinCambios = () => ({ progreso: {}, juegos: [], listas: {} });
let cambios = sinCambios(); // en progreso, null = objetivo desmarcado

// ---------- Cargar ----------

async function cargar(ruta) {
  // El programa puede cambiar un archivo dos veces en el mismo segundo, y la caché del navegador no lo notaría.
  const respuesta = await fetch(ruta, { cache: conPrograma ? "no-store" : "no-cache" });
  if (!respuesta.ok) throw new Error(`${ruta}: error ${respuesta.status}`);
  return respuesta.json();
}

async function cargarDatos() {
  [juegosPublicados, progresoPublicado, partidas, listasPublicadas] = await Promise.all(
    ["datos/juegos.json", "datos/progreso.json", "datos/partidas.json", "datos/tierlists.json"].map(cargar));
}

async function buscarPrograma() {
  if (location.hostname !== "localhost") return;
  try {
    const estado = await cargar("estado");
    conPrograma = estado.programa === true;
    programaViejo = conPrograma && !estado.listas;
    programaSinCuentas = conPrograma && !estado.cuentas;
  } catch { /* se ve en el PC con otro servidor, como Live Server */ }
}

// ---------- Juegos ----------

function todosLosJuegos() {
  // Si un juego añadido ya se ha publicado, manda el publicado.
  const ids = new Set(juegosPublicados.map((juego) => juego.id));
  return [...juegosPublicados, ...cambios.juegos.filter((juego) => !ids.has(juego.id))];
}

// Cada saga es una pestaña. Los juegos sueltos van juntos en la última.
const SUELTOS = "Otros juegos";
const sagaDe = (juego) => juego.saga || SUELTOS;
const todasLasSagas = () => [...new Set(todosLosJuegos().map(sagaDe))].sort((a, b) => (a === SUELTOS) - (b === SUELTOS));

// El juego elegido va en la dirección, así se puede enlazar: #skylanders-giants.
// Detrás puede llevar una parte de la página: #skylanders-giants/tierlist.
// Si no hay ninguno, sale el último que se ha jugado.
function juegoElegido() {
  const juegos = todosLosJuegos();
  const buscar = (id) => juegos.find((juego) => juego.id === id);
  return buscar(location.hash.slice(1).split("/")[0]) ?? buscar(partidas.ultimo) ?? juegos[0];
}

// ---------- Progreso ----------

function fechaDe(juego, objetivo) {
  const editado = cambios.progreso[juego.id]?.[objetivo.id];
  return editado !== undefined ? editado : progresoPublicado[juego.id]?.[objetivo.id];
}

// Para el 100 % no cuentan los objetivos que ya no se pueden conseguir ("noDisponible") ni los
// de contenido descargable ("dlc"), igual que el platino de PlayStation no pide los de los DLC.
const cuenta = (objetivo) => !objetivo.noDisponible && !objetivo.dlc;
const disponibles = (juego) => juego.objetivos.filter(cuenta);

// Ids de los objetivos conseguidos. Además de los marcados, cuentan:
// - los incluidos en otro: terminar la historia incluye todos sus capítulos;
// - los que se cumplen al marcar casillas de la ruta;
// - el platino, cuando están todos los demás.
function conseguidos(juego) {
  const hechos = new Set();
  const porId = new Map(juego.objetivos.map((objetivo) => [objetivo.id, objetivo]));
  const anadir = (id) => {
    if (hechos.has(id)) return;
    hechos.add(id);
    porId.get(id)?.incluye?.forEach(anadir);
  };
  juego.objetivos.filter((objetivo) => fechaDe(juego, objetivo)).forEach((objetivo) => anadir(objetivo.id));
  cumplidosEnRuta(juego).forEach(anadir);

  const platino = juego.objetivos.find((objetivo) => objetivo.grado === "platino");
  if (platino && disponibles(juego).every((otro) => otro === platino || hechos.has(otro.id))) hechos.add(platino.id);
  return hechos;
}

// ---------- Ruta ----------
// Algunos juegos tienen una guía por pasos ("ruta"). Cada paso tiene casillas: las suyas o, con "porCapitulo",
// una por capítulo (si es una lista, solo en esos). Se guardan en progreso.json igual que los objetivos.

function casillasDe(juego, paso) {
  if (!paso.porCapitulo) return paso.casillas;
  const capitulos = juego.ruta.capitulos.filter(({ id }) => paso.porCapitulo === true || paso.porCapitulo.includes(id));
  return capitulos.map((capitulo) => ({
    ...capitulo,
    capitulo: capitulo.id,
    // Si el paso es conseguir el trofeo propio de cada capítulo, la casilla es ese objetivo.
    id: paso.trofeos ? capitulo.trofeo : `${paso.id}:${capitulo.id}`,
  }));
}

// "metas" dice qué se cumple al llegar a cierto número de casillas: { "3": ["speed-demon"] }.
function cumplidosEnRuta(juego) {
  return (juego.ruta?.pasos ?? []).flatMap((paso) => {
    const marcadas = casillasDe(juego, paso).filter((casilla) => fechaDe(juego, casilla));
    const metas = Object.entries(paso.metas ?? {}).filter(([cuantas]) => marcadas.length >= cuantas);
    const deCapitulos = paso.historia ? marcadas.map((capitulo) => capitulo.objetivo).filter(Boolean) : [];
    return [...metas.flatMap(([, ids]) => ids), ...deCapitulos];
  });
}

// Cómo va un paso. Si ya se ha llegado a su última meta, valen todas sus casillas.
function calcularPaso(juego, paso, ids) {
  const casillas = casillasDe(juego, paso);
  const [necesarias, meta] = Object.entries(paso.metas ?? {}).at(-1) ?? [casillas.length, []];
  const conseguido = meta.length > 0 && meta.every((id) => ids.has(id));
  const hechas = new Set(casillas
    .filter((casilla) => conseguido || ids.has(casilla.id) || fechaDe(juego, casilla)).map((casilla) => casilla.id));
  return { casillas, hechas, necesarias: Number(necesarias), completo: conseguido || hechas.size >= necesarias };
}

function pasosDe(juego) {
  const ids = conseguidos(juego);
  return juego.ruta.pasos.map((paso) => ({ ...paso, ...calcularPaso(juego, paso, ids) }));
}

const primeraPendiente = (paso) => paso.casillas.find((casilla) => !paso.hechas.has(casilla.id));

// ---------- 100 % del juego ----------
// Aparte del platino, algunos juegos llevan la cuenta de todo lo que se puede hacer en ellos ("completo"):
//   estrellas  las que da cada capítulo; se marcan con casillas, como las de la ruta
//   partes     lo demás: se apunta con un número, hasta "total", o sale de un paso de la ruta ("paso")

// Los capítulos ya pasados, se hayan marcado en la ruta o en los objetivos.
function capitulosPasados(juego) {
  const ids = conseguidos(juego);
  const deLaRuta = pasosDe(juego).filter((paso) => paso.historia)
    .flatMap((paso) => paso.casillas.filter((casilla) => paso.hechas.has(casilla.id)).map((casilla) => casilla.capitulo));
  return new Set([...deLaRuta, ...juego.ruta.capitulos.filter(({ objetivo }) => ids.has(objetivo)).map(({ id }) => id)]);
}

// Cada estrella es como un paso de la ruta con una casilla por capítulo. La de historia es la del propio capítulo.
function estrellasDe(juego) {
  const { estrellas = [], pasoEstrellas } = juego.completo;
  const pasados = capitulosPasados(juego);
  const conTodas = pasosDe(juego).find((paso) => paso.id === pasoEstrellas)?.hechas ?? new Set();
  return estrellas.map((estrella) => {
    const deHistoria = estrella.id === "historia";
    const casillas = juego.ruta.capitulos.map((capitulo) => ({
      ...capitulo,
      capitulo: capitulo.id,
      id: deHistoria ? capitulo.objetivo ?? `historia:${capitulo.id}` : `estrella-${estrella.id}:${capitulo.id}`,
    }));
    const hecha = ({ id, capitulo }) => (deHistoria && pasados.has(capitulo)) || conTodas.has(`${pasoEstrellas}:${capitulo}`)
      || fechaDe(juego, { id });
    return { ...estrella, casillas, hechas: new Set(casillas.filter(hecha).map(({ id }) => id)), necesarias: casillas.length };
  });
}

const idDeCuenta = (parte) => `cuenta:${parte.id}`;

function partesDe(juego) {
  const pasos = pasosDe(juego);
  return juego.completo.partes.map((parte) => {
    if (!parte.paso) return { ...parte, hechas: Math.min(fechaDe(juego, { id: idDeCuenta(parte) }) ?? 0, parte.total) };
    const { casillas, hechas } = pasos.find((paso) => paso.id === parte.paso);
    const { cada = 1 } = parte;
    return { ...parte, hechas: hechas.size * cada, total: casillas.length * cada };
  });
}

// Cada parte vale lo mismo. Si no, los 266 sombreros de SuperChargers contarían más que sus 13 niveles.
function calcularCompleto(juego) {
  const estrellas = estrellasDe(juego);
  const partes = partesDe(juego);
  const suma = (dato) => estrellas.reduce((total, estrella) => total + dato(estrella), 0);
  const capitulos = { hechas: suma((estrella) => estrella.hechas.size), total: suma((estrella) => estrella.necesarias) };
  const todas = estrellas.length ? [capitulos, ...partes] : partes;
  const porcentaje = porciento(todas.reduce((total, parte) => total + parte.hechas / parte.total, 0), todas.length);
  return { estrellas, partes, capitulos, porcentaje };
}

// ---------- Porcentajes ----------

// Se redondea hacia abajo para no enseñar 100 % si falta algo.
const porciento = (parte, total) => (total ? Math.floor((parte / total) * 100) : 0);

function calcular(juego) {
  const ids = conseguidos(juego);
  const total = disponibles(juego).length;
  const hechos = disponibles(juego).filter((objetivo) => ids.has(objetivo.id)).length;
  return { total, hechos, porcentaje: porciento(hechos, total) };
}

// ---------- Tier lists ----------

// Los juegos con tier list dicen cuál es la suya en "tierlist".
const listaDe = (juego) => cambios.listas[juego.tierlist] ?? listasPublicadas[juego.tierlist];

// Pone un personaje delante de otro o, sin él, al final de la fila.
function mover(juego, nombre, fila, delanteDe) {
  const lista = structuredClone(listaDe(juego));
  for (const nombres of Object.values(lista)) {
    if (nombres.includes(nombre)) nombres.splice(nombres.indexOf(nombre), 1);
  }
  const sitio = lista[fila].indexOf(delanteDe);
  lista[fila].splice(sitio < 0 ? lista[fila].length : sitio, 0, nombre);
  if (!conPrograma && JSON.stringify(lista) === JSON.stringify(listasPublicadas[juego.tierlist])) delete cambios.listas[juego.tierlist];
  else cambios.listas[juego.tierlist] = lista;
}

// Una lista guardada en el navegador ya no vale si en la web se ha añadido o quitado algún personaje.
function mismosPersonajes(lista, otra) {
  const nombres = (filas) => Object.values(filas ?? {}).flat().sort().join();
  return nombres(lista) === nombres(otra);
}

// ---------- Cambios ----------
// Un cambio que deja algo como estaba en la web se olvida. Con el programa no, porque
// puede haber otro envío en camino y hay que deshacerlo.

function hoy() {
  const f = new Date();
  const dos = (n) => String(n).padStart(2, "0");
  return `${f.getFullYear()}-${dos(f.getMonth() + 1)}-${dos(f.getDate())}`;
}

function marcar(juego, id, marcado) {
  const igual = marcado === Boolean(progresoPublicado[juego.id]?.[id]);
  anotar(juego, id, marcado ? hoy() : null, igual);
}

// Lo que se cuenta con un número: de 0 al total de esa parte. Devuelve el que ha quedado.
function contar(juego, parte, cuantas) {
  const n = Math.min(Math.max(0, Math.floor(cuantas) || 0), parte.total);
  anotar(juego, idDeCuenta(parte), n || null, n === (progresoPublicado[juego.id]?.[idDeCuenta(parte)] ?? 0));
  return n;
}

function anotar(juego, id, valor, igualQueEnLaWeb) {
  const delJuego = (cambios.progreso[juego.id] ??= {});
  if (!conPrograma && igualQueEnLaWeb) delete delJuego[id];
  else delJuego[id] = valor;
  if (!Object.keys(delJuego).length) delete cambios.progreso[juego.id];
}

// "El Señor de los Anillos" -> "el-senor-de-los-anillos". Si ya existe, le añade un número.
function crearId(texto, usados) {
  const base = texto.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
    .replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "sin-nombre";
  let id = base;
  for (let n = 2; usados.has(id); n++) id = `${base}-${n}`;
  usados.add(id);
  return id;
}

// Devuelve el juego nuevo, o un texto con lo que falla.
function anadirJuego(datos) {
  const nombre = datos.nombre.trim();
  const lineas = datos.objetivos.split("\n").map((linea) => linea.trim()).filter(Boolean);
  if (!nombre || !lineas.length) return "Escribe un nombre y al menos un objetivo.";

  const juegos = todosLosJuegos();
  if (juegos.some((juego) => juego.nombre.toLowerCase() === nombre.toLowerCase())) return "Ese juego ya está en la biblioteca.";

  const usados = new Set();
  const juego = {
    id: crearId(nombre, new Set(juegos.map((otro) => otro.id))),
    nombre,
    saga: datos.saga.trim() || undefined,
    anio: Number(datos.anio) || null,
    color: datos.color,
    horas: Number(datos.horas) || null,
    objetivos: lineas.map((linea) => ({ id: crearId(linea, usados), nombre: linea })),
  };
  cambios.juegos.push(juego);
  return juego;
}

function contarCambios() {
  const marcas = Object.values(cambios.progreso).reduce((suma, juego) => suma + Object.keys(juego).length, 0);
  return marcas + cambios.juegos.length + Object.keys(cambios.listas).length;
}

function olvidarCambios() {
  cambios = sinCambios();
  guardarEnNavegador();
}

// Une lo publicado con los cambios: es el contenido nuevo de cada archivo.
function archivosNuevos() {
  const progreso = structuredClone(progresoPublicado);
  for (const [idJuego, marcas] of Object.entries(cambios.progreso)) {
    progreso[idJuego] ??= {};
    for (const [id, valor] of Object.entries(marcas)) {
      if (valor) progreso[idJuego][id] = valor;
      else delete progreso[idJuego][id];
    }
  }
  const archivos = [];
  if (Object.keys(cambios.progreso).length) archivos.push(["datos/progreso.json", progreso]);
  if (cambios.juegos.length) archivos.push(["datos/juegos.json", todosLosJuegos()]);
  if (Object.keys(cambios.listas).length) archivos.push(["datos/tierlists.json", { ...listasPublicadas, ...cambios.listas }]);
  return archivos;
}

// ---------- Guardar ----------

function guardarEnNavegador() {
  try {
    localStorage.setItem(CLAVE, JSON.stringify(cambios));
    return true;
  } catch {
    return false;
  }
}

function leerDelNavegador() {
  try {
    const guardado = JSON.parse(localStorage.getItem(CLAVE));
    if (!guardado?.progreso || !Array.isArray(guardado.juegos)) return;
    cambios = { ...sinCambios(), ...guardado };
    for (const [juego, lista] of Object.entries(cambios.listas)) {
      if (!mismosPersonajes(lista, listasPublicadas[juego])) delete cambios.listas[juego];
    }
  } catch { /* no hay nada guardado o no se puede leer */ }
}

// Envía los cambios al programa, que los escribe en los archivos.
async function guardarEnPC() {
  const enviados = JSON.stringify(cambios);
  const respuesta = await fetch("guardar", { method: "POST", headers: { "Content-Type": "application/json" }, body: enviados });
  if (!respuesta.ok) throw new Error(`error ${respuesta.status}`);
  await cargarDatos();
  // Si se ha marcado algo más mientras tanto, se conserva y va en su propio envío.
  if (JSON.stringify(cambios) === enviados) olvidarCambios();
}
