/* ============================================================
   Dashboard personal — lógica de la app
   Todo se guarda en el propio iPhone (localStorage).
   Lo único que llega de fuera es precios.json, que una tarea
   automática de GitHub actualiza cada mañana.
   ============================================================ */
"use strict";

const CLAVE = "dashboard.v1";          // nombre del cajón donde se guardan tus datos
const CLAVE_PRECIOS = "dashboard.precios";

/* ---------- Datos ---------- */

function datosVacios() {
  return { diario: {}, posiciones: [], cuentas: [], metas: [], historial: {} };
}

function cargar() {
  try {
    const d = JSON.parse(localStorage.getItem(CLAVE));
    return Object.assign(datosVacios(), d || {});
  } catch { return datosVacios(); }
}

let datos = cargar();
let precios = JSON.parse(localStorage.getItem(CLAVE_PRECIOS) || "null"); // última copia conocida

function guardar() {
  localStorage.setItem(CLAVE, JSON.stringify(datos));
}

const nuevoId = () => Math.random().toString(36).slice(2, 10);

/* ---------- Fechas ---------- */

// Fecha local en formato AAAA-MM-DD (sin líos de zona horaria)
function clave(fecha) {
  const a = fecha.getFullYear(), m = String(fecha.getMonth() + 1).padStart(2, "0"), d = String(fecha.getDate()).padStart(2, "0");
  return `${a}-${m}-${d}`;
}
const hoy = () => new Date();
function sumarDias(fecha, n) { const f = new Date(fecha); f.setDate(f.getDate() + n); return f; }
function desdeClave(k) { const [a, m, d] = k.split("-").map(Number); return new Date(a, m - 1, d); }
function diasEntre(a, b) { return Math.round((desdeClave(clave(b)) - desdeClave(clave(a))) / 86400000); }

const DIAS = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];
const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
const MESES_CORTOS = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sept", "oct", "nov", "dic"];
const mayus = (t) => t.charAt(0).toUpperCase() + t.slice(1);

/* ---------- Números ---------- */

