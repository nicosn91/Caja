/* DA BOX SIMPLE · venta.js · buscar, cargar, cobrar, ticket y ventas del día */
"use strict";
let carro = [], hallados = [], sel = 0, medio = MEDIOS[0].k, abierto = null, ultimaId = null;
let dividir = false;                      // cobro en dos medios
let dePedido = null;                      // {id, tipo:"sena"|"entrega"|"editar"}: la venta en pantalla sale de un pedido
const totalCarro = () => carro.reduce((a, l) => a + subtotal(l), 0);

/* ---------- 1. Botones de precio abierto ---------- */
$("#botones").innerHTML = BOTONES.map((b, i) => `<button class="btn" type="button" data-i="${i}">${b.emoji} ${esc(b.nombre)} <kbd>Alt+${i + 1}</kbd></button>`).join("");
$("#botones").addEventListener("click", e => { const b = e.target.closest("[data-i]"); if (b) abrirPrecio(BOTONES[b.dataset.i]); });
function abrirPrecio(b) {          // b = botón, o producto del catálogo sin precio
  abierto = b; $("#paTit").textContent = (b.emoji ? b.emoji + " " : "") + b.nombre;
  $("#paDet").value = ""; $("#paMonto").value = ""; $("#paErr").textContent = "";
  $("#paDet").parentElement.hidden = !!b.listo;
  $("#paDetL").textContent = b.detalle ? "¿Qué es?" : "Detalle (opcional)";
  $("#precio").hidden = false; setTimeout(() => (b.detalle ? $("#paDet") : $("#paMonto")).focus(), 0);
}
$("#paDet").addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); $("#paMonto").focus(); } });
$("#paForm").addEventListener("submit", e => {
  e.preventDefault(); const m = Math.round(toNum($("#paMonto").value)), d = $("#paDet").value.trim();
  if (abierto.listo) { const x = abierto.listo(m); if (x) { $("#paErr").textContent = x; return $("#paMonto").focus(); } return; }     // lo usa la seña
  if (abierto.detalle && !d) { $("#paErr").textContent = "Escribí qué es (ej.: llavero escudo, seña Juan)."; return $("#paDet").focus(); }
  if (!(m > 0)) { $("#paErr").textContent = "Escribí el precio."; return $("#paMonto").focus(); }
  carro.push({ cod: abierto.cod || "", nombre: abierto.nombre + (d ? " · " + d : ""), cat: abierto.cat, precio: m, cant: 1, combo: [] });
  cerrar("#precio"); renderCarro();
});

