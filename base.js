/* DA BOX SIMPLE · base.js · utilidades, guardado en la PC, estado y pestañas.
   Orden de carga: negocio → base → practica → conexion → venta → pedidos → cierre → stock → arranque. Todos comparten las mismas variables. */
"use strict";
const VERSION = "1.2";
const DIAS_GUARDADO = 40;          // lo ya enviado y más viejo que esto se borra de la PC (en la planilla queda siempre)

/* ---------- 1. Utilidades ---------- */
const $ = s => document.querySelector(s);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));   // todo texto que va a la pantalla pasa por acá
const norm = s => String(s ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const money = n => (n < 0 ? "-$ " : "$ ") + Math.abs(Math.round(n)).toLocaleString("es-AR");
const pad = n => String(n).padStart(2, "0");
const ymd = t => { const d = new Date(t); return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); };
const hm = t => { const d = new Date(t); return pad(d.getHours()) + ":" + pad(d.getMinutes()); };
const fechaAR = t => ymd(t).split("-").reverse().join("/");
const nuevoId = p => p + "-" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const medioNombre = k => k === "mixto" ? "Dos medios" : (MEDIOS.find(m => m.k === k) || { nombre: k }).nombre;
const pagosTxt = v => v.pagos.map(p => medioNombre(p.m) + " " + p.monto).join(" + ");            // así viaja a la planilla
const pagosLindo = v => v.pagos.map(p => esc(medioNombre(p.m)) + (v.pagos.length > 1 ? " " + money(p.monto) : "")).join(" + ");
function toNum(s) {                // entiende 1500 · 1.500 · 1.500,50 · $ 1500
  s = String(s ?? "").replace(/[$\s]/g, ""); if (!s) return 0;
  if (s.includes(",")) s = s.replace(/\./g, "").replace(",", ".");
  else if (/^-?\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, "");
  const n = Number(s); return isFinite(n) ? n : 0;
}
/* Combo "3x12000" o "3x12000/10x35000": la caja arma siempre la combinación más barata */
function leerCombo(t) {
  return String(t || "").split(/[\/;|]+/).map(x => x.match(/^\s*(\d+)\s*[xX]\s*\$?\s*([\d.]+)\s*$/)).filter(Boolean)
    .map(m => ({ q: +m[1], p: toNum(m[2]) })).filter(c => c.q >= 2 && c.p > 0);
}
function subtotal(l) {
  const T = l.combo || [], n = l.cant;
  if (!T.length || n > 5000) return Math.round(n * l.precio);
  const c = [0];
  for (let k = 1; k <= n; k++) { c[k] = c[k - 1] + l.precio; T.forEach(t => { if (t.q <= k) c[k] = Math.min(c[k], c[k - t.q] + t.p); }); }
  return Math.round(c[n]);
}
let toastT;
function toast(m, ms = 3000) { const t = $("#toast"); t.textContent = m; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => t.hidden = true, ms); }
function dobleToque(b, texto, accion) {   // lo delicado se confirma con un segundo toque
  if (!b.dataset.ok) { const orig = b.textContent; b.dataset.ok = 1; b.textContent = texto;
    setTimeout(() => { if (b.isConnected && b.dataset.ok) { delete b.dataset.ok; b.textContent = orig; } }, 3000); return; }
  delete b.dataset.ok; accion();
}
/* Campos de plata: si entran 8 cifras o más es un código escaneado por error, no un monto.
   Se borra y se ignora el resto del escaneo (también su Enter: si no, podría confirmar un cobro). */
let escaneoHasta = 0;
document.addEventListener("input", e => {
  if (e.target.matches && e.target.matches(".plata") && e.target.value.replace(/\D/g, "").length >= 8) { e.target.value = ""; escaneoHasta = Date.now() + 300; toast("Eso parece un código de barras, no un monto. Escribilo de nuevo.", 5000); }
}, true);
document.addEventListener("keydown", e => { if (Date.now() < escaneoHasta) { escaneoHasta = Date.now() + 300; e.preventDefault(); e.stopImmediatePropagation(); } }, true);

/* ---------- 2. Guardado en la PC ----------
   Sin planilla conectada (o con ?demo) la caja está en MODO PRÁCTICA: guarda solo en esta pestaña y no envía nada. */