// Formato español con punto de miles siempre (1.240), también en números de 4 cifras
function fmt(n, decimales = 0) {
  const signo = n < 0 ? "−" : "";
  const [ent, dec] = Math.abs(n).toFixed(decimales).split(".");
  const conMiles = ent.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return signo + conMiles + (dec ? "," + dec : "");
}
// En las metas, si el número no es entero se muestra con un decimal (0,8 y no 1)
const fmtMeta = (n) => fmt(n, Number.isInteger(n) ? 0 : 1);
const fmtSigno = (n, dec = 0) => (n > 0 ? "+" : "") + fmt(n, dec);
const leerNumero = (t) => {
  // Acepta "1.234,56", "1234.56" o "1234,56"
  if (t == null) return NaN;
  let s = String(t).trim().replace(/\s|€/g, "");
  if (s.includes(",")) s = s.replace(/\./g, "").replace(",", ".");
  return parseFloat(s);
};
const esc = (t) => String(t ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

/* ---------- Cálculos ---------- */

function valorPosicion(p) {
  const q = precios?.precios?.[p.ticker];
  if (!q) return null;
  return { valor: q.precio * p.participaciones, cambioDia: q.anterior ? (q.precio / q.anterior - 1) : null, q };
}

function totales() {
  let inversiones = 0, sinPrecio = 0;
  for (const p of datos.posiciones) {
    const v = valorPosicion(p);
    if (v) inversiones += v.valor; else sinPrecio++;
  }
  const bancos = datos.cuentas.filter((c) => c.tipo !== "efectivo").reduce((s, c) => s + c.saldo, 0);
  const efectivo = datos.cuentas.filter((c) => c.tipo === "efectivo").reduce((s, c) => s + c.saldo, 0);
  return { inversiones, bancos, efectivo, total: inversiones + bancos + efectivo, sinPrecio };
}

// Apunta el patrimonio de hoy para poder comparar con la semana pasada
function apuntarHistorial() {
  const t = totales();
  if (t.total > 0) { datos.historial[clave(hoy())] = Math.round(t.total); guardar(); }
}

// Patrimonio de hace unos 7 días (o el más cercano anterior)
function cambioSemana() {
  const objetivo = clave(sumarDias(hoy(), -7));
  const fechas = Object.keys(datos.historial).filter((k) => k <= objetivo).sort();
  if (!fechas.length) return null;
  const f = fechas[fechas.length - 1];
  if (diasEntre(desdeClave(f), hoy()) > 14) return null;
  return totales().total - datos.historial[f];
}

function racha() {
  let n = 0, d = hoy();
  if (!datos.diario[clave(d)]) d = sumarDias(d, -1);   // si hoy aún no has escrito, no rompe la racha
  while (datos.diario[clave(d)]) { n++; d = sumarDias(d, -1); }
  return n;
}

// Busca la frase de una fecha, o la más cercana dentro de ±2 días
function fraseCerca(fecha) {
  for (const delta of [0, -1, 1, -2, 2]) {
    const k = clave(sumarDias(fecha, delta));
    if (datos.diario[k]) return { k, texto: datos.diario[k] };
  }
  return null;
}

/* ---------- Pequeñas ayudas de interfaz ---------- */

const $ = (sel, raiz = document) => raiz.querySelector(sel);
let retraso = 0;
// Cada bloque que entra lleva un poco más de retraso: efecto escalonado
const ent = () => { const r = retraso; retraso += 0.06; return `class="ent" style="animation-delay:${r.toFixed(2)}s"`; };
const entCls = (extra) => { const r = retraso; retraso += 0.06; return `class="ent ${extra}" style="animation-delay:${r.toFixed(2)}s"`; };

// Los números grandes cuentan hasta su valor al abrir la pestaña
function animarCifras(raiz) {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  raiz.querySelectorAll("[data-cuenta]").forEach((el) => {
    const final = parseFloat(el.dataset.cuenta), dec = parseInt(el.dataset.dec || "0", 10);
    const inicio = performance.now(), dur = 900;
    const paso = (t) => {
      const x = Math.min(1, (t - inicio) / dur);
      const e = 1 - Math.pow(1 - x, 4);           // frena suave al final
      el.textContent = fmt(final * e, dec);
      if (x < 1) requestAnimationFrame(paso);
    };
    requestAnimationFrame(paso);
  });
}

const ICONO_LAPIZ = `<svg aria-hidden="true" viewBox="0 0 24 24"><path d="M4 20h4L19 9l-4-4L4 16z"/></svg>`;
const ICONO_AJUSTES = `<svg aria-hidden="true" viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>`;
const ICONO_RELOJ = `<svg aria-hidden="true" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>`;

/* ============================================================
   PANTALLAS
   ============================================================ */

function vistaInicio() {
  const h = hoy(), k = clave(h);
  const n = racha();
  // Cuadritos de los últimos 14 días
  let cuadros = "";
  for (let i = 13; i >= 0; i--) {
    const kd = clave(sumarDias(h, -i));
    cuadros += `<span class="${datos.diario[kd] ? "si" : ""} ${i === 0 ? "hoy" : ""}"></span>`;
  }
  const escritos = Object.keys(datos.diario).filter((kd) => kd >= clave(sumarDias(h, -13))).length;

  const recuerdo = (titulo, fecha, vacioTxt) => {
    const r = fraseCerca(fecha);
    if (!r) return `<article ${entCls("recuerdo vacio")}><div class="fila-titulo"><span class="etiqueta">${titulo}</span></div><p>${vacioTxt}</p></article>`;
    const f = desdeClave(r.k);
    return `<article ${entCls("recuerdo")}><div class="fila-titulo"><span class="etiqueta">${titulo}</span><span class="sub" style="font-size:12px">${f.getDate()} ${MESES_CORTOS[f.getMonth()]}</span></div><p>${esc(r.texto)}</p></article>`;
  };
  const haceUnMes = new Date(h.getFullYear(), h.getMonth() - 1, h.getDate());
  const t = totales();
  const cs = cambioSemana();

  return `
  <header ${entCls("fila-titulo")} >
    <div class="cabecera" style="gap:4px">
      <span class="sub" style="font-size:13px">${mayus(DIAS[h.getDay()])}</span>
      <h1 class="fecha-grande">${h.getDate()} de ${MESES[h.getMonth()]}</h1>
    </div>
    <button type="button" class="boton-icono" data-accion="ajustes" aria-label="Ajustes y copia de seguridad">${ICONO_AJUSTES}</button>
  </header>

  <section ${ent()}>
    <div class="fila-titulo" style="margin-bottom:10px">
      <h2 class="etiqueta">Diario</h2>
      <span class="num sube" style="font-size:13px">${n === 0 ? "" : n === 1 ? "1 día" : n + " días seguidos"}</span>
    </div>
    <div class="racha" role="img" aria-label="Has escrito ${escritos} de los últimos 14 días">${cuadros}</div>
  </section>

  <section ${ent()}>
    <form class="cabecera" style="gap:10px" data-form="frase">
      <label for="frase" style="font-size:15px;color:var(--texto-2)">¿Qué te llevas de hoy?</label>
      <textarea id="frase" name="frase" class="frase" rows="2" maxlength="280" placeholder="Una línea de lo que has escrito en el cuaderno">${esc(datos.diario[k] || "")}</textarea>
      <button type="submit" class="boton principal" style="align-self:flex-end;height:44px">${datos.diario[k] ? "Actualizar" : "Guardar"}</button>
    </form>
  </section>

  <section class="lista">
    ${recuerdo("Hace una semana", sumarDias(h, -7), "Aquí volverá lo que escribas hoy, dentro de una semana.")}
    ${recuerdo("Hace un mes", haceUnMes, "Y aquí, lo de hace un mes.")}
  </section>

  <button type="button" ${entCls("linea-patrimonio")} data-ir="dinero">
    <span style="font-size:14px">Patrimonio</span>
    <span class="num" style="font-size:15px;color:var(--texto)">${t.total ? fmt(t.total) + " €" : "Añade tus cuentas"}${cs != null && Math.round(cs) !== 0 ? ` <span class="${cs > 0 ? "sube" : "baja"}" style="font-size:13px">${fmtSigno(cs)}</span>` : ""}</span>
  </button>`;
}

function vistaInversiones() {
  const t = totales();
  let coste = 0, valorConCoste = 0, ayer = 0, hoyV = 0;
  for (const p of datos.posiciones) {
    const v = valorPosicion(p);
    if (!v) continue;
    if (p.coste) { coste += p.coste; valorConCoste += v.valor; }
    if (v.q.anterior) { ayer += v.q.anterior * p.participaciones; hoyV += v.valor; }
  }
  const cambioDia = ayer ? hoyV / ayer - 1 : null;
  const ganancia = coste ? valorConCoste - coste : null;

  const filas = datos.posiciones.map((p) => {
    const v = valorPosicion(p);
    const nombre = p.nombre || v?.q?.nombre || "";
    const valor = v ? fmt(v.valor) + " €" : "Sin precio";
    const cambio = v && v.cambioDia != null ? `<span class="num ${v.cambioDia >= 0 ? "sube" : "baja"}" style="font-size:12px">${fmtSigno(v.cambioDia * 100, 1)} %</span>` : `<span style="font-size:12px" class="sub">${fmt(p.participaciones, 2)} part.</span>`;
    return `<button type="button" ${entCls("item")} data-editar-posicion="${p.id}">
      <div class="principal"><span class="num" style="font-size:15px;font-weight:500">${esc(p.ticker.split(".")[0])}</span><span>${esc(nombre)}</span></div>
      <div class="valores"><span class="num" style="font-size:15px">${valor}</span>${cambio}</div>
    </button>`;
  }).join("");

  const act = precios?.actualizado ? new Date(precios.actualizado) : null;

  return `
  <header ${entCls("cabecera")}>
    <h1 class="titulo-seccion">Inversiones</h1>
    <span class="cifra"><span data-cuenta="${Math.round(t.inversiones)}">${fmt(t.inversiones)}</span><small> €</small></span>
    ${cambioDia != null ? `<span class="num" style="font-size:14px"><span class="${cambioDia >= 0 ? "sube" : "baja"}">${fmtSigno(cambioDia * 100, 1)} %</span> <span class="sub" style="font-family:var(--sans)">en el último día</span></span>` : ""}
    ${ganancia != null ? `<span class="num" style="font-size:14px"><span class="${ganancia >= 0 ? "sube" : "baja"}">${fmtSigno(ganancia)} €</span> <span class="sub" style="font-family:var(--sans)">desde que compraste${ganancia != null && datos.posiciones.some((p) => !p.coste) ? " (las que tienen coste)" : ""}</span></span>` : ""}
  </header>

  <section class="lista">
    <h2 class="etiqueta" style="margin-bottom:10px">Tus ETF</h2>
    ${filas || `<p class="vacio-lista">Todavía no has añadido ninguna posición.</p>`}
  </section>

  <button type="button" ${entCls("boton")} data-accion="nueva-posicion">Añadir posición</button>
  <p ${ent()}><span class="sub" style="font-size:12px">${act ? `Precios del ${act.getDate()} de ${MESES[act.getMonth()]}, ${String(act.getHours()).padStart(2, "0")}:${String(act.getMinutes()).padStart(2, "0")}` : "Aún no hay precios descargados"}${t.sinPrecio ? ` · ${t.sinPrecio} sin precio` : ""}</span></p>`;
}

function vistaDinero() {
  const t = totales();
  const disponible = t.bancos + t.efectivo;
  const ordenadas = [...datos.cuentas].sort((a, b) => (a.tipo === "efectivo") - (b.tipo === "efectivo"));
  const viejas = datos.cuentas.filter((c) => diasEntre(desdeClave(c.actualizado), hoy()) >= 7);

  const hace = (c) => {
    const d = diasEntre(desdeClave(c.actualizado), hoy());
    return d === 0 ? "Actualizado hoy" : d === 1 ? "Actualizado ayer" : `Actualizado hace ${d} días`;
  };
  const filas = ordenadas.map((c) => `
    <button type="button" ${entCls("item")} data-editar-cuenta="${c.id}">
      <span aria-hidden="true" class="punto" style="background:${c.tipo === "efectivo" ? "var(--texto-2)" : "var(--acero)"}"></span>
      <div class="principal"><span style="font-size:15px">${esc(c.nombre)}</span><span>${hace(c)}</span></div>
      <span class="num" style="font-size:15px">${fmt(c.saldo)} €</span>
      <span class="boton-icono" aria-hidden="true" style="margin:0 -10px 0 -4px">${ICONO_LAPIZ}</span>
    </button>`).join("");

  // Reparto del patrimonio total: la leyenda va debajo de la barra, nunca encima
  const partes = [
    ["Inversiones", t.inversiones, "var(--acento)"],
    ["Bancos", t.bancos, "var(--acero)"],
    ["Efectivo", t.efectivo, "var(--texto-2)"],
  ].filter((p) => p[1] > 0);
  const barra = partes.map((p, i) => `<div class="barra-llena" style="flex:${p[1]};background:${p[2]};animation-delay:${0.2 + i * 0.1}s"></div>`).join("");
  const leyenda = partes.map((p) => `<div class="item" style="cursor:default"><span class="punto" style="background:${p[2]}"></span><span style="flex:1">${p[0]}</span><span class="num">${fmt(p[1])} €</span></div>`).join("");
  const cs = cambioSemana();

  return `
  <header ${entCls("cabecera")}>
    <h1 class="titulo-seccion">Patrimonio total</h1>
    <span class="cifra"><span data-cuenta="${Math.round(t.total)}">${fmt(t.total)}</span><small> €</small></span>
    ${cs != null ? `<span class="num ${cs >= 0 ? "sube" : "baja"}" style="font-size:14px">${fmtSigno(cs)} € <span class="sub" style="font-family:var(--sans)">en la última semana</span></span>` : `<span class="sub">Disponible sin inversiones: <span class="num">${fmt(disponible)} €</span></span>`}
  </header>

  ${partes.length ? `<section ${ent()}><div class="reparto" aria-hidden="true">${barra}</div><div class="lista" style="margin-top:14px">${leyenda}</div></section>` : ""}

  <section class="lista">
    <h2 class="etiqueta" style="margin-bottom:10px">Cuentas y efectivo</h2>
    ${filas || `<p class="vacio-lista">Añade tus cuentas del banco y el efectivo que tengas.</p>`}
  </section>

  ${viejas.length ? `<div ${entCls("aviso")}>${ICONO_RELOJ}<p>${viejas.length === 1 ? `${esc(viejas[0].nombre)} lleva` : `${viejas.length} cuentas llevan`} una semana o más sin actualizar. Toca la cuenta y escribe el saldo.</p></div>` : ""}

  <button type="button" ${entCls("boton")} data-accion="nueva-cuenta">Añadir cuenta</button>`;
}

function vistaMetas() {
  const h = hoy();
  const finAno = new Date(h.getFullYear(), 11, 31);
  const quedan = diasEntre(h, finAno);
  const cumplidas = datos.metas.filter((m) => m.actual >= m.objetivo).length;

  const filas = datos.metas.map((m) => {
    const p = Math.max(0, Math.min(100, (m.actual / m.objetivo) * 100));
    const det = m.actual >= m.objetivo ? "Hecho" : `${fmtMeta(m.actual)} / ${fmtMeta(m.objetivo)}${m.unidad ? " " + esc(m.unidad) : ""}`;
    return `<button type="button" ${entCls("meta")} data-editar-meta="${m.id}">
      <span class="fila-titulo" style="width:100%"><span style="font-size:15px">${esc(m.nombre)}</span><span class="num sub" style="font-size:13px">${det}</span></span>
      <span class="pista" style="display:block;width:100%"><div class="barra-llena" style="width:${p}%"></div></span>
    </button>`;
  }).join("");

  return `
  <header ${entCls("cabecera")}>
    <h1 class="titulo-seccion">Metas ${h.getFullYear()}</h1>
    <span class="cifra">${cumplidas}<small> de ${datos.metas.length} cumplidas</small></span>
    <span class="sub">${quedan === 0 ? "Hoy es el último día del año" : quedan === 1 ? "Queda 1 día del año" : `Quedan ${quedan} días del año`}</span>
  </header>
  <section style="display:flex;flex-direction:column;gap:22px">
    ${filas || `<p class="vacio-lista">Apunta lo que quieres conseguir este año.</p>`}
  </section>
  <button type="button" ${entCls("boton")} data-accion="nueva-meta">Nueva meta</button>`;
}

/* ============================================================
   NAVEGACIÓN
   ============================================================ */

const VISTAS = { inicio: vistaInicio, inversiones: vistaInversiones, dinero: vistaDinero, metas: vistaMetas };
let actual = "inicio";

function pintar(nombre = actual, animar = true) {
  actual = nombre;
  retraso = 0;
  const v = $("#vista");
  v.innerHTML = VISTAS[nombre]();
  if (animar) {
    v.classList.remove("entra"); void v.offsetWidth; v.classList.add("entra");
    animarCifras(v);
  } else {
    // Repintado tras guardar algo: sin volver a animar la entrada
    v.querySelectorAll(".ent, .barra-llena").forEach((el) => (el.style.animation = "none"));
  }
  document.querySelectorAll(".pestanas button").forEach((b) => {
    if (b.dataset.ir === nombre) b.setAttribute("aria-current", "page"); else b.removeAttribute("aria-current");
  });
}

function ir(nombre) {
  if (nombre === actual) return;
  window.scrollTo({ top: 0 });
  pintar(nombre);
}

/* ============================================================
   HOJA INFERIOR (formularios)
   ============================================================ */

function abrirHoja(html, alEnviar) {
  const hoja = $("#hoja"), fondo = $("#fondo-hoja");
  hoja.innerHTML = `<div class="asa" aria-hidden="true"></div>${html}`;
  hoja.hidden = false; fondo.hidden = false;
  requestAnimationFrame(() => requestAnimationFrame(() => { hoja.classList.add("abierta"); fondo.classList.add("abierta"); }));
  const form = $("form", hoja);
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const ok = alEnviar(new FormData(form), e.submitter?.value);
    if (ok !== false) cerrarHoja();
  });
  $("[data-cerrar]", hoja)?.addEventListener("click", cerrarHoja);
}

