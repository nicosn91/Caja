/* DA BOX SIMPLE · panel.js · panel de los dueños. SOLO LECTURA: pide datos a la planilla y los muestra.
   Entra con el PIN de dueño, que no se guarda: se pide cada vez que se abre. Muestra costos y márgenes: no abrirlo en la PC de la caja. */
"use strict";
const $ = s => document.querySelector(s);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const money = n => (n < 0 ? "-$ " : "$ ") + Math.abs(Math.round(n)).toLocaleString("es-AR");
const pad = n => String(n).padStart(2, "0"), dia = t => { const d = new Date(t); return pad(d.getDate()) + "/" + pad(d.getMonth() + 1); }, hm = t => { const d = new Date(t); return pad(d.getHours()) + ":" + pad(d.getMinutes()); };
const pct = n => Math.round(n * 100) + " %", suma = (l, f) => l.reduce((a, x) => a + f(x), 0);
const K = "daboxpanel.cfg", TABS = [["resumen", "Resumen"], ["ventas", "Ventas"], ["cierres", "Cierres y gastos"], ["pedidos", "Pedidos"], ["productos", "Productos"], ["margenes", "Precios y márgenes"]];
const PERIODOS = [["hoy", "Hoy"], ["7", "7 días"], ["30", "30 días"], ["mes", "Este mes"], ["ant", "Mes pasado"]];
let pin = "", cfg = null, datos = null, tab = "resumen", per = "hoy", pedidoN = 0;
try { const de = k => localStorage.getItem(k) || ""; cfg = JSON.parse(de(K) || "null") || { url: de("stockUrl") || de("asistenciaUrl"), clave: de("stockUrl") ? de("stockClave") : de("asistenciaClave") }; } catch (e) { cfg = { url: "", clave: "" }; }

function rango() {
  const h = new Date(), i = new Date(h.getFullYear(), h.getMonth(), h.getDate());
  if (per === "7" || per === "30") i.setDate(i.getDate() - per + 1);
  if (per === "mes") i.setDate(1);
  if (per === "ant") return { desde: new Date(h.getFullYear(), h.getMonth() - 1, 1).getTime(), hasta: new Date(h.getFullYear(), h.getMonth(), 1).getTime() - 1 };
  return { desde: i.getTime(), hasta: Date.now() + 6e5 };
}
async function pedir(c) {
  const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 60000); let j;
  try { const r = await fetch(c.url, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify({ accion: "cajaPanel", clave: c.clave, pin, ...rango() }), signal: ctl.signal }); j = JSON.parse(await r.text()); }
  catch (e) { throw new Error("La planilla no responde. Revisá internet y la dirección."); } finally { clearTimeout(t); }
  if (!j.ok) throw new Error(/no está habilitada/.test(j.error) ? "La clave del local no es correcta." : j.error); return j.data;
}
async function cargar() {
  const n = ++pedidoN; $("#info").textContent = "Cargando…";
  try { const d = await pedir(cfg); if (n !== pedidoN) return; datos = d; render(); $("#info").textContent = `Actualizado ${hm(Date.now())}${datos.ventas.length ? " · última venta " + dia(datos.ventas[datos.ventas.length - 1].ts) + " " + hm(datos.ventas[datos.ventas.length - 1].ts) : ""}`; }
  catch (e) { if (n === pedidoN) $("#info").textContent = "⚠️ " + e.message + (datos ? " Lo que se ve puede ser de otro período." : ""); }
}
$("#loForm").addEventListener("submit", async e => {
  e.preventDefault(); const c = { url: $("#loUrl").value.trim(), clave: $("#loClave").value.trim() }; pin = $("#loPin").value.trim();
  if (!pin) { $("#loMsg").textContent = "Escribí el PIN de dueño."; return; }
  if (!/^https:\/\/script\.google\.com\/.+\/exec$/.test(c.url)) { $("#loMsg").textContent = "La dirección tiene que empezar con https://script.google.com y terminar en /exec."; return; }
  $("#loMsg").textContent = "Entrando… puede tardar un poco.";
  try { datos = await pedir(c); cfg = c; localStorage.setItem(K, JSON.stringify(c)); entrar(); render(); $("#info").textContent = "Actualizado " + hm(Date.now()); } catch (x) { $("#loMsg").textContent = x.message; }
});
$("#bSalir").onclick = () => { location.reload(); };
$("#bAct").onclick = cargar;
$("#tabs").onclick = e => { const b = e.target.closest("[data-t]"); if (b) { tab = b.dataset.t; render(); } };
$("#per").onclick = e => { const b = e.target.closest("[data-p]"); if (b) { per = b.dataset.p; botones(); cargar(); } };
function botones() {
  $("#tabs").innerHTML = TABS.map(([k, n]) => `<button type="button" data-t="${k}" aria-current="${k === tab}">${n}</button>`).join("");
  $("#per").innerHTML = PERIODOS.map(([k, n]) => `<button type="button" class="btn sm" data-p="${k}" aria-pressed="${k === per}">${n}</button>`).join("");
}
function entrar() { $("#login").hidden = true; $("#app").hidden = false; $("#negocio").textContent = NEGOCIO.nombre; document.title = NEGOCIO.nombre + " · Panel"; botones(); }

