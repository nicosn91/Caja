/* DA BOX SIMPLE · cierre.js · gastos y cierre de caja.
   Cierre ciego: se cuenta la plata y la caja NUNCA muestra cuánto debería haber ni cuánto falta o sobra.
   Si el primer conteo no coincide, avisa una sola vez (sin decir la cifra ni para qué lado) para que cuenten de nuevo.
   La diferencia va a la planilla y al panel del dueño. Los intentos se guardan en el turno: recargar la página no los borra. */
"use strict";
let comparado = null;

/* ---------- 1. Gastos en efectivo (F9) ---------- */
function abrirGasto() { if (!turno) return abrirApertura(); $("#gaCon").value = ""; $("#gaMonto").value = ""; $("#gaErr").textContent = ""; abrir("#gasto"); }
$("#bGasto").onclick = abrirGasto;
$("#gaCon").addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); $("#gaMonto").focus(); } });
$("#gaForm").addEventListener("submit", e => {
  e.preventDefault(); const c = $("#gaCon").value.trim(), m = Math.round(toNum($("#gaMonto").value));
  if (!c) { $("#gaErr").textContent = "Escribí en qué se gastó."; return $("#gaCon").focus(); }
  if (!(m > 0)) { $("#gaErr").textContent = "Escribí cuánto."; return $("#gaMonto").focus(); }
  const g = { id: nuevoId("G"), ts: Date.now(), turno: turno.id, cajero: turno.cajero, concepto: c, monto: m };
  gastos.push(g); if (!guardar("gastos", gastos)) { gastos.pop(); $("#gaErr").textContent = "No se pudo guardar en esta PC: anotalo en papel."; return; }
  encolar("gasto", g.id); cerrar("#gasto"); toast(`Gasto anotado: ${c} ${money(m)}`); if (!$("#tab-cierre").hidden) renderCierre();
});

/* ---------- 2. Contar ---------- */
$("#ciBill").innerHTML = BILLETES.map(b => `<tr><td>${money(b)}</td><td><input class="bill" data-b="${b}" inputmode="numeric" placeholder="0" aria-label="Billetes de ${b}"></td><td class="r" id="cs${b}">—</td></tr>`).join("")
  + `<tr><td>Monedas y otros</td><td><input id="ciOtros" class="plata" inputmode="numeric" placeholder="$ 0"></td><td></td></tr>`;
const contado = () => [...document.querySelectorAll(".bill")].reduce((a, i) => a + (+i.value || 0) * i.dataset.b, 0) + Math.round(toNum($("#ciOtros").value));
$("#ciBill").addEventListener("input", e => {
  if (e.target.matches(".bill")) { e.target.value = e.target.value.replace(/\D/g, "").slice(0, 4); $("#cs" + e.target.dataset.b).textContent = e.target.value ? money(e.target.value * e.target.dataset.b) : "—"; }
  $("#ciContado").textContent = money(contado()); comparado = null; $("#ciRes").hidden = true; $("#ciPaso").hidden = false;    // si cambia el conteo, hay que confirmarlo de nuevo
});
$("#ciBill").addEventListener("keydown", e => { if (e.key !== "Enter") return; e.preventDefault(); const c = [...$("#ciBill").querySelectorAll("input")], s = c[c.indexOf(e.target) + 1]; (s || $("#ciComparar")).focus(); });

function sumas() {
  const v = delTurno(ventas), porMedio = {}; MEDIOS.forEach(m => porMedio[m.k] = 0);
  v.forEach(x => x.pagos.forEach(p => porMedio[p.m] = (porMedio[p.m] || 0) + p.monto));
  const ga = delTurno(gastos).reduce((a, g) => a + g.monto, 0);
  return { ventas: v.length, total: v.reduce((a, x) => a + x.total, 0), porMedio, gastos: ga, esperado: turno.fondo + porMedio.efectivo - ga };
}
function renderCierre() {
  $("#ciNo").hidden = !!turno; $("#ciSi").hidden = !turno; if (!turno) { $("#ciUlt").innerHTML = resumenUltimo(); return; }
  comparado = null; $("#ciRes").hidden = true; $("#ciPaso").hidden = false; avisoConteo();
  $("#ciTurno").textContent = `Abierta por ${turno.cajero} · ${fechaAR(turno.desde)} ${hm(turno.desde)} · arrancó con ${money(turno.fondo)}`;
  $("#ciGastos").innerHTML = delTurno(gastos).map(g => `<li>${esc(g.concepto)} · ${money(g.monto)} <button class="btn sm" type="button" data-g="${g.id}">Quitar</button></li>`).join("") || "<li>Sin gastos</li>";
}
$("#ciGastos").addEventListener("click", e => { const b = e.target.closest("[data-g]"); if (b) dobleToque(b, "¿Quitar?", () => { const g = gastos.find(x => x.id === b.dataset.g); g.anulada = true; g.anuladaPor = turno.cajero; g.anuladaTs = Date.now(); guardar("gastos", gastos); encolar("gastoAnulado", g.id); renderCierre(); }); });

