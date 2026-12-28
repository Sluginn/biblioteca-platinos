// Tier list: los personajes de cada juego, por filas. Zero, el asistente de voz, lee la misma lista.
//
// Un personaje se mueve de tres formas: arrastrándolo, pulsándolo y pulsando después su sitio,
// o eligiéndolo con Intro y moviéndolo con las flechas.

const SIN_COLOCAR = "Sin colocar";
const WEB_DEL_PC = "http://localhost:8765/";

// Zero usa los nombres de la lista de figuras de Cemu. Algunos se escriben de otra forma.
const BIEN_ESCRITOS = {
  "Bushwack": "Bushwhack", "Cobra Candabra": "Cobra Cadabra", "Deja Vu": "Déjà Vu", "Dino Rang": "Dino-Rang",
  "Drill Seargeant": "Drill Sergeant", "Hurricane Jet Vac": "Hurricane Jet-Vac", "Jet Vac": "Jet-Vac", "Ka Boom": "Ka-Boom",
  "Lob Star": "Lob-Star", "Pet Vac": "Pet-Vac", "Wham Shell": "Wham-Shell", "Wind Up": "Wind-Up",
};
const bienEscrito = (nombre) => BIEN_ESCRITOS[nombre] ?? nombre;

let elegido = null;   // el personaje pulsado, a la espera de que se pulse su sitio
let arrastre = null;  // el personaje que se está arrastrando
let ultimoAviso = "";

const puedeMover = () => editando && !programaViejo;

// ---------- Pintar ----------

// Las dos mitades de los personajes de Swap Force comparten la imagen de la primera.
const figuraDe = (nombre) => Object.entries(personajes).find(([, [otro]]) => otro.replace(" (abajo)", "") === nombre) ?? ["", ["", "otro"]];

function fichaDe(nombre) {
  const [id, [, elemento]] = figuraDe(nombre);
  const contenido = `
    <span class="retrato"><img src="img/personajes/mini/${escapar(id)}.webp" alt="" width="88" height="88" loading="lazy" draggable="false"></span>
    <strong>${escapar(bienEscrito(nombre))}</strong>${apodos[nombre] ? `<i>«${escapar(apodos[nombre])}»</i>` : ""}`;
  const datos = `class="ficha ${escapar(elemento)}" data-nombre="${escapar(nombre)}"`;
  return `<li>${puedeMover()
    ? `<button ${datos} id="p-${escapar(id)}" aria-pressed="${nombre === elegido}">${contenido}</button>`
    : `<div ${datos}>${contenido}</div>`}</li>`;
}

function pintarTierlist(juego) {
  const lista = listaDe(juego);
  $("tierlist").hidden = !lista;
  if (!lista || arrastre?.copia) return; // mientras se arrastra no se toca nada
  if (!puedeMover() || !Object.values(lista).flat().includes(elegido)) elegido = null;

  $("titulo-tierlist").textContent = `Mi tier list de ${juego.tierlist}`;
  poner("tierlist-nota", notaDe(juego));
  poner("filas", Object.entries(lista)
    .filter(([fila, nombres]) => fila !== SIN_COLOCAR || nombres.length || elegido)
    .map(([fila, nombres]) => `
      <li class="tier" data-fila="${escapar(fila)}">
        <h3>${elegido ? `<button aria-label="Poner al final de la fila ${escapar(fila)}">${escapar(fila)}</button>` : escapar(fila)}</h3>
        <ul>${nombres.map(fichaDe).join("")}</ul>
      </li>`).join(""));
}

function notaDe(juego) {
  if (elegido) {
    return `<b>${escapar(bienEscrito(elegido))}:</b> pulsa otro personaje para ponerlo delante, o la letra de una fila para ponerlo al final. Con el teclado, usa las flechas.`;
  }
  if (!editando) return "Mis favoritos, por orden. Zero, mi asistente de voz, elige al primero que sirve para cada zona. Entre comillas, el apodo con el que se lo pido.";
  if (programaViejo) return "Hay una versión nueva del programa. Reinicia el PC para poder mover personajes.";
  const donde = conPrograma ? ""
    : ` Aquí el cambio se queda en este navegador. Para que lo use Zero, <a href="${WEB_DEL_PC}#${escapar(juego.id)}/tierlist">hazlo en tu PC</a>.`;
  return (ultimoAviso || "Arrastra a cada personaje a su sitio, o púlsalo y pulsa después dónde va. El orden cuenta: Zero elige antes al primero.") + donde;
}

// ---------- Mover ----------

// Lo pone delante de otro personaje o, sin él, al final de la fila.
function colocar(nombre, fila, delanteDe) {
  const juego = juegoElegido();
  if (nombre !== delanteDe) mover(juego, nombre, fila, delanteDe);
  const puesto = listaDe(juego)[fila].indexOf(nombre) + 1;
  ultimoAviso = `<b>${escapar(bienEscrito(nombre))}</b>: ${fila === SIN_COLOCAR ? "sin colocar" : `fila ${escapar(fila)}, puesto ${puesto}`}.`;
  repintar();
  guardar();
}

function elegir(nombre) {
  elegido = nombre;
  repintar();
}

function pulsarEnFilas({ target }) {
  const nombre = target.closest(".ficha")?.dataset.nombre;
  const fila = target.closest(".tier")?.dataset.fila;
  if (!puedeMover() || arrastre?.copia || !fila) return;
  if (!elegido || nombre === elegido) return elegir(elegido ? null : nombre ?? null);
  const movido = elegido;
  elegido = null;
  colocar(movido, fila, nombre);
}