/* ---------- Piezas ---------- */
const tabla = (cab, filas, nada = "Sin datos en este período") => `<div class="tw"><table><thead><tr>${cab.map(c => `<th class="${c[0] === ">" ? "r" : ""}">${c.replace(">", "")}</th>`).join("")}</tr></thead><tbody>${filas.map(f => `<tr class="${f.clase || ""}">${f.map((x, i) => `<td class="${cab[i][0] === ">" ? "r" : ""}">${x}</td>`).join("")}</tr>`).join("") || `<tr><td class="vacio" colspan="${cab.length}">${nada}</td></tr>`}</tbody></table></div>`;
const barras = l => { const m = Math.max(1, ...l.map(x => x[1])); return `<table class="barras"><tbody>${l.map(([n, v]) => `<tr><td>${esc(n)}</td><td class="b"><i style="width:${Math.max(0, v / m * 100).toFixed(1)}%"></i></td><td class="r">${money(v)}</td></tr>`).join("")}</tbody></table>`; };
const agrupar = (l, k, v) => { const o = new Map(); l.forEach(x => { const c = k(x); o.set(c, (o.get(c) || 0) + v(x)); }); return [...o]; };
const card = (t, h) => `<section class="card"><h3>${t}</h3>${h}</section>`;
const validas = () => datos.ventas.filter(v => !v.anulada);
const lineas = () => validas().flatMap(v => v.items).filter(i => i[1] !== "SEÑA");       // i = [producto, categoría, cantidad, subtotal, costo unitario]

