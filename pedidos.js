/* DA BOX SIMPLE · pedidos.js · presupuestos y encargos (impresión 3D o descartables).
   Recorrido: Presupuesto → Señado → Listo → Entregado (o Cancelado).
   La plata: la seña se cobra como una venta (categoría SEÑA). Al entregar se cobran los productos MENOS la seña:
   así cada peso entra una sola vez en la caja. Los precios quedan congelados al crear el pedido. */
"use strict";
const senado = p => p.senas.reduce((a, s) => a + s.monto, 0);
const estadoPago = p => p.listo ? "Listo" : senado(p) ? "Señado" : "Presupuesto";
function guardarPedido(p) { p.ts = Date.now(); const i = pedidos.findIndex(x => x.id === p.id); if (i < 0) pedidos.push(p); else pedidos[i] = p;
  const ok = guardar("pedidos", pedidos); encolar("pedido", p.id); contarPedidos(); return ok; }
function contarPedidos() { const n = pedidos.filter(p => abiertoP(p) && p.estado !== "Presupuesto").length; $("#pedN").textContent = n || ""; $("#pedN").className = n ? "pill" : ""; }
function traerPedidos(l) {         // PC nueva: recupera de la planilla los abiertos que acá no están
  const ya = new Set(pedidos.map(p => p.id)), nuevos = l.filter(p => p && !ya.has(p.id) && Array.isArray(p.items) && Array.isArray(p.senas));
  if (nuevos.length) { pedidos.push(...nuevos); guardar("pedidos", pedidos); } contarPedidos();
}

/* ---------- 1. Crear o editar ---------- */
$("#bPedido").onclick = abrirPedido;
function abrirPedido() {
  if (!turno) return abrirApertura(); if (!carro.length) return;
  const p = dePedido && pedidos.find(x => x.id === dePedido.id) || {};
  $("#peCli").value = p.cliente || ""; $("#peTel").value = p.tel || ""; $("#peEnt").value = p.entrega || ""; $("#peNota").value = p.nota || ""; $("#peErr").textContent = "";
  $("#peTit").textContent = "📝 Pedido · " + money(totalCarro()); abrir("#pedido");
}
$("#peForm").addEventListener("submit", e => {
  e.preventDefault(); const cli = $("#peCli").value.trim(), v = dePedido && pedidos.find(x => x.id === dePedido.id), total = totalCarro();
  if (!cli) { $("#peErr").textContent = "Escribí el nombre del cliente."; return $("#peCli").focus(); }
  if (v && total < senado(v)) { $("#peErr").textContent = `Ya señó ${money(senado(v))}: el total no puede ser menor.`; return; }
  const p = { ...(v || { id: nuevoId("P"), creado: Date.now(), cajero: turno.cajero, senas: [], listo: false }), cliente: cli, tel: $("#peTel").value.trim(), entrega: $("#peEnt").value, nota: $("#peNota").value.trim(), items: carro, total };
  p.estado = estadoPago(p);
  if (!guardarPedido(p)) { $("#peErr").textContent = "No se pudo guardar en esta PC: anotalo en papel."; return; }
  carro = []; renderCarro(); cerrar("#pedido"); verTab("pedidos"); toast(v ? "Pedido actualizado" : "Pedido guardado. ¿Deja seña?");
});