/* ---------- 2. Buscar y agregar ---------- */
function buscar() {
  const m = $("#q").value.match(/^\s*(\d{1,4})\s*\*\s*(.*)$/), t = norm(m ? m[2] : $("#q").value).trim();
  const pal = t.split(/\s+/).filter(Boolean); sel = 0;
  const exacto = t ? pool.filter(p => p._cod && p._cod === t) : [];
  hallados = !t ? [] : exacto.length ? exacto : pool.filter(p => pal.every(w => p._k.includes(w))).slice(0, 8);
  $("#res").hidden = !t;
  $("#res").innerHTML = hallados.map((p, i) => `<li data-i="${i}" aria-selected="${i === sel}"><span>${esc(p.nombre)} <small>${esc(p.cod)}${p.comboTxt ? " · combo " + esc(p.comboTxt) : ""}${p.stock == null ? "" : ` · <span class="${p.stock > 0 ? "" : "malo"}">quedan ${esc(p.stock)}</span>`}</small></span><b>${p.precio > 0 ? money(p.precio) : "precio abierto"}</b></li>`).join("")
    || `<li class="nada">No está en el catálogo. Usá un botón de precio abierto y avisá para que lo carguen.</li>`;
  return m ? Math.max(1, +m[1]) : 1;
}
function agregar(p, cant) {
  $("#q").value = ""; buscar();
  if (!(p.precio > 0)) return abrirPrecio(p);
  const ya = carro.find(l => l.cod === p.cod && l.nombre === p.nombre && l.precio === p.precio);
  if (ya) ya.cant += cant; else carro.push({ cod: p.cod, nombre: p.nombre, cat: p.cat, precio: p.precio, cant, combo: p.combo });
  renderCarro(); avisarStock(p);
}
/* Stock: avisa pero no frena la venta (el conteo puede estar mal). La planilla descuenta de verdad; esto es solo lo que se ve en la caja. */
function avisarStock(p) {
  if (p.stock == null) return; const n = carro.filter(l => l.cod === p.cod).reduce((a, l) => a + l.cant, 0);
  if (n > p.stock) toast(`Ojo: según el stock ${p.stock > 0 ? "quedan " + p.stock : "no queda"} de ${p.nombre}`, 5000);
}
function moverStock(items, signo, quien) {
  if (DEMO) { Practica.venta(items, signo, quien); return indexar(); }
  [pool, (cat && cat.items) || []].forEach(L => items.forEach(l => { const p = l.cod && L.find(x => x.cod === l.cod); if (p && p.stock != null) p.stock += signo * l.cant; }));
  if (cat) guardar("cat", cat);
}
$("#q").addEventListener("input", buscar);
$("#q").addEventListener("keydown", e => {
  if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); if (!hallados.length) return;
    sel = (sel + (e.key === "ArrowDown" ? 1 : -1) + hallados.length) % hallados.length;
    document.querySelectorAll("#res li").forEach((l, i) => l.setAttribute("aria-selected", i === sel)); }
  if (e.key === "Enter") { e.preventDefault(); if (e.repeat) return;
    if (!$("#q").value.trim()) return abrirCobro();
    const s = sel, cant = buscar(), cod = $("#q").value.trim();
    if (/^\d{7,}$/.test(cod) && !(hallados[0] && hallados[0]._cod === cod)) { $("#q").value = ""; buscar(); return toast(`El código ${cod} no está cargado en el catálogo`, 6000); }   // escaneado: solo exacto
    if (hallados[s]) agregar(hallados[s], cant); }
});
$("#res").addEventListener("click", e => { const l = e.target.closest("[data-i]"); if (l) { const c = buscar(); agregar(hallados[l.dataset.i], c); $("#q").focus(); } });

/* ---------- 3. Lista de la venta ---------- */
function renderCarro() {
  if (carro.length) $("#ultima").hidden = true;
  $("#lista").innerHTML = carro.map((l, i) => `<tr><td>${esc(l.nombre)}${subtotal(l) < l.cant * l.precio ? ' <span class="pill ok">combo</span>' : ""}</td>
    <td class="r"><input class="cant" ${l.fija ? "disabled" : ""} data-i="${i}" inputmode="numeric" value="${l.cant}" aria-label="Cantidad de ${esc(l.nombre)}"></td><td class="r solopc">${money(l.precio)}</td><td class="r"><b>${money(subtotal(l))}</b></td>
    <td class="r">${l.fija ? "" : `<button class="btn sm" type="button" data-x="${i}" aria-label="Quitar ${esc(l.nombre)}">✕</button>`}</td></tr>`).join("")
    || `<tr><td colspan="5" class="vacio">Escaneá o buscá un producto para empezar</td></tr>`;
  $("#total").textContent = money(totalCarro()); $("#bCobrar").disabled = $("#bVaciar").disabled = $("#bPedido").disabled = !carro.length;
  if (!carro.length) dePedido = null;
  const ed = dePedido && dePedido.tipo === "editar"; $("#bCobrar").hidden = !!ed; $("#bPedido").hidden = !!dePedido && !ed; $("#bPedido").textContent = ed ? "💾 Guardar pedido" : "📝 Pasar a pedido";
  $("#dePedido").hidden = !dePedido; if (dePedido) { const p = pedidos.find(x => x.id === dePedido.id); $("#dePedido").textContent = { sena: "Seña de ", entrega: "Entrega del pedido de ", editar: "Editando el pedido de " }[dePedido.tipo] + p.cliente; }
}
$("#lista").addEventListener("change", e => { const i = e.target.dataset.i; if (i == null) return; const n = /^\d{1,4}$/.test(e.target.value.trim()) ? +e.target.value : 0;
  if (n > 0) carro[i].cant = n; else toast("Cantidad entre 1 y 9999. Para sacarlo, tocá ✕"); renderCarro();
  const p = n > 0 && carro[i].cod && pool.find(x => x.cod === carro[i].cod); if (p) avisarStock(p); });