const PFX = "dabox.";
function leerDe(S, k, d) { try { const v = S.getItem(PFX + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } }
let cfg = Object.assign({ url: "", clave: "" }, leerDe(localStorage, "cfg", {}));
const DEMO = !cfg.url || new URLSearchParams(location.search).has("demo");
const S = DEMO ? sessionStorage : localStorage;
let bloqueada = false, pcLlena = false;
const leer = (k, d) => leerDe(S, k, d);
function guardar(k, v) {
  if (bloqueada) return false;
  try { S.setItem(PFX + k, JSON.stringify(v)); pcLlena = false; return true; }
  catch (e) { pcLlena = true; renderEstado(); return false; }
}
function guardarCfg() { localStorage.setItem(PFX + "cfg", JSON.stringify(cfg)); }

/* ---------- 3. Estado ---------- */
let cat = leer("cat", null);              // {items, fecha}: lo último que mandó la planilla
let turno = leer("turno", null);          // {id, desde, cajero, fondo} o null si la caja está cerrada
let ventas = leer("ventas", []), gastos = leer("gastos", []), cierres = leer("cierres", []);
let pedidos = leer("pedidos", []);        // presupuestos y encargos; los abiertos no se borran nunca de la PC
let cola = leer("cola", []);              // lo que falta enviar: [{tipo, id}]
function podar() {
  const lim = Date.now() - DIAS_GUARDADO * 864e5, pend = new Set(cola.map(o => o.id));
  const sirve = x => x.ts >= lim || pend.has(x.id) || (turno && x.turno === turno.id);
  ventas = ventas.filter(sirve); gastos = gastos.filter(sirve); cierres = cierres.filter(sirve);
  pedidos = pedidos.filter(p => abiertoP(p) || sirve(p)); guardar("pedidos", pedidos);
  guardar("ventas", ventas); guardar("gastos", gastos); guardar("cierres", cierres);
}
const abiertoP = p => p.estado !== "Entregado" && p.estado !== "Cancelado";
const delTurno = l => turno ? l.filter(x => x.turno === turno.id && !x.anulada) : [];

/* ---------- 4. Una sola pestaña: con dos abiertas se pisarían las ventas ---------- */
if (!DEMO && "BroadcastChannel" in window) {
  const canal = new BroadcastChannel("dabox-simple"); let nueva = true;
  setTimeout(() => nueva = false, 800);
  canal.onmessage = e => {
    if (e.data === "hola" && !bloqueada && !nueva) canal.postMessage("ya-hay");
    if (e.data === "ya-hay" && nueva) { bloqueada = true; $("#bloqueo").hidden = false; $("#app").inert = true; }
  };
  canal.postMessage("hola");
}

/* ---------- 5. Pestañas y ventanas ---------- */
function verTab(t) {
  document.querySelectorAll("nav button").forEach(b => b.setAttribute("aria-current", b.dataset.t === t));
  document.querySelectorAll("main > section").forEach(s => s.hidden = s.id !== "tab-" + t);
  if (t === "venta") $("#q").focus();
  if (t === "ventas") renderVentas();
  if (t === "pedidos") renderPedidos();
  if (t === "cierre") renderCierre();
  if (t === "stock") renderStock(); else if (stPin) stSalir();
  if (t === "ajustes") renderAjustes();
}
const hayVentana = () => [...document.querySelectorAll(".ov")].some(o => !o.hidden);
function abrir(id) { $(id).hidden = false; const f = $(id).querySelector("[data-foco]"); if (f) setTimeout(() => f.focus(), 0); }
function cerrar(id) { $(id).hidden = true; if (!$("#tab-venta").hidden) $("#q").focus(); }

/* ---------- 6. PIN: el mismo de la asistencia ----------
   El PIN lo valida la planilla. La PC guarda solo una huella (hash con sal) de los PIN que ya entraron bien,
   para poder abrir la caja si no hay internet. En modo práctica valen los de PIN_PRACTICA. */
const PIN_PRACTICA = { 1111: "Ana", 2222: "Bruno", 9999: "Nicolás" };
let fallosLocal = 0, esperaLocal = 0;
async function huella(pin, sal) {
  const k = await crypto.subtle.importKey("raw", new TextEncoder().encode(pin), "PBKDF2", false, ["deriveBits"]);
  const b = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: new TextEncoder().encode(sal), iterations: 200000 }, k, 256);
  return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, "0")).join("");
}
async function verificarPin(pin) {          // devuelve el nombre, o tira un Error con el mensaje para mostrar
  pin = String(pin).trim(); if (!pin) throw new Error("Escribí tu PIN.");
  if (DEMO) { if (PIN_PRACTICA[pin]) return PIN_PRACTICA[pin]; throw new Error("PIN incorrecto. En práctica: 1111 (Ana) o 2222 (Bruno)."); }
  const g = leer("pines", null) || { sal: nuevoId("S"), l: {} };
  try {
    const { nombre } = await api("pin", { pin }, cfg, 15000);
    g.l[nombre] = await huella(pin, g.sal); guardar("pines", g); return nombre;
  } catch (e) {
    if (!["tiempo", "internet", "url"].includes(e.tipo)) throw new Error(e.tipo ? msgError(e) : "No se pudo revisar el PIN.");
    if (Date.now() < esperaLocal) throw new Error("Muchos PIN incorrectos. Esperá un minuto.");
    const h = await huella(pin, g.sal), n = Object.keys(g.l).find(x => g.l[x] === h);
    if (n) { fallosLocal = 0; return n; }
    if (++fallosLocal >= 5) { fallosLocal = 0; esperaLocal = Date.now() + 60000; }
    throw new Error("No hay conexión para revisar el PIN. Sin internet solo entran los que ya usaron esta caja.");
  }
}

