/* stock.js · pestaña Stock: cantidades, mercadería que llega y, con el PIN de dueño, productos y precios.
   Usa los mismos datos que la app de stock (hojas Stock, Movimientos y Pedidos de Gestión); los precios van al Catálogo de la caja.
   A diferencia de las ventas, necesita internet. El PIN queda solo en memoria y se olvida al salir o a los 3 minutos sin tocar nada. */
"use strict";
let stPin = "", stD = null, stVista = "productos", stProd = null, stTipo = "", stTimer, stOcupado = false;
const MOTIVOS = { entrada: ["Compra", "Producción propia", "Devolución", "Otro"], salida: ["Roto o vencido", "Uso en el local", "Venta online", "Otro"], abrir: [] };
const esFil = p => p.categoria.toUpperCase() === CAT_FILAMENTO;
const cuanto = (n, u) => { u = u || "unidad"; return n + " " + (n === 1 || /kg$/i.test(u) ? u : /[aeiou]$/i.test(u) ? u + "s" : u + "es"); };

/* ---------- 1. Entrar y salir ---------- */
function stSalir(msg) { stPin = ""; stD = null; stProd = null; clearTimeout(stTimer); ["#stProd", "#stEdit"].forEach(x => $(x).hidden = true); $("#stPin").value = ""; $("#stErr").textContent = msg || ""; renderStock(); }
function stTocar() { clearTimeout(stTimer); if (stPin) stTimer = setTimeout(() => stSalir("Se cerró por inactividad."), 3 * 60000); }
["click", "input", "keydown"].forEach(e => $("#app").addEventListener(e, stTocar, true));
async function stCargar() { stD = await api("stock", { pin: stPin }); if (DEMO) indexar(); renderStock(); }
$("#stForm").addEventListener("submit", async e => {
  e.preventDefault(); if (stOcupado) return; const pin = $("#stPin").value.trim(); if (!pin) return $("#stErr").textContent = "Escribí tu PIN.";
  stOcupado = true; $("#stErr").textContent = "Abriendo…"; stPin = pin; stVista = "productos";
  try { await stCargar(); $("#stErr").textContent = ""; $("#stPin").value = ""; stTocar(); if ($("#tab-stock").hidden) stSalir(); } catch (x) { stSalir(x.tipo ? msgError(x) : "No se pudo abrir el stock."); }
  stOcupado = false;
});
$("#stSalir").onclick = () => stSalir();
/* Manda un cambio, vuelve a leer el stock y actualiza lo que se ve al vender. Devuelve el mensaje, o null si falló (el error queda en `donde`). */
async function stMandar(accion, datos, donde) {
  if (stOcupado) return null; stOcupado = true; $(donde).className = "err"; $(donde).textContent = "Guardando…";
  try {
    const r = await api(accion, { pin: stPin, ...datos });
    try { await stCargar(); } catch (x) { toast("Se guardó, pero no se pudo actualizar la lista.", 5000); }
    if (!DEMO) cargarCatalogo(); $(donde).textContent = ""; return r.mensaje;
  } catch (x) { $(donde).textContent = x.tipo === "tiempo" || x.tipo === "url" ? "No hubo respuesta. Antes de repetirlo, fijate en Movimientos si ya quedó anotado." : x.tipo ? msgError(x) : "No se pudo guardar."; return null; }
  finally { stOcupado = false; }
}