function cerrarHoja() {
  const hoja = $("#hoja"), fondo = $("#fondo-hoja");
  hoja.classList.remove("abierta"); fondo.classList.remove("abierta");
  setTimeout(() => { hoja.hidden = true; fondo.hidden = true; hoja.innerHTML = ""; }, 450);
}

const campo = (id, etiqueta, valor = "", extra = "", ayuda = "") =>
  `<div class="campo"><label for="${id}">${etiqueta}</label><input id="${id}" name="${id}" value="${esc(valor)}" ${extra}>${ayuda ? `<span class="ayuda">${ayuda}</span>` : ""}</div>`;
const botones = (existe) => `<div class="botones">${existe ? `<button type="submit" class="boton peligro" value="borrar" formnovalidate>Borrar</button>` : `<button type="button" class="boton" data-cerrar>Cancelar</button>`}<button type="submit" class="boton principal" value="guardar">Guardar</button></div>`;
const numInput = 'inputmode="decimal" autocomplete="off" required';

function hojaPosicion(id) {
  const p = datos.posiciones.find((x) => x.id === id);
  const conocidos = Object.keys(precios?.precios || {});
  abrirHoja(`<form><h2 id="hoja-titulo">${p ? "Editar posición" : "Nueva posición"}</h2>
    ${campo("ticker", "Código (ticker)", p?.ticker || "", 'autocapitalize="characters" autocomplete="off" required list="tickers"', "Ejemplo: VWCE.DE. Si es uno nuevo, hay que añadirlo también a la lista de precios.")}
    <datalist id="tickers">${conocidos.map((t) => `<option value="${t}">`).join("")}</datalist>
    ${campo("participaciones", "Participaciones", p ? String(p.participaciones).replace(".", ",") : "", numInput)}
    ${campo("coste", "Cuánto pusiste en total, en € (opcional)", p?.coste ? String(p.coste).replace(".", ",") : "", 'inputmode="decimal" autocomplete="off"', "Sirve para ver cuánto has ganado o perdido.")}
    ${botones(!!p)}</form>`, (fd, accion) => {
    if (accion === "borrar") { datos.posiciones = datos.posiciones.filter((x) => x.id !== id); }
    else {
      const ticker = fd.get("ticker").trim().toUpperCase();
      const part = leerNumero(fd.get("participaciones"));
      const coste = leerNumero(fd.get("coste"));
      if (!ticker || !(part > 0)) return false;
      const nuevo = { id: p?.id || nuevoId(), ticker, participaciones: part, coste: coste > 0 ? coste : null };
      if (p) Object.assign(p, nuevo); else datos.posiciones.push(nuevo);
    }
    guardar(); apuntarHistorial(); pintar(actual, false);
  });
}

