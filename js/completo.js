// 100 % del juego: todo lo que se puede hacer en él, aparte de los logros que pide el platino.

function pintarCompleto(juego) {
  const { completo } = juego;
  $("completo").hidden = !completo;
  if (!completo) return;

  const { estrellas, partes, capitulos, porcentaje } = calcularCompleto(juego);
  poner("completo-total", `<p><b>${porcentaje} %</b>${escapar(completo.resumen)} El platino va aparte y sale solo de los logros.</p>${barra(porcentaje)}`);

  $("de-capitulos").hidden = !estrellas.length;
  $("titulo-estrellas").textContent = `Estrellas de los capítulos: ${capitulos.hechas} de ${capitulos.total}`;
  poner("estrellas", estrellas.map((estrella) => `
    <li><h4>${escapar(estrella.nombre)}</h4>${cuentaDe(estrella)}<p>${escapar(estrella.texto)}</p></li>`).join(""));
  if (estrellas.length) {
    pintarTabla("estrellas-capitulos", juego, estrellas, {
      cabecera: completo.capitulos ? "Qué pide" : "",
      apuntes: (capitulo) => (completo.capitulos ? `<p>${apuntesDe({ apuntes: completo.capitulos[capitulo.id] })}</p>` : ""),
    });
  }

  $("titulo-partes").textContent = estrellas.length ? "Lo demás" : "Por partes";
  poner("partes", partes.map((parte) => `
    <section>
      <h4>${escapar(parte.nombre)}</h4>
      <p class="cuenta">${cuentaDeParte(parte)} de ${numero(parte.total)} ${escapar(parte.unidad)}</p>
      ${barra(porciento(parte.hechas, parte.total))}
      <p>${escapar(parte.texto)}</p>
    </section>`).join(""));

  const avisos = [completo.nota, programaSinCuentas && "Para apuntar números, reinicia el programa: el que está abierto es anterior a esta parte."];
  poner("completo-fuentes", `${avisos.filter(Boolean).map(escapar).join(" ")} Datos de ${completo.fuentes.map((fuente) =>
    `<a href="${enlace(fuente.url)}">${escapar(fuente.nombre)}</a>`).join(" y ")}.`);
}

// Mientras se edita, un recuadro para escribir el número. Lo que sale de la ruta se marca allí.
function cuentaDeParte(parte) {
  if (parte.paso || !editando) return `<b>${numero(parte.hechas)}</b>`;
  return `<input type="number" id="parte-${escapar(parte.id)}" data-parte="${escapar(parte.id)}" min="0" max="${Number(parte.total)}"
    value="${parte.hechas}" aria-label="${escapar(parte.nombre)}" ${programaSinCuentas ? "disabled" : ""}>`;
}

// La línea de la cabecera, debajo de las copas.
function resumenCompleto(juego) {
  if (!juego.completo) return "";
  const { porcentaje } = calcularCompleto(juego);
  return `<a class="completo" href="#${escapar(juego.id)}/completo"><span>100 % del juego</span>${barra(porcentaje)}<b>${porcentaje} %</b></a>`;
}