/* ---------- 2. Listas ---------- */
function renderStock() {
  $("#stForm").hidden = !!stD; $("#stDentro").hidden = !stD;
  $("#stNota").textContent = DEMO ? "Práctica: 1111 (Ana) o 9999 (dueño)." : "El mismo de la asistencia. Con el PIN de dueño también se cargan productos y precios.";
  if (!stD) return;
  const pend = stD.pedidos.filter(x => x.pendiente > 0), rep = stD.productos.filter(p => p.estado === "Reponer").length;
  $("#stQuien").textContent = stD.nombre + (stD.dueno ? " · dueño" : "");
  $("#stVistas").innerHTML = [["productos", "Productos"], ["llega", "En camino" + (pend.length ? " (" + pend.length + ")" : "")], ["movs", "Movimientos"]].map(([k, n]) => `<button class="btn sm" type="button" data-v="${k}" aria-pressed="${k === stVista}">${n}</button>`).join("");
  $("#stNuevo").hidden = !stD.dueno; $("#stFiltros").hidden = stVista !== "productos";
  const sel = $("#stCat"), antes = sel.value, cats = [...new Set(stD.productos.map(p => p.categoria))];
  sel.innerHTML = `<option value="">Todo</option><option value="*">Para reponer (${rep})</option>` + cats.map(c => `<option>${esc(c)}</option>`).join(""); sel.value = antes; if (sel.selectedIndex < 0) sel.value = "";
  $("#stLista").innerHTML = { productos: listaProductos, llega: () => listaPedidos(pend), movs: listaMovs }[stVista]();
}
function listaProductos() {
  const q = norm($("#stQ").value).trim(), c = $("#stCat").value;
  return stD.productos.filter(p => (!c || (c === "*" ? p.estado === "Reponer" : p.categoria === c)) && norm(p.producto + " " + p.codigo).includes(q)).map(p => `<button type="button" class="stp" data-c="${esc(p.codigo)}"><span><b>${esc(p.producto)}</b><small>${p.activo === false ? "No se vende" : p.precio > 0 ? money(p.precio) : "Sin precio"}${p.ubicacion ? " · " + esc(p.ubicacion) : ""}</small>
    ${p.estado === "Reponer" ? '<i class="pill bad">Reponer</i> ' : ""}${p.enCamino > 0 ? `<i class="pill">+${esc(p.enCamino)} en camino</i>` : ""}</span><span class="stn ${p.stock > 0 ? "" : "malo"}">${esc(p.stock)}<small>${esc(cuanto(p.stock, p.unidad).replace(/^\S+ /, ""))}</small></span></button>`).join("") || `<p class="vacio">No hay productos con ese filtro</p>`;
}
const listaPedidos = l => l.map(x => `<div class="stp"><span><b>${esc(x.producto)}</b><small>${esc(x.pedido)} · ${esc(x.fecha)}</small><small>Faltan ${esc(x.pendiente)} de ${esc(x.cantidad)}</small></span><span class="fila"><input class="cant" inputmode="numeric" value="${esc(x.pendiente)}" aria-label="Cuántas llegaron de ${esc(x.producto)}"><button class="btn primary sm" type="button" data-f="${esc(x.fila)}">Llegó</button></span></div>`).join("")
  + `<p id="stMsgPed" class="err" role="alert"></p>` + (l.length ? "" : `<p class="vacio">No hay pedidos en camino</p>`) + `<p class="nota">Si llegó algo que no estaba pedido: Productos → tocá el producto → «Entró».</p>`;
const listaMovs = () => stD.movimientos.map(m => `<div class="stp"><span><b>${esc(m.producto || m.codigo)}</b><small>${esc(m.motivo.replace(/ · V-\w+$/, ""))} · ${esc(m.quien)}</small><small>${esc(m.fecha)}</small></span><span class="stn ${m.entrada ? "bueno" : "malo"}">${m.entrada ? "+" + esc(m.entrada) : "−" + esc(m.salida)}</span></div>`).join("") || `<p class="vacio">Todavía no hay movimientos</p>`;
$("#stVistas").addEventListener("click", e => { const b = e.target.closest("[data-v]"); if (b) { stVista = b.dataset.v; renderStock(); } });
$("#stQ").addEventListener("input", renderStock); $("#stCat").addEventListener("change", renderStock);
$("#stLista").addEventListener("click", async e => {
  const c = e.target.closest("[data-c]"), f = e.target.closest("[data-f]");
  if (c) return abrirProd(c.dataset.c);
  if (f) { const m = await stMandar("stockRecibir", { filas: [{ fila: +f.dataset.f, cantidad: f.previousElementSibling.value }] }, "#stMsgPed"); if (m) toast(m, 4000); }
});

