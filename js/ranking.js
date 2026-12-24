// Ranking de los personajes más usados, en general y en cada juego.
//
// Cada figura guarda cuántos segundos ha estado en el portal. El programa reparte
// ese tiempo entre los juegos mirando cuál está abierto (partidas.uso).

const ES_MITAD = (id) => id >= 1000 && id < 3000;

// Nombre, elemento e imagen de una figura.
// En Swap Force cada figura son dos mitades: 1000 la de abajo y 2000 la de arriba.
function personajeDe(figura) {
  const id = ES_MITAD(figura.id) ? 1000 + (figura.id % 1000) : figura.id;
  const [nombre, elemento, variantes = []] = personajes[id] ?? [figura.nombre, "otro"];
  const variante = String(figura.clave).split("-")[1];
  return {
    nombre: ES_MITAD(figura.id) ? nombre.replace(/ \((abajo|arriba)\)$/, "") : figura.nombre,
    elemento,
    imagen: !personajes[id] ? null : variantes.includes(variante) ? `${id}-${variante}` : `${id}`,
  };
}

// Devuelve [{ nombre, elemento, imagen, segundos, nivel }], del más usado al menos usado.
// Sin juego cuenta el tiempo total de cada figura; con juego, solo el de ese juego.
function calcularRanking(datos, idJuego) {
  const lista = new Map();
  for (const figura of datos.figuras ?? []) {
    const uso = idJuego ? datos.uso?.[idJuego]?.[figura.clave] : figura;
    if (!uso) continue;
    const personaje = personajeDe(figura);
    const segundos = uso.segundos > 5000 * 3600 ? 0 : uso.segundos; // más de 5000 horas: dato mal guardado
    // Las dos mitades son un solo personaje: vale la más usada.
    const clave = ES_MITAD(figura.id) ? personaje.imagen : figura.clave;
    const otra = lista.get(clave);
    lista.set(clave, {
      ...personaje,
      segundos: Math.max(segundos, otra?.segundos ?? 0),
      nivel: Math.max(uso.nivel, otra?.nivel ?? 0),
    });
  }
  return [...lista.values()]
    .sort((a, b) => b.segundos - a.segundos || b.nivel - a.nivel || a.nombre.localeCompare(b.nombre, "es"));
}

// ---------- Pintar ----------

// "mini" es la versión pequeña de la imagen; la grande solo hace falta en el podio.
function imagenDe(personaje, mini) {
  const ruta = personaje.imagen
    ? `img/personajes/${mini ? "mini/" : ""}${personaje.imagen}.webp`
    : `img/elementos/${personaje.elemento}.webp`;
  return `<img src="${escapar(ruta)}" alt="" loading="lazy" decoding="async">`;
}

const usoDe = (personaje) => (personaje.segundos
  ? `${textoHoras(personaje.segundos / 60)}, nivel ${numero(personaje.nivel)}`
  : `Nivel ${numero(personaje.nivel)}`);

const filaDe = (personaje, extra = "") => `
  <li class="${escapar(personaje.elemento)}">
    <span class="medalla">${imagenDe(personaje, true)}</span>
    <span><strong>${escapar(personaje.nombre)}</strong>${usoDe(personaje)}${extra}</span>
  </li>`;

function pintarRanking(datos, juegos, esEjemplo) {
  const general = calcularRanking(datos);
  const hayTiempo = general.some((personaje) => personaje.segundos);
  $("ranking").classList.toggle("vacio", !general.length);
  $("sin-datos").hidden = general.length > 0;
  $("quitar-ejemplo").hidden = !esEjemplo;
  $("ranking-nota").textContent = esEjemplo ? "Ejemplo con datos inventados."
    : !general.length ? ""
    : hayTiempo ? "Ordenados por el tiempo que han pasado en el portal."
    : "Ordenados por nivel, porque todavía no hay tiempo de uso.";

  // Sin datos, el podio enseña tres siluetas.
  const podio = general.length ? general.slice(0, 3) : ["16", "19", "14"].map((id) => ({ imagen: id, elemento: "otro" }));
  poner("podio", podio.map((personaje) => `
    <li class="${escapar(personaje.elemento)}">
      ${imagenDe(personaje, !general.length)}
      <div class="escalon">${personaje.nombre ? `<strong>${escapar(personaje.nombre)}</strong>${usoDe(personaje)}` : "<strong>?</strong>"}</div>
    </li>`).join(""));
  // La barra compara con el primero, por tiempo o por nivel.
  const valor = (personaje) => (hayTiempo ? personaje.segundos : personaje.nivel);
  poner("resto", general.slice(3, 10)
    .map((personaje) => filaDe(personaje, barra((valor(personaje) / valor(general[0])) * 100))).join(""));

  poner("por-juego", juegos.map((juego) => {
    const lista = calcularRanking(datos, juego.id);
    const primero = lista[0] ?? { imagen: juego.personaje, elemento: "otro" };
    return `
      <li class="${lista.length ? "" : "vacio"}" style="--color:${color(juego.color)}">
        <div class="escena">
          ${juego.fondo ? `<img class="paisaje" src="${escapar(juego.fondo)}" alt="" loading="lazy" decoding="async">` : ""}
          ${juego.logo ? `<img class="logo" src="${escapar(juego.logo)}" alt="${escapar(juego.nombre)}" loading="lazy" decoding="async">` : `<strong>${escapar(juego.nombre)}</strong>`}
          ${imagenDe(primero, true).replace("<img", '<img class="estrella"')}
        </div>
        ${lista.length
          ? `<p class="primero"><strong>${escapar(primero.nombre)}</strong>${usoDe(primero)}</p>
             <ol start="2">${lista.slice(1, 5).map((personaje) => filaDe(personaje)).join("")}</ol>`
          : `<p class="primero">Sin partidas todavía</p>`}
      </li>`;
  }).join(""));
}
