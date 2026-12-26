// Qué jugar hoy: el siguiente paso más asequible de los juegos a medias.

const PROPUESTAS = 3;

function pintarHoy() {
  const propuestas = calcularPropuestas();
  $("hoy").hidden = !propuestas.length;
  poner("propuestas", propuestas.map(({ juego, nombre, texto, rareza }) => `
    <li><a href="#${escapar(juego.id)}" data-id="${escapar(juego.id)}">
      <img src="${escapar(juego.imagen)}" alt="" width="320" height="448">
      <span>${escapar(juego.nombre)}<strong>${escapar(nombre)}</strong>${escapar(texto)}
        ${rareza ? `<em>Lo tiene el ${Math.round(rareza)} % de los jugadores</em>` : ""}</span>
    </a></li>`).join(""));
}

// Primero el último juego que has abierto; después, de más a menos gente que lo tiene.
function calcularPropuestas() {
  return todosLosJuegos()
    .filter((juego) => juego.imagen && calcular(juego).hechos > 0)
    .map((juego) => ({ juego, ...siguienteDe(juego) }))
    .filter((propuesta) => propuesta.nombre)
    .sort((a, b) => (b.juego.id === partidas.ultimo) - (a.juego.id === partidas.ultimo) || (b.rareza ?? 0) - (a.rareza ?? 0))
    .slice(0, PROPUESTAS);
}

// En los de Steam, el logro pendiente más común, sin contar los ocultos ni los que piden jugar
// con más gente. En los demás no se sabe cuánta gente los tiene: sale lo que toca en la ruta.
function siguienteDe(juego) {
  if (juego.ruta && juego.plataforma !== "Steam") {
    const paso = pasosDe(juego).find((otro) => !otro.completo);
    return paso && { nombre: primeraPendiente(paso).nombre, texto: paso.nombre };
  }
  const ids = conseguidos(juego);
  const [comun] = disponibles(juego)
    .filter((objetivo) => !ids.has(objetivo.id) && !objetivo.oculto && !objetivo.online)
    .sort((a, b) => (b.rareza ?? 0) - (a.rareza ?? 0));
  return comun && { nombre: comun.nombre, texto: comun.descripcion, rareza: comun.rareza };
}