/* ---------- 7. Apertura y cambio de cajero ---------- */
let apOcupado = false;
function abrirApertura() {
  $("#apErr").textContent = ""; $("#apPin").value = "";
  $("#apTit").textContent = turno ? "¿Quién sigue atendiendo?" : "Abrir la caja";
  $("#apNota").textContent = DEMO ? "Práctica: PIN 1111 (Ana) o 2222 (Bruno)." : "El mismo PIN de la asistencia.";
  $("#apFondoBox").hidden = !!turno; $("#apCerrar").hidden = !turno; $("#apOk").textContent = turno ? "Cambiar" : "Abrir la caja";
  const u = cierres[cierres.length - 1]; $("#apFondo").value = u ? money(u.queda) : "";
  $("#apertura").hidden = false; setTimeout(() => $("#apPin").focus(), 0);
}
$("#apPin").addEventListener("keydown", e => { if (e.key === "Enter" && !turno && !$("#apFondo").value.trim()) { e.preventDefault(); $("#apFondo").focus(); } });
$("#apForm").addEventListener("submit", async e => {
  e.preventDefault(); if (apOcupado) return;
  if (!$("#apPin").value.trim()) { $("#apErr").textContent = "Escribí tu PIN."; return $("#apPin").focus(); }
  if (!turno && $("#apFondo").value.trim() === "") { $("#apErr").textContent = "Escribí con cuánta plata arranca la caja (puede ser 0)."; return $("#apFondo").focus(); }
  apOcupado = true; $("#apOk").disabled = true; $("#apErr").textContent = "Revisando…";
  try {
    const nombre = await verificarPin($("#apPin").value);
    if ($("#apertura").hidden) return;                                   // la cerraron mientras se revisaba
    if (turno) { turno.cajero = nombre; guardar("turno", turno); }
    else {
      const t = { id: nuevoId("T"), desde: Date.now(), cajero: nombre, fondo: Math.round(toNum($("#apFondo").value)), veces: 0, primeraDif: null };
      if (!guardar("turno", t)) throw new Error("Esta PC no puede guardar. Avisá antes de vender.");
      turno = t; $("#ultima").hidden = true;
    }
    $("#apErr").textContent = ""; renderEstado(); verTab("venta"); cerrar("#apertura");
  } catch (x) { $("#apErr").textContent = x.message; $("#apPin").value = ""; $("#apPin").focus(); }
  finally { apOcupado = false; $("#apOk").disabled = false; }
});
$("#apCerrar").onclick = () => cerrar("#apertura");

/* ---------- 8. Encabezado ---------- */
function renderEstado() {
  $("#negocio").textContent = NEGOCIO.nombre; document.title = NEGOCIO.nombre + " · Caja";
  $("#cajero").textContent = turno ? "👤 " + turno.cajero : "Caja cerrada";
  $("#barraDemo").hidden = !DEMO;
  const p = $("#sync"), av = [];
  if (DEMO) { p.className = "pill warn"; p.textContent = "Práctica"; }
  else if (claveMal) { p.className = "pill bad"; p.textContent = "Clave incorrecta"; av.push("🔑 La clave no coincide con la de la planilla. Las ventas quedan guardadas en esta PC, pero no se envían: corregila en Ajustes."); }
  else if (cola.length) { p.className = "pill warn"; p.textContent = cola.length + " sin enviar"; if (cola.length >= 5) av.push(`⚠️ Hay ${cola.length} cosas sin enviar${errorEnvio ? " (" + errorEnvio + ")" : ""}. Están guardadas en esta PC: se reintenta cada minuto.`); }
  else { p.className = "pill ok"; p.textContent = "Planilla al día"; }
  if (pcLlena) av.push("🛑 El navegador no puede guardar más: anotá las ventas en papel y avisá.");
  if (!DEMO && !cat) av.push("Todavía no llegó el catálogo: revisá internet o la conexión en Ajustes.");
  else if (!DEMO && Date.now() - cat.fecha > 864e5) av.push("Los precios son del " + fechaAR(cat.fecha) + ": hace más de un día que no se conecta.");
  if (turno && ymd(turno.desde) !== ymd(Date.now())) av.push("🌙 La caja quedó abierta desde el " + fechaAR(turno.desde) + ". Conviene hacer el cierre antes de seguir.");
  $("#aviso").hidden = !av.length; $("#aviso").textContent = av.join(" ");
}