$("#lista").addEventListener("keydown", e => { if (e.key === "Enter" && e.target.matches(".cant")) { e.preventDefault(); e.target.blur(); $("#q").focus(); } });
$("#lista").addEventListener("click", e => { const b = e.target.closest("[data-x]"); if (b) { carro.splice(b.dataset.x, 1); renderCarro(); $("#q").focus(); } });
$("#bVaciar").onclick = e => dobleToque(e.currentTarget, "¿Vaciar? Tocá de nuevo", () => { carro = []; renderCarro(); $("#q").focus(); });
$("#bCobrar").onclick = () => abrirCobro();

/* ---------- 4. Cobro: Enter = efectivo · letra o Tab = otro medio · Enter = confirmar ---------- */
function abrirCobro() {
  if (!carro.length) return; if (!turno) return abrirApertura();
  if (dePedido && dePedido.tipo === "editar") return abrirPedido();
  if (totalCarro() < 0) return toast("El total da menos que la seña: revisá los productos", 5000);
  dividir = false; $("#coParte").value = "";
  medio = MEDIOS[0].k; $("#coPaga").value = ""; $("#coTotal").textContent = money(totalCarro()); renderCobro(); abrir("#cobro");
}
function renderCobro() {
  $("#coMedios").innerHTML = MEDIOS.map(m => `<button class="btn" type="button" data-m="${m.k}" aria-pressed="${m.k === medio}">${esc(m.nombre)} <kbd>${m.tecla}</kbd></button>`).join("");
  const efe = medio === "efectivo", paga = toNum($("#coPaga").value), v = paga - totalCarro();
  $("#coDiv").hidden = !dividir; $("#coDivB").textContent = dividir ? "↩ Un solo medio" : "⇄ Dividir en dos medios"; $("#coDivB").hidden = !(totalCarro() > 1);
  if (dividir) {
    const o = $("#coResto"), antes = o.value; $("#coParteL").textContent = `¿Cuánto paga con ${medioNombre(medio)}?`;
    o.innerHTML = MEDIOS.filter(m => m.k !== medio).map(m => `<option value="${m.k}">${esc(m.nombre)}</option>`).join(""); if (antes && antes !== medio) o.value = antes;
    const a = Math.round(toNum($("#coParte").value)), r = totalCarro() - a, bien = a > 0 && r > 0;
    $("#coEfe").hidden = true; $("#coVuelto").className = "vuelto" + (a && !bien ? " mal" : "");
    $("#coVuelto").textContent = !a ? "" : bien ? `${medioNombre(medio)} ${money(a)} + ${medioNombre(o.value)} ${money(r)}` : "Tiene que ser menos que el total"; return;
  }
  $("#coEfe").hidden = !efe; $("#coVuelto").textContent = !efe || !paga ? "" : v < 0 ? "Faltan " + money(-v) : "Vuelto " + money(v);
  $("#coVuelto").className = "vuelto" + (v < 0 ? " mal" : "");
}
function elegirMedio(k) { medio = k; renderCobro(); (dividir ? $("#coParte") : medio === "efectivo" ? $("#coPaga") : $("#coOk")).focus(); }
$("#coMedios").addEventListener("click", e => { const b = e.target.closest("[data-m]"); if (b) elegirMedio(b.dataset.m); });
$("#coPaga").addEventListener("input", renderCobro); $("#coParte").addEventListener("input", renderCobro); $("#coResto").addEventListener("change", renderCobro);
function cambiarDividir() { if (!(totalCarro() > 1)) return; dividir = !dividir; if (dividir && medio === "efectivo" && MEDIOS[1]) medio = MEDIOS[1].k; $("#coPaga").value = $("#coParte").value = ""; elegirMedio(medio); }   // primero lo electrónico: si lo rechaza, no hay que devolver billetes
$("#coDivB").onclick = cambiarDividir;
$("#cobro").addEventListener("keydown", e => {
  if (e.target.matches("select") && e.key !== "Enter") return;
  if (e.key === "+") { e.preventDefault(); return cambiarDividir(); }
  const m = MEDIOS.find(x => x.tecla.toLowerCase() === e.key.toLowerCase());
  if (m && !e.ctrlKey && !e.altKey && !e.metaKey) { e.preventDefault(); return elegirMedio(m.k); }
  if (e.key === "Tab" && dividir) return;
  if (e.key === "Tab") { e.preventDefault(); const i = MEDIOS.findIndex(x => x.k === medio); return elegirMedio(MEDIOS[(i + (e.shiftKey ? MEDIOS.length - 1 : 1)) % MEDIOS.length].k); }
  if (e.key === "Enter" && !e.target.closest("[data-cerrar], #coDivB")) { e.preventDefault(); if (!e.repeat) cobrar(); }
});
$("#coOk").onclick = e => { if (e.detail) cobrar(); };          // con teclado confirma el Enter de arriba (no dos veces)
function cobrar() {
  if (!carro.length || $("#cobro").hidden) return;
  const total = totalCarro(), parte = Math.round(toNum($("#coParte").value)), paga = !dividir && medio === "efectivo" ? toNum($("#coPaga").value) : 0;
  if (paga && paga < total) return toast("Lo que paga no alcanza para el total");
  if (dividir && !(parte > 0 && parte < total)) { toast("Escribí cuánto paga con el primer medio (menos que el total)", 5000); return $("#coParte").focus(); }
  const pagos = dividir ? [{ m: medio, monto: parte }, { m: $("#coResto").value, monto: total - parte }] : [{ m: medio, monto: total }];
  const hoy = ymd(Date.now()), v = { id: nuevoId("V"), ts: Date.now(), turno: turno.id, cajero: turno.cajero, n: ventas.reduce((a, x) => ymd(x.ts) === hoy ? Math.max(a, x.n) : a, 0) + 1, items: carro, total, medio: dividir ? "mixto" : medio, pagos, paga, ped: dePedido };
  ventas.push(v);
  if (!guardar("ventas", ventas)) { ventas.pop(); return toast("🛑 No se pudo guardar la venta en esta PC. Anotala en papel y avisá.", 10000); }
  carro = []; ultimaId = v.id; renderCarro(); cerrar("#cobro"); moverStock(v.items, -1, v.cajero); encolar("venta", v.id); if (v.ped) pedidoCobrado(v);
  $("#ultima").hidden = false; $("#ultimaTxt").textContent = `✓ Venta ${v.n} · ${money(total)} · ${v.pagos.map(p => medioNombre(p.m) + (dividir ? " " + money(p.monto) : "")).join(" + ")}${paga > total ? " · VUELTO " + money(paga - total) : ""}`;
  const fil = BOBINAS_EN_STOCK ? [] : v.items.filter(l => l.cat === CAT_FILAMENTO);
  $("#ultimaFil").hidden = !fil.length; $("#ultimaFil").textContent = fil.length ? "🧵 Descontá en ImpreTask: " + fil.map(l => `${l.cant} de ${l.nombre}`).join(" · ") : "";
}