function hojaCuenta(id) {
  const c = datos.cuentas.find((x) => x.id === id);
  abrirHoja(`<form><h2 id="hoja-titulo">${c ? esc(c.nombre) : "Nueva cuenta"}</h2>
    ${c ? "" : campo("nombre", "Nombre", "", 'autocomplete="off" required placeholder="Cuenta principal"')}
    ${c ? "" : `<div class="campo"><label for="tipo">Tipo</label><select id="tipo" name="tipo"><option value="banco">Cuenta de banco</option><option value="efectivo">Efectivo</option></select></div>`}
    ${campo("saldo", "Saldo hoy, en €", c ? String(c.saldo).replace(".", ",") : "", numInput + (c ? " autofocus" : ""))}
    ${botones(!!c)}</form>`, (fd, accion) => {
    if (accion === "borrar") { datos.cuentas = datos.cuentas.filter((x) => x.id !== id); }
    else {
      const saldo = leerNumero(fd.get("saldo"));
      if (isNaN(saldo)) return false;
      if (c) { c.saldo = saldo; c.actualizado = clave(hoy()); }
      else datos.cuentas.push({ id: nuevoId(), nombre: fd.get("nombre").trim(), tipo: fd.get("tipo"), saldo, actualizado: clave(hoy()) });
    }
    guardar(); apuntarHistorial(); pintar(actual, false);
  });
}