/* ---------- 2. Lista ---------- */
function renderPedidos() {
  const q = norm($("#peQ").value).trim(), hoy = ymd(Date.now());
  const l = pedidos.filter(p => ($("#peTodos").checked || abiertoP(p)) && norm(p.cliente + " " + p.tel).includes(q)).sort((a, b) => (a.entrega || "9999").localeCompare(b.entrega || "9999") || a.creado - b.creado);
  $("#peLista").innerHTML = l.map(p => { const s = senado(p), ab = abiertoP(p), tarde = ab && p.estado !== "Presupuesto" && p.entrega && p.entrega < hoy, B = (a, t, c = "") => `<button class="btn sm ${c}" type="button" data-p="${esc(p.id)}" data-a="${a}">${t}</button>`;
    return `<article class="ped"><h3>${esc(p.cliente)} <span class="pill ${{ Listo: "ok", Entregado: "ok", "Señado": "warn" }[p.estado] || ""}">${esc(p.estado)}</span>${p.entrega ? `<span class="pill ${tarde ? "bad" : ""}">${tarde ? "Atrasado · " : "Entrega "}${esc(p.entrega.split("-").reverse().join("/"))}</span>` : ""}</h3>
      <p>${p.items.map(i => `${esc(i.cant)} x ${esc(i.nombre)}`).join(" · ")}</p>${p.nota ? `<p class="nota">${esc(p.nota)}</p>` : ""}
      <p><b>${money(p.total)}</b>${s ? ` · señó ${money(s)} · <b>falta ${money(p.total - s)}</b>` : ""} <span class="nota">· ${fechaAR(p.creado)}${p.tel ? " · " + esc(p.tel) : ""}</span></p>
      <div class="fila">${ab ? B("cobrar", "Entregar y cobrar", p.listo ? "primary" : "") + (p.total > s ? B("sena", "Cobrar seña") : "") + B("listo", p.listo ? "Volver a pendiente" : "✓ Listo") + B("editar", "Editar") : ""}${B("copiar", "Copiar para WhatsApp")}${ab ? B("cancelar", "Cancelar pedido") : ""}</div></article>`; }).join("") || `<p class="vacio">No hay pedidos para mostrar</p>`;
}
$("#peQ").addEventListener("input", renderPedidos); $("#peTodos").addEventListener("change", renderPedidos);
$("#peLista").addEventListener("click", e => {
  const b = e.target.closest("[data-p]"); if (!b) return; const p = pedidos.find(x => x.id === b.dataset.p), a = b.dataset.a;
  if (a === "copiar") return copiarPedido(p);
  if (a === "listo") { p.listo = !p.listo; p.estado = estadoPago(p); guardarPedido(p); return renderPedidos(); }
  if (a === "cancelar") return dobleToque(b, "¿Cancelar? Tocá de nuevo", () => { p.estado = "Cancelado"; guardarPedido(p); renderPedidos(); if (senado(p)) toast(`Tenía ${money(senado(p))} de seña. Si se la devolvés en efectivo, anotalo con 💸 Gasto.`, 9000); });
  if (!turno) return abrirApertura();
  if (carro.length) { verTab("venta"); return toast("Hay una venta sin terminar: cobrala o vaciala primero", 5000); }
  const falta = p.total - senado(p);
  if (a === "sena") return abrirPrecio({ emoji: "💰", nombre: "Seña de " + p.cliente + " · falta " + money(falta), listo: m => {
    if (!(m > 0)) return "Escribí cuánto deja."; if (m > falta) return "No puede ser más de lo que falta: " + money(falta);
    dePedido = { id: p.id, tipo: "sena" }; carro = [{ cod: "", nombre: "Seña · " + p.cliente, cat: "SEÑA", precio: m, cant: 1, combo: [], fija: true }];
    verTab("venta"); cerrar("#precio"); renderCarro(); abrirCobro(); } });
  carro = p.items.map(i => ({ ...i })); dePedido = { id: p.id, tipo: a === "editar" ? "editar" : "entrega" };
  if (a === "cobrar" && senado(p)) carro.push({ cod: "", nombre: "Seña ya pagada · " + p.cliente, cat: "SEÑA", precio: -senado(p), cant: 1, combo: [], fija: true });
  verTab("venta"); renderCarro(); if (a === "cobrar") abrirCobro();
});
async function copiarPedido(p) {
  const s = senado(p), t = `Hola ${p.cliente}! Te paso el detalle de ${NEGOCIO.nombre}:\n\n${p.items.map(i => `• ${i.cant} x ${i.nombre}: ${money(subtotal(i))}`).join("\n")}\n\nTotal: ${money(p.total)}${s ? `\nSeña: ${money(s)}\nFalta: ${money(p.total - s)}` : ""}${p.entrega ? `\nEntrega: ${p.entrega.split("-").reverse().join("/")}` : ""}`;
  try { await navigator.clipboard.writeText(t); toast("Copiado: pegalo en WhatsApp"); } catch (e) { toast("Este navegador no dejó copiar"); }
}

/* ---------- 3. Lo que pasa al cobrar o anular ---------- */
function pedidoCobrado(v) {
  const p = pedidos.find(x => x.id === v.ped.id); if (!p) return;
  if (v.ped.tipo === "sena") { p.senas.push({ venta: v.id, monto: v.total }); p.estado = estadoPago(p); } else { p.estado = "Entregado"; p.venta = v.id; }
  guardarPedido(p);
}
function pedidoAnulado(v) {        // devuelve false si no se puede anular todavía
  const p = pedidos.find(x => x.id === v.ped.id); if (!p) return true;
  if (v.ped.tipo === "sena") { if (p.estado === "Entregado") { toast("Ese pedido ya se entregó: anulá primero la venta de la entrega", 6000); return false; } p.senas = p.senas.filter(s => s.venta !== v.id); if (p.estado !== "Cancelado") p.estado = estadoPago(p); }
  else p.estado = estadoPago(p);
  if (dePedido && dePedido.id === p.id) { carro = []; renderCarro(); }      // había una entrega a medio cobrar con la seña vieja
  guardarPedido(p); return true;
}
contarPedidos();