/* ---------- 5. Ticket (no es factura) ---------- */
function imprimirTicket(id) {
  const v = ventas.find(x => x.id === id); if (!v) return;
  const N = NEGOCIO, datos = [N.rubro, N.direccion, N.whatsapp && "WhatsApp " + N.whatsapp, N.instagram].filter(Boolean);
  $("#imprimir").innerHTML = `<h1>${esc(N.nombre)}</h1>${datos.map(d => `<p>${esc(d)}</p>`).join("")}<hr><p>${fechaAR(v.ts)} ${hm(v.ts)} · Venta ${v.n} · ${esc(v.cajero)}</p>${v.anulada ? "<h2>ANULADA</h2>" : ""}${DEMO ? "<h2>PRÁCTICA</h2>" : ""}
    <table>${v.items.map(l => `<tr><td>${l.cant} x ${esc(l.nombre)}</td><td>${money(subtotal(l))}</td></tr>`).join("")}</table><hr>
    <h2>Total ${money(v.total)}</h2><p>${pagosLindo(v)}${v.paga > v.total ? ` · Pagó ${money(v.paga)} · Vuelto ${money(v.paga - v.total)}` : ""}</p><hr><p>${esc(N.pieTicket)}</p><p>Documento no válido como factura</p>`;
  window.print();
}
$("#bTicket").onclick = () => imprimirTicket(ultimaId);

