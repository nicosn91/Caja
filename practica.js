/* practica.js · datos de ejemplo y "servidor" de mentira para el MODO PRÁCTICA.
   Contesta lo mismo que contestaría la planilla para la pestaña Stock, pero guarda solo en esta pestaña del navegador.
   Con la planilla conectada no se usa. */
"use strict";
const Practica = (() => {
  if (!DEMO) return null;
  const p = (codigo, producto, categoria, unidad, stock, minimo, precio, costo, combo = "", ubicacion = "") => ({ codigo, producto, categoria, unidad, stock, minimo, precio, costo, combo, ubicacion, activo: true });
  let D = leer("practica", null) || {
    productos: [
      p("1001", "Vaso plástico 180 cc x 100", "Descartables", "paquete", 20, 5, 4500, 2300, "3x12000", "Estante 1"),
      p("1002", "Vaso térmico 240 cc x 25", "Descartables", "paquete", 8, 4, 3200, 1900, "", "Estante 1"),
      p("1010", "Bandeja plástica 105 x 100", "Descartables", "paquete", 3, 4, 8900, 5600, "", "Estante 2"),
      p("1020", "Servilletas 30x30 x 100", "Descartables", "paquete", 15, 5, 2100, 1100, "", "Estante 2"),
      p("3D-001", "Llavero impreso 3D", "Productos 3D", "unidad", 12, 3, 2500, 600, "", "Mostrador"),
      p("3D-002", "Reno chico (10 cm)", "Productos 3D", "unidad", 4, 2, 6000, 1500, "", "Mostrador"),
      p("FIL-NEG", "PLA+ negro · bobina 1 kg", "Filamento", "bobina", 6, 4, 20000, 14000, "", "Depósito"),
      p("FIL-BLA", "PLA+ blanco · bobina 1 kg", "Filamento", "bobina", 2, 4, 20000, 14000, "", "Depósito"),
    ],
    pedidos: [
      { fila: 2, fecha: "28/12/2026", proveedor: "Proveedor de ejemplo", pedido: "Pedido de ejemplo", codigo: "FIL-BLA", producto: "PLA+ blanco · bobina 1 kg", para: "Venta", cantidad: 10, recibido: 0 },
      { fila: 3, fecha: "28/12/2026", proveedor: "Proveedor de ejemplo", pedido: "Pedido de ejemplo", codigo: "1010", producto: "Bandeja plástica 105 x 100", para: "Venta", cantidad: 12, recibido: 0 },
    ],
    movimientos: [],
  };
  const guardarD = () => guardar("practica", D), falla = m => { throw { tipo: "planilla", msg: m }; };
  const buscarP = c => D.productos.find(x => x.codigo === c) || falla("No encuentro ese producto.");
  const cantidad = v => { const n = toNum(v); if (!(n > 0)) falla("Poné una cantidad mayor a cero."); return n; };
  function mover(x, entrada, salida, motivo, quien) {
    x.stock += entrada - salida;
    D.movimientos.unshift({ fecha: fechaAR(Date.now()).slice(0, 5) + " " + hm(Date.now()), codigo: x.codigo, producto: x.producto, entrada, salida, motivo, quien }); D.movimientos.length = Math.min(D.movimientos.length, 60); guardarD();
  }
  const acciones = {
    stock(u) {
      return { nombre: u.nombre, dueno: u.dueno, categorias: ["Descartables", "Productos 3D", "Filamento", "Packaging", "Insumos 3D", "Insumos del local"], unidades: ["unidad", "paquete", "caja", "bobina", "kg", "metro"], movimientos: D.movimientos,
        pedidos: D.pedidos.map(x => ({ ...x, pendiente: x.cantidad - x.recibido })),
        productos: D.productos.map((x, i) => ({ ...x, fila: i + 2, costo: u.dueno ? x.costo : undefined, estado: x.minimo !== "" && x.stock <= x.minimo ? "Reponer" : "OK", enCamino: D.pedidos.filter(q => q.codigo === x.codigo).reduce((a, q) => a + q.cantidad - q.recibido, 0) })) };
    },
    stockMover(u, d) {
      const x = buscarP(d.codigo), n = cantidad(d.cantidad);
      if (d.tipo === "entrada") mover(x, n, 0, d.motivo || "Entrada", u.nombre);
      else { if (n > x.stock) falla(`Según el stock hay ${x.stock}. Si hay más, avisale al dueño para corregir.`); mover(x, 0, n, d.tipo === "abrir" ? "Abrí bobina (pasa a en uso)" : d.motivo || "Salida", u.nombre); }
      return { mensaje: `Listo: ${x.producto}. Quedan ${x.stock}.` };
    },
    stockRecibir(u, d) {
      const l = d.filas.map(f => { const q = D.pedidos.find(x => x.fila === f.fila), n = cantidad(f.cantidad); if (n > q.cantidad - q.recibido) falla(`${q.producto}: faltaban ${q.cantidad - q.recibido}, no ${n}.`); return [q, n]; });
      l.forEach(([q, n]) => { q.recibido += n; mover(buscarP(q.codigo), n, 0, "Llegó pedido " + q.pedido, u.nombre); });
      return { mensaje: `Listo: entraron ${l.reduce((a, x) => a + x[1], 0)} al stock.` };
    },
    stockAjuste(u, d) {
      if (!u.dueno) falla("Eso lo puede hacer solo el dueño."); const x = buscarP(d.codigo), dif = toNum(d.contado) - x.stock;
      if (!dif) return { mensaje: "Coincide, no hubo que corregir nada." };
      mover(x, dif > 0 ? dif : 0, dif < 0 ? -dif : 0, "Ajuste por conteo", u.nombre); return { mensaje: `Corregido: ${x.producto} ahora tiene ${x.stock}.` };
    },
    producto(u, { datos: d }) {
      if (!u.dueno) falla("Eso lo puede hacer solo el dueño."); const cod = d.codigo.trim().toUpperCase();
      const v = { producto: d.producto, categoria: d.categoria, unidad: d.unidad, ubicacion: d.ubicacion, minimo: d.minimo, precio: d.precio, costo: d.costo, combo: d.combo, activo: d.activo };
      if (d.fila) { Object.assign(buscarP(d.codigo), v); guardarD(); return { mensaje: "Guardado: " + d.producto + "." }; }
      if (cod && D.productos.some(x => x.codigo === cod)) falla("Ya hay un producto con el código " + cod + ".");
      if (D.productos.some(x => norm(x.producto) === norm(d.producto))) falla("Ya hay un producto con ese nombre.");
      const x = { codigo: cod || "PRD-" + String(D.productos.length + 1).padStart(3, "0"), stock: 0, ...v }; D.productos.push(x);
      if (d.inicial > 0) x.stock = d.inicial; guardarD(); return { mensaje: `Producto agregado: ${d.producto} (${x.codigo}).` };
    },
  };
  return {
    async api(accion, d) { const nombre = PIN_PRACTICA[d.pin]; if (!nombre) falla("PIN incorrecto."); const r = acciones[accion]({ nombre, dueno: d.pin === "9999" }, d); return JSON.parse(JSON.stringify(r)); },
    items: () => D.productos.filter(x => x.activo && !/^Insumos/.test(x.categoria)).map(x => ({ cod: x.codigo, nombre: x.producto, cat: x.categoria.toUpperCase(), precio: x.precio, combo: x.combo, stock: x.stock })),
    venta(items, signo, quien) { items.forEach(l => { const x = l.cod && D.productos.find(y => y.codigo === l.cod); if (x) mover(x, signo > 0 ? l.cant : 0, signo < 0 ? l.cant : 0, signo < 0 ? "Venta en el local" : "Venta anulada", quien); }); },
  };
})();