function hojaMeta(id) {
  const m = datos.metas.find((x) => x.id === id);
  abrirHoja(`<form><h2 id="hoja-titulo">${m ? "Editar meta" : "Nueva meta"}</h2>
    ${campo("nombre", "Meta", m?.nombre || "", 'autocomplete="off" required placeholder="Leer 20 libros"')}
    ${campo("actual", "Llevas", m ? String(m.actual).replace(".", ",") : "0", numInput)}
    ${campo("objetivo", "Objetivo", m ? String(m.objetivo).replace(".", ",") : "", numInput, "Para una meta de sí o no, pon 1 de objetivo y 1 cuando la cumplas.")}
    ${campo("unidad", "Unidad (opcional)", m?.unidad || "", 'autocomplete="off" placeholder="€, km, libros…"')}
    ${botones(!!m)}</form>`, (fd, accion) => {
    if (accion === "borrar") { datos.metas = datos.metas.filter((x) => x.id !== id); }
    else {
      const actualN = leerNumero(fd.get("actual")), objetivo = leerNumero(fd.get("objetivo"));
      if (!(objetivo > 0) || isNaN(actualN)) return false;
      const nueva = { id: m?.id || nuevoId(), nombre: fd.get("nombre").trim(), actual: actualN, objetivo, unidad: fd.get("unidad").trim() };
      if (m) Object.assign(m, nueva); else datos.metas.push(nueva);
    }
    guardar(); pintar(actual, false);
  });
}

