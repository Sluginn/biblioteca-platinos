// Arranque de la página y lo que pasa al pulsar cada cosa.

let ejemplo = null; // datos inventados del ranking, mientras se enseña el ejemplo

// ---------- Cambiar de juego ----------

const esperar = (milisegundos) => new Promise((listo) => setTimeout(listo, milisegundos));

function precargar(juego) {
  return Promise.allSettled(imagenesDelJuego(juego).map((ruta) => {
    const imagen = new Image();
    imagen.src = ruta;
    return imagen.decode();
  }));
}

// Baja a la parte que diga la dirección: #skylanders-giants/tierlist
function irAParte() {
  const id = location.hash.split("/")[1];
  if (!(id in PARTES)) return;
  $(id).scrollIntoView();
  $(id).focus({ preventScroll: true }); // para seguir desde ahí con el teclado
}

// Funde un juego con otro. Antes espera a sus imágenes, pero nunca más de 0,4 segundos.
async function cambiarDeJuego() {
  if (juegoElegido().id === juegoPintado) return irAParte();
  const sinAnimacion = !document.startViewTransition || matchMedia("(prefers-reduced-motion: reduce)").matches;
  const cambiar = () => {
    pintar();
    irAParte();
  };
  if (sinAnimacion) return cambiar();
  await Promise.race([precargar(juegoElegido()), esperar(400)]);
  document.startViewTransition(cambiar);
}

// ---------- Guardar ----------

let envio = Promise.resolve();

// Guarda en el navegador y, si el programa está abierto, también en los archivos.
function guardar() {
  if (!guardarEnNavegador()) $("estado-cambios").textContent = "Este navegador no deja guardar: copia tus cambios antes de cerrar.";
  envio = envio.then(enviar); // de uno en uno, para que ninguno se adelante
}

async function enviar() {
  if (!conPrograma || !contarCambios()) return;
  try {
    await guardarEnPC();
    repintar();
  } catch (error) {
    console.error(error);
    $("estado-cambios").textContent = "No se ha podido guardar en el PC. ¿Sigue abierto el programa?";
  }
}

function abrirGuardar() {
  $("archivos").innerHTML = archivosNuevos().map(([ruta, contenido], i) => `
    <label>${ruta}<textarea id="archivo-${i}" rows="5" readonly>${escapar(JSON.stringify(contenido, null, 2))}</textarea></label>
    <button class="principal" data-copiar="archivo-${i}">Copiar ${ruta.split("/")[1]}</button>`).join("");
  $("dialogo-guardar").showModal();
}

async function copiar(boton) {
  const texto = $(boton.dataset.copiar);
  try {
    await navigator.clipboard.writeText(texto.value);
    boton.textContent = "Copiado";
  } catch {
    texto.focus();
    texto.select();
    boton.textContent = "Seleccionado: pulsa Ctrl+C";
  }
}

// ---------- Eventos ----------

function prepararEventos() {
  window.addEventListener("hashchange", cambiarDeJuego);

  $("editar").addEventListener("click", () => {
    editando = !editando;
    repintar();
  });

  // Estantería
  $("controles").addEventListener("input", repintar);
  $("estanteria").addEventListener("click", ({ target }) => {
    if (target.closest("#abrir-anadir")) $("dialogo-anadir").showModal();
  });
  // Las carátulas, en la estantería y en «Qué jugar hoy», llevan a su juego
  for (const id of ["estanteria", "hoy"]) {
    $(id).addEventListener("click", ({ target }) => {
      if (target.closest("a") && $("juego").getBoundingClientRect().top < -80) $("juego").scrollIntoView();
    });
    $(id).addEventListener("pointerover", ({ target }) => {
      const juego = todosLosJuegos().find((otro) => otro.id === target.closest("a")?.dataset.id);
      if (juego) precargar(juego);
    });
  }

  // Objetivos, casillas de la ruta y lo del 100 %
  $("ver").addEventListener("change", repintar);
  for (const id of ["objetivos", "ruta", "completo"]) {
    $(id).addEventListener("change", ({ target }) => {
      const juego = juegoElegido();
      const { objetivo, parte } = target.dataset;
      if (parte) target.value = contar(juego, juego.completo.partes.find((otra) => otra.id === parte), target.valueAsNumber);
      else marcar(juego, objetivo, target.checked);
      repintar();
      guardar();
    });
  }

  prepararTierlist();
  $("atajos").addEventListener("click", ({ target }) => target.hash === location.hash && irAParte());

  // Ranking
  $("ver-ejemplo").addEventListener("click", async () => {
    ejemplo = await cargar("datos/ejemplo.json");
    pintar();
  });
  $("quitar-ejemplo").addEventListener("click", () => {
    ejemplo = null;
    pintar();
  });

  // Añadir un juego
  $("form-anadir").addEventListener("submit", (evento) => {
    evento.preventDefault();
    const juego = anadirJuego(Object.fromEntries(new FormData(evento.target)));
    const falla = typeof juego === "string";
    $("error-anadir").textContent = falla ? juego : "";
    if (falla) return;
    evento.target.reset();
    $("dialogo-anadir").close();
    location.hash = juego.id;
    guardar();
  });

  // Guardar o descartar a mano, cuando no está el programa
  $("abrir-guardar").addEventListener("click", abrirGuardar);
  $("archivos").addEventListener("click", ({ target }) => target.dataset.copiar && copiar(target));
  $("descartar").addEventListener("click", () => $("dialogo-descartar").showModal());
  $("confirmar-descartar").addEventListener("click", () => {
    olvidarCambios();
    $("dialogo-descartar").close();
    pintar();
  });
  for (const boton of document.querySelectorAll("[data-cerrar]")) {
    boton.addEventListener("click", () => boton.closest("dialog").close());
  }
}

// ---------- Inicio ----------

// Con el programa abierto, la página se pone al día sola mientras juegas.
async function refrescar() {
  if (document.hidden) return;
  try {
    await cargarDatos();
    repintar();
  } catch { /* el programa se ha cerrado: se queda lo último que había */ }
}

async function iniciar() {
  try {
    [personajes, apodos] = await Promise.all([cargar("datos/personajes.json"), cargar("datos/apodos.json"), buscarPrograma(), cargarDatos()]);
  } catch (error) {
    console.error(error);
    $("resumen").textContent = "No se han podido cargar los datos. Si has abierto el archivo directamente, usa Live Server o iniciar.bat.";
    return;
  }
  editando = conPrograma; // en tu PC se puede marcar sin pulsar nada antes
  leerDelNavegador();
  prepararEventos();
  pintar();
  document.body.classList.add("cargada");
  irAParte();
  if (conPrograma) {
    guardar(); // por si quedó algo pendiente de otra vez
    setInterval(refrescar, 20000);
    document.addEventListener("visibilitychange", refrescar);
  }
}

iniciar();