const VISTAS = {
  resumen() {
    const V = validas(), t = suma(V, v => v.total), L = lineas(), con = L.filter(i => i[4] > 0), vc = suma(con, i => i[3]), gan = vc - suma(con, i => i[4] * i[2]), tot = suma(L, i => i[3]), G = datos.gastos.filter(g => !g.anulado);
    const T = (n, v, s = "") => `<div class="card"><span class="nota">${n}</span><div class="dato">${v}</div><span class="nota">${s}</span></div>`;
    const ab = datos.pedidos.filter(p => p.estado === "Señado" || p.estado === "Listo");
    return `<div class="tiles">${T("Entró por ventas y señas", money(t), V.length + " cobros")}${T("Promedio por cobro", V.length ? money(t / V.length) : "—")}${T("Margen de lo vendido", vc ? money(gan) + " · " + pct(gan / vc) : "—", tot ? "Con costo cargado: " + pct(vc / tot) + " de lo vendido" : "Falta cargar costos")}${T("Gastos de caja", money(suma(G, g => g.monto)))}${T("Falta cobrar de pedidos", money(suma(ab, p => p.total - suma(p.senas, s => s.monto))), ab.length + " señados o listos")}</div>
      <div class="dos">${card("Por medio de cobro", barras(agrupar(V.flatMap(v => v.pagos), p => p[0], p => p[1]).sort((a, b) => b[1] - a[1])))}${card("Por categoría", barras(agrupar(L, i => i[1], i => i[3]).sort((a, b) => b[1] - a[1])))}${per === "hoy" ? "" : card("Por día", barras(agrupar(V, v => dia(v.ts), v => v.total)))}${card("Por hora", barras(agrupar(V, v => new Date(v.ts).getHours(), v => v.total).sort((a, b) => a[0] - b[0]).map(([h, m]) => [h + " h", m])))}</div>`;
  },
  ventas() { return tabla(["Fecha", "N°", "Productos", "Pago", "Cajero", ">Total", "Factura"], datos.ventas.slice().reverse().map(v => { const f = [dia(v.ts) + " " + hm(v.ts), esc(v.n), v.items.map(i => i[2] + " x " + esc(i[0])).join("<br>"), v.pagos.map(p => esc(p[0]) + (v.pagos.length > 1 ? " " + money(p[1]) : "")).join("<br>"), esc(v.cajero) + (v.anulada ? "<br>Anulada: " + esc(v.anulada.replace(/^SI · /, "")) : ""), "<b>" + money(v.total) + "</b>", esc(v.factura)]; if (v.anulada) f.clase = "anulada"; return f; })); },
  cierres() {
    return card("Cierres", tabla(["Fecha", "Cajero", ">Vendido", ">Debía haber", ">Contó", ">Diferencia", ">Retiro", ">Quedó", "Observaciones"], datos.cierres.slice().reverse().map(c => [dia(c.ts) + " " + hm(c.ts), esc(c.cajero), money(c.total) + `<br><small>${esc(c.detalle)}</small>`, money(c.esperado), money(c.contado), `<b class="${c.dif ? "malo" : "bueno"}">${money(c.dif)}</b>` + (c.primera !== c.dif ? `<br><small>1.º conteo: ${money(c.primera)}</small>` : ""), money(c.retiro), money(c.queda), esc(c.obs)])))
      + card("Gastos de caja", tabla(["Fecha", "Concepto", "Cajero", ">Monto"], datos.gastos.slice().reverse().map(g => { const f = [dia(g.ts) + " " + hm(g.ts), esc(g.concepto), esc(g.cajero), money(g.monto)]; if (g.anulado) f.clase = "anulada"; return f; })));
  },
  pedidos() { return `<p class="nota">Los abiertos se ven siempre, sin importar el período.</p>` + tabla(["Entrega", "Cliente", "Pedido", "Estado", ">Total", ">Seña", ">Falta"], datos.pedidos.slice().sort((a, b) => (a.entrega || "9999").localeCompare(b.entrega || "9999")).map(p => { const s = suma(p.senas, x => x.monto), fin = p.estado === "Entregado" || p.estado === "Cancelado"; return [p.entrega ? esc(p.entrega.split("-").reverse().join("/")) : "—", esc(p.cliente) + `<br><small>${esc(p.tel)}</small>`, p.items.map(i => esc(i.cant) + " x " + esc(i.nombre)).join("<br>") + (p.nota ? `<br><small>${esc(p.nota)}</small>` : ""), esc(p.estado), money(p.total), money(s), fin ? "—" : money(p.total - s)]; }), "No hay pedidos"); },
  productos() {
    const o = new Map(); lineas().forEach(i => { const x = o.get(i[0]) || { c: 0, v: 0, k: 0, vc: 0 }; x.c += i[2]; x.v += i[3]; if (i[4] > 0) { x.k += i[4] * i[2]; x.vc += i[3]; } o.set(i[0], x); });
    return tabla(["Producto", ">Cantidad", ">Vendido", ">Margen"], [...o].sort((a, b) => b[1].v - a[1].v).map(([n, x]) => [esc(n), x.c, money(x.v), x.vc ? money(x.vc - x.k) + " · " + pct((x.vc - x.k) / x.vc) : "sin costo"]));
  },
  margenes() {
    const C = datos.catalogo.filter(c => c.activo), m = c => c.costo > 0 && c.precio > 0 ? (c.precio - c.costo) / c.precio : null, sin = C.filter(c => !(c.costo > 0)).length;
    return `<p class="nota">Margen = parte del precio que queda después de pagar el producto. Primero los más bajos. ${sin ? "<b>Sin costo cargado: " + sin + " de " + C.length + ".</b>" : ""} Para cambiar algo: hoja Catálogo de la planilla «Caja – Lita Pack & 3D».</p>` + (datos.avisos.length ? card("Para corregir en el Catálogo", `<ul>${datos.avisos.slice(0, 40).map(a => `<li>${esc(a)}</li>`).join("")}</ul>${datos.avisos.length > 40 ? `<p class="nota">Y ${datos.avisos.length - 40} más.</p>` : ""}`) : "") + tabla(["Producto", "Proveedor", ">Costo", ">Precio", "Combo", ">Margen"], C.sort((a, b) => (m(a) ?? 9) - (m(b) ?? 9)).map(c => [esc(c.nombre) + ` <small>${esc(c.cod)}</small>`, esc(c.prov), c.costo > 0 ? money(c.costo) : "—", c.precio > 0 ? money(c.precio) : "abierto", esc(c.combo), m(c) === null ? "—" : `<b class="${m(c) <= 0 ? "malo" : ""}">${pct(m(c))}</b>`]), "El catálogo está vacío");
  },
};
function render() { botones(); if (datos) $("#cuerpo").innerHTML = VISTAS[tab](); }
$("#loUrl").value = cfg.url; $("#loClave").value = cfg.clave; $("#loPin").focus();
setInterval(() => { if (datos && !document.hidden && per === "hoy") cargar(); }, 5 * 60000);