function hojaAjustes() {
  const n = Object.keys(datos.diario).length;
  abrirHoja(`<form><h2 id="hoja-titulo">Copia de seguridad</h2>
    <p class="sub" style="line-height:1.5">Tus datos solo viven en este iPhone. Guarda una copia de vez en cuando en Archivos o iCloud Drive: si borras la app, es lo único que te permite recuperarlos.</p>
    <p class="sub">${n} ${n === 1 ? "día" : "días"} de diario · ${datos.cuentas.length} cuentas · ${datos.posiciones.length} posiciones · ${datos.metas.length} metas</p>
    <button type="submit" class="boton principal" value="exportar">Guardar copia</button>
    <label class="boton" style="display:grid;place-items:center;cursor:pointer">Recuperar una copia<input type="file" accept="application/json,.json" data-importar hidden></label>
    <button type="button" class="boton" data-cerrar>Cerrar</button></form>`, (fd, accion) => {
    if (accion === "exportar") exportar();
  });
  $("[data-importar]").addEventListener("change", importar);
}

async function exportar() {
  const texto = JSON.stringify({ app: "dashboard-personal", version: 1, guardado: new Date().toISOString(), datos }, null, 2);
  const nombre = `dashboard-copia-${clave(hoy())}.json`;
  const archivo = new File([texto], nombre, { type: "application/json" });
  // En el iPhone abre el menú de compartir (Guardar en Archivos, AirDrop…)
  if (navigator.canShare?.({ files: [archivo] })) {
    try { await navigator.share({ files: [archivo] }); return; } catch (e) { if (e.name === "AbortError") return; }
  }
  const a = document.createElement("a");
  a.href = URL.createObjectURL(archivo); a.download = nombre; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

function importar(e) {
  const f = e.target.files[0];
  if (!f) return;
  f.text().then((t) => {
    try {
      const j = JSON.parse(t);
      if (j.app !== "dashboard-personal" || !j.datos) throw new Error("formato");
      if (!confirm("Esto sustituye los datos actuales por los de la copia. ¿Seguir?")) return;
      datos = Object.assign(datosVacios(), j.datos);
      guardar(); cerrarHoja(); pintar("inicio");
    } catch { alert("Ese archivo no parece una copia de esta app."); }
  });
}

/* ============================================================
   EVENTOS
   ============================================================ */

document.addEventListener("click", (e) => {
  const b = e.target.closest("[data-ir],[data-accion],[data-editar-posicion],[data-editar-cuenta],[data-editar-meta]");
  if (!b || b.closest("#hoja")) return;
  if (b.dataset.ir) return ir(b.dataset.ir);
  if (b.dataset.editarPosicion) return hojaPosicion(b.dataset.editarPosicion);
  if (b.dataset.editarCuenta) return hojaCuenta(b.dataset.editarCuenta);
  if (b.dataset.editarMeta) return hojaMeta(b.dataset.editarMeta);
  ({ "nueva-posicion": () => hojaPosicion(), "nueva-cuenta": () => hojaCuenta(), "nueva-meta": () => hojaMeta(), ajustes: hojaAjustes })[b.dataset.accion]?.();
});

$("#fondo-hoja").addEventListener("click", cerrarHoja);

// Guardar la frase del día
document.addEventListener("submit", (e) => {
  if (e.target.dataset.form !== "frase") return;
  e.preventDefault();
  const texto = new FormData(e.target).get("frase").trim();
  const k = clave(hoy());
  if (texto) datos.diario[k] = texto; else delete datos.diario[k];
  guardar();
  document.activeElement?.blur();
  pintar("inicio", false);
});

/* ============================================================
   PRECIOS
   ============================================================ */

async function descargarPrecios() {
  try {
    const r = await fetch("precios.json", { cache: "no-store" });
    if (!r.ok) throw new Error(r.status);
    const j = await r.json();
    if (!precios || j.actualizado !== precios.actualizado) {
      precios = j;
      localStorage.setItem(CLAVE_PRECIOS, JSON.stringify(j));
      apuntarHistorial();
      const escribiendo = document.activeElement && /TEXTAREA|INPUT/.test(document.activeElement.tagName);
      if (!escribiendo) pintar(actual, false);
    }
  } catch { /* sin conexión: se usan los últimos precios guardados */ }
}

/* ---------- Arranque ---------- */
pintar("inicio");
apuntarHistorial();
descargarPrecios();
// Al volver a la app tras un rato, refresca fecha y precios
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible") {
    descargarPrecios();
    // No repinta si estás escribiendo o con una hoja abierta (perderías lo tecleado)
    const escribiendo = document.activeElement && /TEXTAREA|INPUT/.test(document.activeElement.tagName);
    if (!escribiendo && !$("#hoja").classList.contains("abierta")) pintar(actual, false);
  }
});
if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
