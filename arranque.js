/* DA BOX SIMPLE · arranque.js · teclado general y arranque (siempre se carga ÚLTIMO) */
"use strict";
document.querySelector("nav").addEventListener("click", e => { const b = e.target.closest("[data-t]"); if (b) verTab(b.dataset.t); });
$("#cajero").onclick = abrirApertura;
document.querySelectorAll("[data-cerrar]").forEach(b => b.onclick = () => cerrar(b.dataset.cerrar));
document.addEventListener("keydown", e => {
  if (bloqueada) return;
  if (e.key === "Escape") { const o = ["#cobro", "#precio", "#gasto", "#pedido", "#anular", "#stEdit", "#stProd"].find(x => !$(x).hidden); if (o) return cerrar(o); if (turno && !$("#apertura").hidden) return cerrar("#apertura"); if (!$("#tab-venta").hidden) { $("#q").value = ""; buscar(); $("#q").focus(); } return; }
  if (hayVentana()) return;
  if (e.altKey && /^Digit[1-9]$/.test(e.code) && BOTONES[e.code.slice(5) - 1]) { e.preventDefault(); verTab("venta"); return abrirPrecio(BOTONES[e.code.slice(5) - 1]); }
  if (e.key === "F9") { e.preventDefault(); return abrirGasto(); }
  if (e.key === "F4") { e.preventDefault(); if (ultimaId) imprimirTicket(ultimaId); return; }
  if (!$("#tab-venta").hidden && e.key.length === 1 && !e.ctrlKey && !e.altKey && !e.metaKey && !e.target.matches("input, textarea")) $("#q").focus();   // el escáner escribe siempre en la búsqueda
});
window.addEventListener("beforeunload", e => { if (carro.length) e.preventDefault(); });      // avisa si hay una venta a medio cargar
window.addEventListener("online", enviar);
indexar(); podar(); renderCarro(); renderEstado(); verTab("venta");
if (!turno) abrirApertura();
cargarCatalogo(); enviar();
if ("serviceWorker" in navigator && location.protocol === "https:") navigator.serviceWorker.register("sw.js").catch(() => {});      // para poder abrir la caja sin internet
setInterval(() => { enviar(); renderEstado(); }, 60000);
setInterval(() => cargarCatalogo(), 5 * 60000);                                              // precios nuevos: tardan hasta 5 minutos
$("#apAjustes").onclick = () => { $("#apertura").hidden = true; verTab("ajustes"); };
