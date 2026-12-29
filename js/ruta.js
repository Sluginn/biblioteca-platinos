// La ruta: la guía por pasos de un juego, con casillas para saber por dónde vas.

function pintarRuta(juego) {
  const { ruta } = juego;
  $("ruta").hidden = !ruta;
  if (!ruta) return;

  const pasos = pasosDe(juego);
  const vueltas = pasos.filter((paso) => paso.porCapitulo);
  const extras = pasos.filter((paso) => !paso.porCapitulo);
  const actual = pasos.find((paso) => !paso.completo);

  $("titulo-ruta").textContent = tituloDeRuta(juego);
  poner("ahora", ahoraToca(ruta, actual));
  $("ruta-resumen").textContent = ruta.resumen;
  poner("figuras", (ruta.figuras ?? []).map((figura) => `
    <li>${miniatura(figura.imagen)}<span><strong>${escapar(figura.nombre)}</strong>${escapar(figura.para)}</span></li>`).join(""));
  // Outer Wilds se juega en cualquier orden: no tiene tramos, solo listas.
  $("tramos").hidden = !ruta.capitulos;
  if (ruta.capitulos) pintarTramos(juego, vueltas, actual);
  $("titulo-extras").textContent = ruta.capitulos ? `Entre ${tramoDe(juego)} y ${tramoDe(juego)}` : "En el orden que quieras";
  poner("extras", extras.map((paso) => `
    <section>
      <h4>${escapar(paso.nombre)}</h4>${cuentaDe(paso)}<p>${escapar(paso.texto)}</p>
      <ul>${paso.casillas.map((casilla) => `
        <li><label>${casillaDe(juego, paso, casilla)}<span><strong>${escapar(casilla.nombre)}</strong>${escapar(casilla.nota)}</span></label></li>`).join("")}
      </ul>
    </section>`).join(""));
  poner("ruta-fuentes", `Ruta hecha con las guías de ${ruta.fuentes.map((fuente) =>
    `<a href="${enlace(fuente.url)}">${escapar(fuente.nombre)}</a>`).join("; ")}. ${escapar(ruta.nota)} Lo que marques aquí se marca solo en los objetivos.`);
}

// Si el juego tiene su propio 100 %, la ruta lleva solo al platino.
const tituloDeRuta = (juego) => (juego.completo ? "Ruta al platino" : "Ruta al 100 %");

// Los juegos sin capítulos dicen en "tramo" cómo se llaman los suyos: misión, etapa...
const tramoDe = (juego) => juego.ruta.tramo ?? "capítulo";
const mayuscula = (texto) => texto[0].toUpperCase() + texto.slice(1);

function pintarTramos(juego, vueltas, actual) {
  $("titulo-tramos").textContent = `${mayuscula(tramoDe(juego))} a ${tramoDe(juego)}`;
  poner("vueltas", vueltas.map((paso) => `
    <li${paso === actual ? ` aria-current="step"` : ""}><h4>${escapar(paso.nombre)}</h4>${cuentaDe(paso)}<p>${escapar(paso.texto)}</p></li>`).join(""));
  pintarTabla("capitulos", juego, vueltas, { actual });
}

const miniatura = (imagen) => `<img src="img/personajes/mini/${escapar(imagen)}.webp" alt="" width="56" height="56" loading="lazy">`;

const cuentaDe = (paso) => `<p class="cuenta"><b>${Math.min(paso.hechas.size, paso.necesarias)}</b> de ${paso.necesarias}</p>`;

// Si el paso entero se ha marcado abajo, en los objetivos, sus casillas no se pueden quitar de una en una.
function casillaDe(juego, paso, casilla, nombre = "", tabla = "ruta") {
  const hecha = paso.hechas.has(casilla.id);
  const bloqueada = !editando || (hecha && !fechaDe(juego, casilla));
  return `<input type="checkbox" id="${tabla}-${escapar(casilla.id)}" data-objetivo="${escapar(casilla.id)}"
    ${nombre ? `aria-label="${escapar(nombre)}"` : ""} ${hecha ? "checked" : ""} ${bloqueada ? "disabled" : ""}>`;
}

// Lo que hay que hacer o recoger en un capítulo: [["Fruit Fight", "Casi al final, zona de trepar."], ...]
const apuntesDe = (capitulo) => (capitulo.apuntes ?? [])
  .map(([que, como]) => `<span><b>${escapar(que)}.</b> ${escapar(como)}</span>`).join("");

// La primera casilla sin marcar del primer paso sin completar.
function ahoraToca(ruta, paso) {
  if (!paso) return `<p><strong>Ruta completada</strong></p>`;
  const casilla = primeraPendiente(paso);
  const tiempo = paso.conTiempo ? ` Baja de ${casilla.tiempo} para las 3 estrellas.` : "";
  const figura = paso.apuntes && casilla.figura || ruta.figuras?.[0].imagen;
  return `${figura ? miniatura(figura) : ""}
    <p>Ahora toca<strong>${escapar(casilla.nombre)}</strong>${escapar(paso.nombre)}.${tiempo}${paso.apuntes ? apuntesDe(casilla) : ""}</p>`;
}

const apuntesConFigura = (capitulo) => (capitulo.apuntes
  ? `<div>${capitulo.figura ? miniatura(capitulo.figura) : ""}<p>${apuntesDe(capitulo)}</p></div>` : "");

// Una fila por capítulo y una columna por paso. En el móvil los apuntes bajan a su propia línea (css);
// los "role" hacen que, aun así, los lectores de pantalla la lean como una tabla.
function pintarTabla(id, juego, vueltas, { actual, cabecera = "Qué hacer", apuntes = apuntesConFigura } = {}) {
  const columnas = vueltas.map((paso) => `
    <th role="columnheader" scope="col"${paso === actual ? ` aria-current="step"` : ""}>${escapar(paso.corto ?? paso.nombre)}</th>`).join("");
  const filas = juego.ruta.capitulos.map((capitulo, i) => {
    const celdas = vueltas.map((paso) => {
      const casilla = paso.casillas.find((otra) => otra.capitulo === capitulo.id);
      if (!casilla) return `<td role="cell"></td>`;
      return `
      <td role="cell"><label>${casillaDe(juego, paso, casilla, `${capitulo.nombre}, ${paso.nombre}`, id)}${paso.conTiempo ? escapar(capitulo.tiempo) : ""}</label></td>`;
    }).join("");
    return `
      <tr role="row">
        <th role="rowheader" scope="row"><div>${juego.ruta.sinNumeros ? "" : `<i>${i + 1}</i>`}<span>${escapar(capitulo.nombre)}${capitulo.jefe ? " <small>Jefe</small>" : ""}</span></div></th>
        <td role="cell" class="apuntes">${apuntes(capitulo)}</td>${celdas}
      </tr>`;
  }).join("");
  poner(id, `
    <thead role="rowgroup"><tr role="row"><th role="columnheader" scope="col">${mayuscula(escapar(tramoDe(juego)))}</th><th role="columnheader" scope="col" class="apuntes">${cabecera}</th>${columnas}</tr></thead>
    <tbody role="rowgroup">${filas}</tbody>`);
  $(id).style.setProperty("--columnas", vueltas.length);
}