/* ---------- 3. Un producto: entra, sale, conteo ---------- */
function abrirProd(cod) {
  stProd = stD.productos.find(p => p.codigo === cod); if (!stProd) return; stTipo = "";
  $("#stTit").textContent = stProd.producto; $("#stSub").textContent = stProd.codigo + " · " + stProd.categoria + (stProd.precio > 0 ? " · " + money(stProd.precio) : " · sin precio");
  $("#stMsg").textContent = ""; $("#stContado").value = ""; $("#stDueno").hidden = !stD.dueno; pintarProd(); abrir("#stProd");
}
function pintarProd() {
  $("#stHay").textContent = cuanto(stProd.stock, stProd.unidad); $("#stAbrir").hidden = !esFil(stProd);
  $("#stAcc").querySelectorAll("[data-m]").forEach(b => b.setAttribute("aria-pressed", b.dataset.m === stTipo)); $("#stMov").hidden = !stTipo;
  if (!stTipo) return;
  $("#stMotL").hidden = !MOTIVOS[stTipo].length; $("#stOtroL").hidden = $("#stMot").value !== "Otro" || !MOTIVOS[stTipo].length;
  $("#stOk").textContent = { entrada: "Confirmar: entró", salida: "Confirmar: salió", abrir: "Confirmar: abrí para imprimir" }[stTipo];
}
$("#stAcc").addEventListener("click", e => { const b = e.target.closest("[data-m]"); if (!b) return; stTipo = b.dataset.m; $("#stCant").value = 1; $("#stOtro").value = ""; $("#stMot").innerHTML = MOTIVOS[stTipo].map(m => `<option>${m}</option>`).join(""); $("#stMsg").textContent = ""; pintarProd(); });
$("#stMot").addEventListener("change", pintarProd);
document.querySelectorAll("[data-paso]").forEach(b => b.onclick = () => $("#stCant").value = Math.max(1, Math.round(toNum($("#stCant").value)) + +b.dataset.paso));
function stHecho(m) { const c = stProd.codigo; stProd = stD.productos.find(p => p.codigo === c) || stProd; stTipo = ""; pintarProd(); $("#stMsg").className = "bueno"; $("#stMsg").textContent = "✓ " + m; }
$("#stProdF").addEventListener("submit", async e => {
  e.preventDefault(); if (!stTipo) return; let motivo = MOTIVOS[stTipo].length ? $("#stMot").value : ""; const tipo = stTipo, n = toNum($("#stCant").value);
  $("#stMsg").className = "err"; if (!(n > 0)) return $("#stMsg").textContent = "Poné una cantidad mayor a cero.";
  if (motivo === "Otro") { motivo = $("#stOtro").value.trim(); if (!motivo) return $("#stMsg").textContent = "Contá brevemente qué pasó."; }
  const m = await stMandar("stockMover", { codigo: stProd.codigo, tipo, cantidad: n, motivo }, "#stMsg"); if (m && stD) stHecho(m + (tipo === "abrir" ? " Sumala en ImpreTask." : ""));
});
$("#stAjustar").onclick = async () => {
  const c = $("#stContado").value.trim(); $("#stMsg").className = "err"; if (!/^\d+([.,]\d+)?$/.test(c)) return $("#stMsg").textContent = "Poné cuántos contaste.";
  const m = await stMandar("stockAjuste", { codigo: stProd.codigo, contado: toNum(c) }, "#stMsg"); if (m && stD) { $("#stContado").value = ""; stHecho(m); }
};

/* ---------- 4. Alta y edición (solo dueño) ---------- */
let edProd = null;
function abrirEdit(p) {
  edProd = p; const v = p || { categoria: "Descartables", unidad: "unidad", activo: true };
  const op = (l, a) => [...new Set([...l, a].filter(Boolean))].map(x => `<option ${x === a ? "selected" : ""}>${esc(x)}</option>`).join("");
  $("#edTit").textContent = p ? "Editar producto" : "Producto nuevo"; $("#edNom").value = v.producto || ""; $("#edCat").innerHTML = op(stD.categorias, v.categoria); $("#edUni").innerHTML = op(stD.unidades, v.unidad);
  $("#edPre").value = v.precio > 0 ? money(v.precio) : ""; $("#edCos").value = v.costo > 0 ? money(v.costo) : ""; $("#edCom").value = v.combo || ""; $("#edMin").value = v.minimo ?? ""; $("#edUbi").value = v.ubicacion || "";
  $("#edCod").value = v.codigo || ""; $("#edCod").disabled = !!p; $("#edIni").value = ""; $("#edIniL").hidden = !!p; $("#edAct").checked = v.activo !== false; $("#edErr").textContent = "";
  $("#stProd").hidden = true; abrir("#stEdit");
}
$("#stNuevo").onclick = () => abrirEdit(null); $("#stEditar").onclick = () => abrirEdit(stProd);
$("#edForm").addEventListener("submit", async e => {
  e.preventDefault(); const E = m => { $("#edErr").textContent = m; }, combo = $("#edCom").value.trim(), num = s => $(s).value.trim() === "" ? "" : toNum($(s).value);
  const d = { fila: edProd ? edProd.fila : 0, codigo: $("#edCod").value.trim(), producto: $("#edNom").value.trim(), categoria: $("#edCat").value, unidad: $("#edUni").value, ubicacion: $("#edUbi").value.trim(), minimo: num("#edMin"), inicial: num("#edIni") || 0, precio: num("#edPre"), costo: num("#edCos"), combo, activo: $("#edAct").checked };
  if (!d.producto) return E("Escribí el nombre."); if ([d.minimo, d.inicial, d.precio, d.costo].some(x => x < 0)) return E("Los números no pueden ser negativos.");
  if (["#edPre", "#edCos"].some(s => $(s).value.trim() && !(toNum($(s).value) > 0))) return E("El precio o el costo no se entiende.");
  if (combo && leerCombo(combo).length !== combo.split("/").length) return E("El combo va así: 3x12000 (3 por $ 12.000).");
  const m = await stMandar("producto", { datos: d }, "#edErr"); if (m) { cerrar("#stEdit"); toast("✓ " + m, 4000); }
});