/* ---------- 6. Ventas del día ----------
   Sin montos ni medios de cobro: con eso se podría sumar el efectivo antes de contar y el cierre dejaría de ser ciego.
   Los montos están en la planilla y en el panel del dueño. Solo se puede reimprimir el último ticket. */
function renderVentas() {
  const hoy = ymd(Date.now()), l = ventas.filter(v => ymd(v.ts) === hoy || (turno && v.turno === turno.id)).slice().reverse(), ult = l.length && l[0].id;
  $("#vTot").textContent = `${l.filter(v => !v.anulada).length} ventas`;
  $("#vLista").innerHTML = l.map(v => `<tr class="${v.anulada ? "anulada" : ""}"><td>${v.n}</td><td>${hm(v.ts)}</td><td>${v.items.map(i => `${i.cant} x ${esc(i.nombre)}`).join("<br>")}</td><td>${esc(v.cajero)}</td>
    <td class="r">${v.id === ult ? `<button class="btn sm" type="button" data-t="${v.id}">Ticket</button> ` : ""}${v.anulada ? "Anulada" : turno && v.turno === turno.id ? `<button class="btn sm" type="button" data-a="${v.id}">Anular</button>` : "Cerrada"}</td></tr>`).join("") || `<tr><td colspan="5" class="vacio">Todavía no hay ventas</td></tr>`;
}
$("#vLista").addEventListener("click", e => {
  const t = e.target.closest("[data-t]"), a = e.target.closest("[data-a]");
  if (t) imprimirTicket(t.dataset.t);
  if (a) abrirAnular(a.dataset.a);
});

/* ---------- 7. Anular: motivo y PIN obligatorios ---------- */
let anulando = null, anOcupado = false;
function abrirAnular(id) {
  const v = ventas.find(x => x.id === id); if (!v || v.anulada) return; anulando = id;
  $("#anTit").textContent = "Anular la venta " + v.n; $("#anDet").textContent = v.items.map(i => i.cant + " x " + i.nombre).join(" · ");
  $("#anMot").value = ""; $("#anPin").value = ""; $("#anErr").textContent = ""; abrir("#anular");
}
$("#anMot").addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); $("#anPin").focus(); } });
$("#anForm").addEventListener("submit", async e => {
  e.preventDefault(); if (anOcupado) return; const id = anulando, motivo = $("#anMot").value.trim();
  if (motivo.length < 4) { $("#anErr").textContent = "Escribí por qué se anula."; return $("#anMot").focus(); }
  anOcupado = true; $("#anOk").disabled = true; $("#anErr").textContent = "Revisando…";
  try {
    const quien = await verificarPin($("#anPin").value), v = ventas.find(x => x.id === id);
    if ($("#anular").hidden || anulando !== id) return;
    if (!v || v.anulada || !turno || v.turno !== turno.id) { cerrar("#anular"); return renderVentas(); }
    if (v.ped && !pedidoAnulado(v)) { cerrar("#anular"); return; }
    v.anulada = true; v.anuladaPor = quien; v.anuladaMotivo = motivo; v.anuladaTs = Date.now(); guardar("ventas", ventas); moverStock(v.items, 1, quien);
    encolar("anulacion", v.id); cerrar("#anular"); renderVentas(); toast(`Venta ${v.n} anulada. Si ya la cobraste, devolvé ${pagosTxtLindo(v)}.`, 12000);
  } catch (x) { $("#anErr").textContent = x.message; $("#anPin").value = ""; $("#anPin").focus(); }
  finally { anOcupado = false; $("#anOk").disabled = false; }
});
const pagosTxtLindo = v => v.pagos.map(p => money(p.monto) + " (" + medioNombre(p.m) + ")").join(" + ");