// Izquierda y derecha cambian el puesto; arriba y abajo, la fila.
function moverConTeclado(evento) {
  if (!elegido || evento.target.dataset.nombre !== elegido) return;
  const lista = listaDe(juegoElegido());
  const filas = Object.keys(lista);
  const f = filas.findIndex((fila) => lista[fila].includes(elegido));
  const puesto = lista[filas[f]].indexOf(elegido);
  const destinos = {
    ArrowLeft: puesto > 0 && [filas[f], lista[filas[f]][puesto - 1]],
    ArrowRight: puesto < lista[filas[f]].length - 1 && [filas[f], lista[filas[f]][puesto + 2]],
    ArrowUp: f > 0 && [filas[f - 1]],
    ArrowDown: f < filas.length - 1 && [filas[f + 1], lista[filas[f + 1]][0]],
  };
  if (!(evento.key in destinos)) return;
  evento.preventDefault();
  if (destinos[evento.key]) colocar(elegido, ...destinos[evento.key]);
  document.activeElement.scrollIntoView({ block: "nearest" });
}

// ---------- Arrastrar ----------
// Con el ratón empieza al moverlo; con el dedo, al dejarlo quieto un momento, para que se pueda bajar por la página.

function tocarFicha(evento) {
  const ficha = evento.target.closest("button.ficha");
  if (!ficha || evento.button || arrastre) return;
  const conDedo = evento.pointerType === "touch";
  arrastre = { ficha, conDedo, puntero: evento.pointerId, x: evento.clientX, y: evento.clientY };
  if (conDedo) arrastre.reloj = setTimeout(levantar, 250);
}

function levantar() {
  const { ficha, puntero } = arrastre;
  const { left, top, width } = ficha.getBoundingClientRect();
  const copia = ficha.cloneNode(true);
  copia.removeAttribute("id");
  copia.classList.add("copia");
  copia.style.width = `${width}px`;
  document.body.append(copia);
  ficha.classList.add("hueco");
  ficha.setPointerCapture(puntero);
  Object.assign(arrastre, { copia, dx: left - arrastre.x, dy: top - arrastre.y });
  seguirPuntero();
}

function moverPuntero({ clientX, clientY, pointerId }) {
  if (arrastre?.puntero !== pointerId) return;
  if (!arrastre.copia) {
    const lejos = Math.hypot(clientX - arrastre.x, clientY - arrastre.y) > 6;
    if (!lejos) return;
    if (arrastre.conDedo || arrastre.cancelado) return terminarArrastre(); // está bajando por la página, o se ha arrepentido
    levantar();
  }
  Object.assign(arrastre, { x: clientX, y: clientY });
}

// En cada fotograma: mueve la copia, señala el sitio y, si en el borde de la pantalla sigue habiendo lista, baja o sube la página.
function seguirPuntero() {
  if (!arrastre?.copia || arrastre.cancelado) return;
  const { copia, ficha, x, y, dx, dy } = arrastre;
  copia.style.translate = `${x + dx}px ${y + dy}px`;
  const borde = 90;
  const lista = $("filas").getBoundingClientRect();
  if (y < borde && lista.top < 0) scrollBy(0, (y - borde) / 6);
  else if (y > innerHeight - borde && lista.bottom > innerHeight - borde) scrollBy(0, (y - innerHeight + borde) / 6);

  const fila = document.elementFromPoint(x, y)?.closest(".tier");
  const otras = [...(fila?.querySelectorAll(".ficha") ?? [])].filter((otra) => otra !== ficha);
  const siguiente = otras.find((otra) => {
    const caja = otra.getBoundingClientRect();
    return y < caja.top || (y < caja.bottom && x < caja.left + caja.width / 2);
  });
  senalar(fila, siguiente, otras.at(-1));
  arrastre.destino = fila && [fila.dataset.fila, siguiente?.dataset.nombre];
  requestAnimationFrame(seguirPuntero);
}

function senalar(fila, siguiente, ultima) {
  const marcar = (clase, elemento) => {
    for (const marcado of document.querySelectorAll(`#filas .${clase}`)) marcado.classList.toggle(clase, marcado === elemento);
    elemento?.classList.add(clase);
  };
  marcar("destino", fila);
  marcar("antes", siguiente);
  marcar("despues", siguiente ? null : ultima);
}

function soltar({ pointerId }) {
  if (arrastre?.puntero !== pointerId) return;
  const { copia, ficha, destino, cancelado } = arrastre;
  // El navegador puede dar por pulsada la ficha al soltarla: se espera a que pase para volver a atender.
  if (copia) setTimeout(() => {
    terminarArrastre();
    if (destino && !cancelado) colocar(ficha.dataset.nombre, ...destino);
  });
  else terminarArrastre();
}

function terminarArrastre() {
  if (!arrastre) return;
  cancelarArrastre();
  arrastre = null;
}

function cancelarArrastre() {
  clearTimeout(arrastre.reloj);
  arrastre.copia?.remove();
  arrastre.ficha.classList.remove("hueco");
  arrastre.cancelado = true; // hasta que se suelte
  senalar();
}

function prepararTierlist() {
  const filas = $("filas");
  filas.addEventListener("click", pulsarEnFilas);
  filas.addEventListener("keydown", moverConTeclado);
  filas.addEventListener("pointerdown", tocarFicha);
  window.addEventListener("pointermove", moverPuntero);
  window.addEventListener("pointerup", soltar);
  window.addEventListener("pointercancel", terminarArrastre);
  window.addEventListener("keydown", ({ key }) => {
    if (key !== "Escape") return;
    if (arrastre) cancelarArrastre();
    else if (elegido) elegir(null);
  });
  // Mientras se arrastra con el dedo, ni se mueve la página ni sale el menú de la imagen.
  filas.addEventListener("touchmove", (evento) => arrastre?.copia && evento.preventDefault(), { passive: false });
  filas.addEventListener("contextmenu", (evento) => arrastre?.conDedo && evento.preventDefault());
}