/* ---------- 3. Confirmar el conteo y cerrar ---------- */
function avisoConteo() { const mal = turno && turno.primeraDif; $("#ciAviso").hidden = !mal;
  $("#ciAviso").textContent = mal ? "El primer conteo no coincide con lo registrado. Contá de nuevo con calma y fijate si falta anotar un gasto. Si da lo mismo, cerrá igual y contá qué pudo pasar." : ""; }
$("#ciComparar").onclick = () => {
  if (![...$("#ciBill").querySelectorAll("input")].some(i => i.value.trim() !== "")) return toast("Primero contá la plata (si no hay nada, poné 0 en Monedas)");
  if (carro.length) return toast("Hay una venta sin cobrar: cobrala o vaciala antes de cerrar", 5000);
  const s = sumas(), c = contado(), dif = c - s.esperado, primera = !turno.veces;
  turno.veces = (turno.veces || 0) + 1; if (primera) turno.primeraDif = dif; guardar("turno", turno); avisoConteo();
  if (primera && dif) return $("#ciBill input").focus();                       // único aviso; del segundo conteo en adelante no se dice si coincide
  comparado = { ...s, contado: c, dif };
  $("#ciPaso").hidden = true; $("#ciRetiro").value = ""; $("#ciQueda").textContent = ""; $("#ciErr").textContent = ""; $("#ciRes").hidden = false; $("#ciRetiro").focus();
};
$("#ciRetiro").addEventListener("input", () => { if (comparado) $("#ciQueda").textContent = "Quedan en la caja para mañana: " + money(comparado.contado - toNum($("#ciRetiro").value)); });
$("#ciForm").addEventListener("submit", e => {
  e.preventDefault(); if (!comparado || !turno) return;
  const r = Math.round(toNum($("#ciRetiro").value)), obs = $("#ciObs").value.trim(), s = sumas();
  if ($("#ciRetiro").value.trim() === "") { $("#ciErr").textContent = "Escribí cuánta plata se retira (puede ser 0)."; return $("#ciRetiro").focus(); }
  if (r < 0 || r > comparado.contado) { $("#ciErr").textContent = "No se puede retirar más de lo que hay."; return $("#ciRetiro").focus(); }
  if (turno.primeraDif && !obs) { $("#ciErr").textContent = "El primer conteo no coincidió: escribí qué pudo haber pasado."; return $("#ciObs").focus(); }
  if (s.esperado !== comparado.esperado) { toast("Cambió algo desde que contaste: confirmá el conteo de nuevo", 5000); return renderCierre(); }
  const c = { id: nuevoId("C"), ts: Date.now(), turno: turno.id, desde: turno.desde, cajero: turno.cajero, fondo: turno.fondo, ventas: s.ventas, total: s.total, efectivo: s.porMedio.efectivo,
    otros: s.total - s.porMedio.efectivo, detalle: MEDIOS.slice(1).map(m => m.nombre + " " + money(s.porMedio[m.k])).join(" · "), gastos: s.gastos, esperado: s.esperado, contado: comparado.contado, dif: comparado.dif, primeraDif: turno.primeraDif || 0, veces: turno.veces || 1, retiro: r, queda: comparado.contado - r, obs };
  cierres.push(c); if (!guardar("cierres", cierres)) { cierres.pop(); $("#ciErr").textContent = "No se pudo guardar en esta PC: sacale una foto a esta pantalla y avisá."; return; }
  turno = null; guardar("turno", null); encolar("cierre", c.id); comparado = null;
  document.querySelectorAll("#tab-cierre input, #ciObs").forEach(i => i.value = ""); BILLETES.forEach(b => $("#cs" + b).textContent = "—"); $("#ciContado").textContent = "$ 0";
  podar(); renderEstado(); renderCierre(); toast(`Caja cerrada. Quedan ${money(c.queda)} para mañana.`, 6000);
});
function resumenUltimo() {
  const c = cierres[cierres.length - 1]; if (!c) return "";
  return `<h3>Último cierre · ${fechaAR(c.ts)} ${hm(c.ts)} · ${esc(c.cajero)}</h3><p>Quedaron ${money(c.queda)} en el cajón.</p>`
    + (DEMO ? `<p class="aviso">Esto se ve solo en la práctica. Es lo que te llega a vos y el empleado no ve: tendría que haber ${money(c.esperado)}, contó ${money(c.contado)}, ${c.dif ? (c.dif > 0 ? "sobran " : "faltan ") + money(Math.abs(c.dif)) : "da justo"}.</p>` : "");
}
$("#ciAbrir").onclick = abrirApertura;
