// Pintar la página a partir de los datos. Cada función rellena una parte del HTML.

const JUEGOS_PARA_BUSCAR = 6; // con más juegos salen el buscador y los filtros

let editando = false;
let juegoPintado = null;

const $ = (id) => document.getElementById(id);

// Cambia el contenido solo si es distinto. Así, al marcar un objetivo,
// no se vuelven a crear las carátulas ni el resto de la página.
const puesto = {};
function poner(id, html) {
  if (puesto[id] === html) return;
  puesto[id] = html;
  $(id).innerHTML = html;
}

// Los textos vienen de archivos o de un formulario: se escapan antes de meterlos en el HTML.
function escapar(texto) {
  const signos = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
  return String(texto ?? "").replace(/[&<>"']/g, (signo) => signos[signo]);
}

// Solo se aceptan enlaces https y colores del tipo #aabbcc.
const enlace = (url) => (/^https:\/\//.test(url) ? escapar(url) : "#");
const color = (valor, porDefecto = "#2473b8") => (/^#[0-9a-f]{6}$/i.test(valor) ? valor : porDefecto);

// Los formatos se crean una sola vez: hacerlo en cada número o fecha es lento.
const formatoNumero = new Intl.NumberFormat("es-ES");
const formatoFecha = new Intl.DateTimeFormat("es-ES", { day: "numeric", month: "short", year: "numeric" });
const numero = (n) => formatoNumero.format(n);
const fecha = (dia) => formatoFecha.format(new Date(`${dia}T00:00`));

// \u00a0 es un espacio que no se separa al cambiar de línea.
function textoHoras(minutos) {
  const horas = Math.floor(minutos / 60);
  const resto = Math.round(minutos % 60);
  return horas ? `${numero(horas)}\u00a0h ${resto}\u00a0min` : `${resto}\u00a0min`;
}

const barra = (porcentaje) => `<span class="barra"><i style="width:${porcentaje}%"></i></span>`;
const copa = (grado) => `<svg class="copa ${escapar(grado)}" aria-hidden="true"><use href="#copa"/></svg>`;

// ---------- Toda la página ----------

function pintar() {
  const juego = juegoElegido();
  document.body.classList.toggle("editando", editando);
  pintarCabecera();
  pintarBarraEdicion();
  if (!juego) return poner("nombre", "Todavía no hay juegos");
  juegoPintado = juego.id;

  const deLaSaga = todosLosJuegos().filter((otro) => sagaDe(otro) === sagaDe(juego));
  pintarPestanas(juego);
  pintarJuego(juego);
  pintarEstanteria(juego, deLaSaga);
  pintarHoy();
  pintarRuta(juego);
  pintarLista(juego);
  pintarCompleto(juego);
  pintarTierlist(juego);

  // Solo hay ranking en las sagas con personajes.
  $("ranking").hidden = !deLaSaga.some((otro) => otro.personaje);
  if (!$("ranking").hidden) pintarRanking(ejemplo ?? partidas, deLaSaga, Boolean(ejemplo));
  pintarAtajos(juego);
}

// Repinta sin perder el foco del elemento que se estaba usando.
function repintar() {
  const id = document.activeElement?.id;
  pintar();
  if (id) $(id)?.focus({ preventScroll: true });
}

function pintarCabecera() {
  const cuentas = todosLosJuegos().map(calcular);
  const suma = (dato) => cuentas.reduce((total, cuenta) => total + cuenta[dato], 0);
  const completados = cuentas.filter((cuenta) => cuenta.hechos === cuenta.total).length;
  const minutos = Object.values(partidas.juegos ?? {}).reduce((total, partida) => total + partida.minutos, 0);
  poner("resumen", `<b>${porciento(suma("hechos"), suma("total"))} %</b> del total:
    ${completados} de ${cuentas.length} juegos y ${suma("hechos")} de ${suma("total")} objetivos${minutos ? `, en ${textoHoras(minutos)}` : ""}`);
}

function pintarPestanas(juego) {
  const sagas = todasLasSagas();
  $("pestanas").hidden = sagas.length < 2;
  poner("pestanas", sagas.map((saga) => {
    const primero = todosLosJuegos().find((otro) => sagaDe(otro) === saga);
    return `<a href="#${escapar(primero.id)}" aria-current="${saga === sagaDe(juego)}">${escapar(saga)}</a>`;
  }).join(""));
  poner("sagas", sagas.map((saga) => `<option value="${escapar(saga)}"></option>`).join(""));
}

// Enlaces a las partes de la página que tiene este juego.
const PARTES = { ruta: "Ruta al 100 %", lista: "Objetivos", completo: "100 % del juego", tierlist: "Tier list", ranking: "Más usados" };

function pintarAtajos(juego) {
  poner("atajos", Object.entries(PARTES).filter(([id]) => !$(id).hidden)
    .map(([id, texto]) => `<a href="#${escapar(juego.id)}/${id}">${id === "ruta" ? tituloDeRuta(juego) : texto}</a>`).join(""));
}

// ---------- El juego elegido ----------

// El personaje que acompaña al juego: el que más has usado en él o, si aún no hay, el de juegos.json.
function personajeDelJuego(juego) {
  const favorito = juego.personaje ? calcularRanking(partidas, juego.id)[0] : null;
  return { favorito, imagen: favorito?.imagen ?? juego.personaje };
}

function imagenesDelJuego(juego) {
  const { imagen } = personajeDelJuego(juego);
  return [juego.fondo, juego.logo, imagen && `img/personajes/${imagen}.webp`].filter(Boolean);
}

function pintarJuego(juego) {
  const { porcentaje, hechos, total } = calcular(juego);
  document.body.style.setProperty("--color", color(juego.color));
  document.body.style.setProperty("--noche", color(juego.noche, "#0a2a5c"));
  poner("fondo", juego.fondo ? `<img src="${escapar(juego.fondo)}" alt="">` : "");
  poner("nombre", juego.logo ? `<img src="${escapar(juego.logo)}" alt="${escapar(juego.nombre)}">` : escapar(juego.nombre));

  // En algunos paisajes ya sale el personaje: "foco" dice a qué altura del ancho, de 0 a 1.
  const conArte = Boolean(juego.fondo && juego.foco);
  $("fondo").classList.toggle("arte", conArte);
  $("fondo").style.setProperty("--foco", Number(juego.foco) || 0.5);

  const { favorito, imagen } = personajeDelJuego(juego);
  const dibujo = imagen ? `<img src="img/personajes/${escapar(imagen)}.webp" alt="">`
    : juego.imagen ? `<img class="suelta" src="${escapar(juego.imagen)}" alt="">` : copa("platino");
  poner("personaje", conArte ? "" : `<div class="portal">${dibujo}</div>
    ${favorito ? `<figcaption>Tu más usado: <strong>${escapar(favorito.nombre)}</strong>${usoDe(favorito)}</figcaption>` : ""}`);

  poner("porcentaje", `<b>${porcentaje} %</b> <span>${hechos} de ${total} ${total === 1 ? "objetivo" : "objetivos"}</span>`);

  const ids = conseguidos(juego);
  const grados = ["platino", "oro", "plata", "bronce"].map((grado) => {
    const lista = disponibles(juego).filter((objetivo) => objetivo.grado === grado);
    const hechosDelGrado = lista.filter((objetivo) => ids.has(objetivo.id)).length;
    return lista.length ? `<li>${copa(grado)}<span><b>${hechosDelGrado}/${lista.length}</b>${grado}</span></li>` : "";
  }).join("");
  const partida = partidas.juegos?.[juego.id];
  const jugado = partida && `${textoHoras(partida.minutos)} jugadas`;
  const horas = juego.horas && `unas ${numero(juego.horas)}\u00a0h`;
  const datos = [
    juego.anio, juego.plataforma,
    jugado && horas ? `${jugado} de ${horas}` : jugado || (horas && `${horas} para el 100 %`),
    partida && `última partida: ${fecha(partida.ultima)}`,
  ].filter(Boolean);
  poner("trofeos", `${barra(porcentaje)}${grados ? `<ul>${grados}</ul>` : ""}${resumenCompleto(juego)}<p>${datos.map(escapar).join(" · ")}</p>`);
}

// ---------- Estantería ----------

function juegosVisibles(deLaSaga) {
  const texto = $("buscar").value.trim().toLowerCase();
  const filtro = $("filtro").value;
  // Al escribir se busca en todas las pestañas.
  const visibles = (texto ? todosLosJuegos() : deLaSaga).filter((juego) => {
    const { hechos, total } = calcular(juego);
    const estado = hechos === total ? "completados" : hechos ? "en-curso" : "sin-empezar";
    return juego.nombre.toLowerCase().includes(texto) && (filtro === "todos" || filtro === estado);
  });
  const comparar = {
    anio: (a, b) => (a.anio ?? 9999) - (b.anio ?? 9999),
    progreso: (a, b) => calcular(b).porcentaje - calcular(a).porcentaje,
    horas: (a, b) => (a.horas ?? 9999) - (b.horas ?? 9999),
    nombre: (a, b) => a.nombre.localeCompare(b.nombre, "es"),
  };
  return visibles.sort(comparar[$("orden").value]);
}

function pintarEstanteria(elegido, deLaSaga) {
  $("controles").hidden = todosLosJuegos().length <= JUEGOS_PARA_BUSCAR;
  const cajas = juegosVisibles(deLaSaga).map((juego) => {
    const { porcentaje } = calcular(juego);
    const portada = juego.imagen
      ? `<img src="${escapar(juego.imagen)}" alt="${escapar(juego.nombre)}" width="320" height="448">`
      : `<span class="sin-imagen">${escapar(juego.nombre)}</span>`;
    return `
      <li>
        <a href="#${escapar(juego.id)}" data-id="${escapar(juego.id)}" aria-current="${juego === elegido}">
          <span class="caja" style="--color:${color(juego.color)};--caja:${color(juego.caja, "#33445c")}">${portada}</span>
          <b>${porcentaje} %</b>${barra(porcentaje)}
        </a>
      </li>`;
  });
  if (!cajas.length) cajas.push(`<li class="nada">Ningún juego coincide. Cambia la búsqueda o el filtro.</li>`);
  if (editando) cajas.push(`<li><button id="abrir-anadir"><span>+</span>Añadir juego</button></li>`);
  poner("estanteria", cajas.join(""));
}

// ---------- Objetivos ----------

function filaObjetivo(juego, objetivo, hecho) {
  const dia = fechaDe(juego, objetivo);
  const esPlatino = objetivo.grado === "platino";
  const incluido = hecho && !dia && !esPlatino;
  const bloqueado = !editando || incluido || esPlatino || objetivo.noDisponible;
  const nota = objetivo.noDisponible ? "Ya no se puede conseguir."
    : incluido ? (juego.ruta ? "Incluido en otro objetivo o en la ruta." : "Incluido en otro objetivo.")
    : objetivo.auto && !hecho ? "Se marca solo." : "";
  const etiquetas = [objetivo.online && "Online", objetivo.dlc && `DLC ${objetivo.dlc}`].filter(Boolean)
    .map((etiqueta) => `<small>${escapar(etiqueta)}</small>`).join("");
  const texto = `<strong>${escapar(objetivo.nombre)}${etiquetas}</strong>${escapar(objetivo.descripcion)} <em>${nota}</em>`;
  // Los logros ocultos cuentan la historia: se tapan hasta conseguirlos o pulsar en ellos.
  const tapado = objetivo.oculto && !hecho;
  return `
    <li class="${objetivo.noDisponible ? "imposible" : hecho ? "hecho" : ""}">
      <label>
        ${objetivo.grado ? `<span class="grado">${copa(objetivo.grado)}${escapar(objetivo.grado)}</span>` : ""}
        ${tapado ? `<details class="texto"><summary>Logro oculto${etiquetas}</summary>${texto}</details>` : `<span class="texto">${texto}</span>`}
        <span class="estado">
          <input type="checkbox" id="o-${escapar(objetivo.id)}" data-objetivo="${escapar(objetivo.id)}" ${tapado ? `aria-label="Logro oculto"` : ""} ${hecho ? "checked" : ""} ${bloqueado ? "disabled" : ""}>
          ${dia ? fecha(dia) : ""}
        </span>
      </label>
    </li>`;
}

function pintarLista(juego) {
  const ids = conseguidos(juego);
  const ver = document.querySelector("[name=ver]:checked").value;
  const filas = juego.objetivos.filter((objetivo) => {
    const hecho = ids.has(objetivo.id);
    return ver === "todos" || (ver === "conseguidos" ? hecho : !hecho && cuenta(objetivo));
  }).map((objetivo) => filaObjetivo(juego, objetivo, ids.has(objetivo.id)));

  $("titulo-lista").textContent = `Objetivos de ${juego.nombre}`;
  const deDlc = juego.objetivos.filter((objetivo) => objetivo.dlc).length;
  const avisos = (juego.avisos ?? []).map((aviso) => aviso.texto);
  if (deDlc) avisos.push(`Los ${deDlc} logros de DLC salen al final de la lista y no cuentan para el 100 %.`);
  poner("avisos", avisos.length ? `<p>${avisos.map(escapar).join("<br>")}</p>` : "");
  poner("objetivos", filas.join("")
    || `<li class="nada">${ver === "conseguidos" ? "Todavía no has conseguido ninguno." : "No queda nada pendiente."}</li>`);

  const fuente = (texto, f) => (f ? `${texto} <a href="${enlace(f.url)}">${escapar(f.nombre)}</a>.` : "");
  poner("fuentes", [fuente("Lista de", juego.fuenteObjetivos), fuente("Horas de", juego.fuenteHoras)].filter(Boolean).join(" "));
}

// ---------- Edición ----------

function pintarBarraEdicion() {
  const n = contarCambios();
  poner("editar", editando ? `Terminar<span class="largo"> edición</span>` : `Editar<span class="largo"> progreso</span>`);
  $("editar").setAttribute("aria-pressed", editando);
  $("barra-edicion").hidden = !editando;
  $("estado-cambios").textContent = conPrograma ? "Lo que marques se guarda solo."
    : n ? `${n} ${n === 1 ? "cambio" : "cambios"} sin publicar, solo en este navegador.`
    : "Marca en la lista lo que hayas conseguido.";
  $("descartar").hidden = $("abrir-guardar").hidden = conPrograma || !n;
}
