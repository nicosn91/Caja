/* DA BOX SIMPLE · conexion.js · envío a la planilla, catálogo y ajustes.
   Regla de oro: una venta sale de la cola SOLO cuando la planilla contesta que la guardó.
   La planilla reconoce cada cosa por su ID: reenviar no duplica. */
"use strict";
const ERR = {
  clave: "🔑 Esta PC no tiene la clave del local. Es la misma de la app de asistencia: cargala en Ajustes.",
  tiempo: "⏳ La planilla tardó en responder. Probá de nuevo.",
  internet: "📡 Esta PC no tiene internet.",
  url: "🔗 Esa dirección no responde. Copiá de nuevo la URL de la implementación (termina en /exec) y revisá que el acceso sea «Cualquier persona».",
};
let claveMal = false, errorEnvio = "", enviando = false;

/* Habla con el mismo Apps Script que la asistencia y el stock: las acciones de la caja empiezan con "caja"; stockMover, stockRecibir y stockAjuste son las de la app de stock. */
async function api(accion, datos = {}, c = cfg, espera = 45000) {      // la clave viaja en el cuerpo, nunca en la dirección
  if (DEMO && c === cfg) return Practica.api(accion, datos);
  const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), espera);
  try {
    const r = await fetch(c.url, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify({ accion: /^stock[A-Z]/.test(accion) ? accion : "caja" + accion[0].toUpperCase() + accion.slice(1), clave: c.clave, ...datos }), signal: ctl.signal });
    let j; try { j = JSON.parse(await r.text()); } catch (e) { throw { tipo: "url" }; }
    if (!j.ok) {
      const m = String(j.error || "error de la planilla");
      if (/no está habilitada/.test(m)) throw { tipo: "clave" };
      if (/^Acción inválida/.test(m)) throw { tipo: "planilla", msg: "falta instalar la caja en Apps Script (archivo Caja.gs)." };
      throw { tipo: "planilla", msg: m };
    }
    return j.data;
  } catch (e) {
    if (e && e.tipo) throw e;
    throw { tipo: e && e.name === "AbortError" ? "tiempo" : navigator.onLine === false ? "internet" : "url" };
  } finally { clearTimeout(t); }
}
const msgError = e => ERR[e.tipo] || e.msg;

function encolar(tipo, id) { if (DEMO) return; cola.push({ tipo, id }); guardar("cola", cola); renderEstado(); enviar(); }
function armarEnvio(o) {
  const en = l => l.find(x => x.id === o.id);
  if (o.tipo === "venta") { const v = en(ventas); return v && { ...v, medio: medioNombre(v.medio), pagos: pagosTxt(v), items: v.items.map(l => ({ cod: l.cod, nombre: l.nombre, cat: l.cat, cant: l.cant, precio: l.precio, sub: subtotal(l) })) }; }
  if (o.tipo === "anulacion") { const v = en(ventas); return v && { id: v.id, quien: v.anuladaPor, motivo: v.anuladaMotivo || "", ts: v.anuladaTs }; }
  if (o.tipo === "gasto") return en(gastos);
  if (o.tipo === "gastoAnulado") { const g = en(gastos); return g && { id: g.id, quien: g.anuladaPor || g.cajero, ts: g.anuladaTs || g.ts }; }
  if (o.tipo === "pedido") { const p = en(pedidos); return p && { ...p, sena: senado(p) }; }
  if (o.tipo === "cierre") return en(cierres);
}
async function enviar() {
  if (DEMO || bloqueada || enviando || !cola.length) return;
  enviando = true;
  while (cola.length) {
    const d = armarEnvio(cola[0]);
    if (d) {
      try { await api(cola[0].tipo, { datos: d }); claveMal = false; errorEnvio = ""; }
      catch (e) { claveMal = e.tipo === "clave"; errorEnvio = e.msg || { tiempo: "la planilla no contesta", internet: "sin internet", url: "la planilla no contesta" }[e.tipo] || ""; break; }
    }
    cola.shift(); guardar("cola", cola); renderEstado();
  }
  enviando = false; renderEstado();
}

/* ---------- Catálogo ---------- */
let pool = [];
function indexar() {
  pool = (DEMO ? Practica.items() : (cat && cat.items) || []).map(p => ({ ...p, combo: leerCombo(p.combo), comboTxt: p.combo, _cod: norm(p.cod), _k: norm(p.nombre + " " + p.cat + " " + p.cod) }));
}
async function cargarCatalogo(avisar) {
  if (DEMO) return;
  try { const r = await api("catalogo"); cat = { items: r.items, fecha: Date.now() }; claveMal = false; guardar("cat", cat); indexar(); if (r.aviso) toast(r.aviso, 8000); traerPedidos(r.pedidos || []); if (avisar) toast(`✓ ${r.items.length} productos`); }
  catch (e) { claveMal = e.tipo === "clave"; if (avisar) toast(msgError(e), 6000); }
  renderEstado();
}

/* ---------- Ajustes ---------- */
function renderAjustes() {
  const de = k => { try { return localStorage.getItem(k) || ""; } catch (e) { return ""; } };      // si la PC ya usa la asistencia o el stock, propone esa conexión
  $("#sUrl").value = cfg.url || de("stockUrl") || de("asistenciaUrl"); $("#sClave").value = cfg.clave || (de("stockUrl") ? de("stockClave") : de("asistenciaClave")); $("#sMsg").textContent = "";
  $("#sInfo").textContent = `Versión ${VERSION} · ${DEMO ? "modo práctica" : pool.length + " productos · " + cola.length + " sin enviar"}`;
}
$("#sForm").addEventListener("submit", async e => {
  e.preventDefault();
  const c = { url: $("#sUrl").value.trim(), clave: $("#sClave").value.trim() };
  if (!/^https:\/\/script\.google\.com\/(a\/macros\/[\w.-]+|macros)\/s\/[\w-]+\/exec$/.test(c.url)) { $("#sMsg").textContent = "Esa dirección no es de Apps Script: tiene que empezar con https://script.google.com y terminar en /exec."; return; }
  $("#sMsg").textContent = "Probando… puede tardar hasta un minuto.";
  try {
    const r = await api("catalogo", {}, c); cfg = c; guardarCfg();
    localStorage.setItem(PFX + "cat", JSON.stringify({ items: r.items, fecha: Date.now() }));
    $("#sMsg").textContent = `✓ Conectado: ${r.items.length} productos.`;
    setTimeout(() => location.href = location.pathname, 1200);          // recarga para salir del modo práctica
  } catch (x) { $("#sMsg").textContent = msgError(x); }
});
$("#sCat").onclick = () => DEMO ? toast("En modo práctica no hay planilla") : cargarCatalogo(true);
$("#sReenviar").onclick = e => { if (DEMO) return toast("En modo práctica no se envía nada");
  dobleToque(e.currentTarget, "Tocá de nuevo para reenviar", () => {
    cola = []; ventas.forEach(v => { cola.push({ tipo: "venta", id: v.id }); if (v.anulada) cola.push({ tipo: "anulacion", id: v.id }); });
    gastos.forEach(g => { cola.push({ tipo: "gasto", id: g.id }); if (g.anulada) cola.push({ tipo: "gastoAnulado", id: g.id }); });
    cierres.forEach(c => cola.push({ tipo: "cierre", id: c.id })); pedidos.forEach(p => cola.push({ tipo: "pedido", id: p.id }));
    guardar("cola", cola); toast(`🔁 ${cola.length} envíos en camino. Dejá la caja abierta unos minutos.`, 5000); enviar(); }); };
$("#sCero").onclick = e => {
  if (cola.length) return toast("Hay cosas sin enviar: esperá a que diga «Planilla al día»");
  if (turno && delTurno(ventas).length) return toast("Primero hacé el cierre de caja");
  dobleToque(e.currentTarget, "Tocá de nuevo para borrar", () => { ["ventas", "gastos", "cierres", "pedidos", "cola", "turno"].forEach(k => S.removeItem(PFX + k)); location.reload(); }); };
