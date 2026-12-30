/**
 * CAJA (app aparte: https://nicosn91.github.io/Caja/)
 * Basada en DA BOX SIMPLE, de Roman Gervasoni (2026). Licencia de uso para el local, no de reventa.
 *
 * Va en el MISMO proyecto de Apps Script que la asistencia y el stock, como un archivo más llamado "Caja".
 * Usa los mismos PIN, la misma clave del local y las funciones de Stock.gs para descontar.
 * Todo está adentro de CAJA_ para que ningún nombre choque con los otros archivos.
 *
 * Para instalar:
 *   1) Crear el archivo "Caja" y pegar esto.
 *   2) En doPost (Code.gs), debajo de la línea que tiene validarClave_, agregar:
 *        if (String(d.accion).indexOf('caja') === 0) return cajaResponder_(d);
 *   3) Elegir la función instalarCaja y tocar Ejecutar. Crea la planilla «Caja – Lita Pack & 3D».
 *   4) Implementar → Administrar implementaciones → ✏️ → Versión: Nueva versión. La dirección no cambia.
 */

/** EJECUTAR UNA VEZ. Correrla de nuevo no borra ni duplica nada. */
function instalarCaja() { CAJA_.instalar(); }

function cajaResponder_(d) {
  let out;
  try { out = { ok: true, data: CAJA_.atender(d) }; }
  catch (err) { console.error(err); out = { ok: false, error: String(err && err.message || err).slice(0, 200) }; }
  return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(ContentService.MimeType.JSON);
}

var CAJA_ = (function () {
  var ZONA = 'America/Argentina/Buenos_Aires', libro = null;
  var HOJAS = {
    'Catálogo': ['Código', 'Nombre', 'Categoría', 'Precio', 'Combo', 'Activo', 'Costo', 'Proveedor'],
    'Ventas': ['ID', 'Fecha', 'Hora', 'Cajero', 'Venta N°', 'Código', 'Producto', 'Categoría', 'Cant', 'Precio', 'Subtotal', 'Medio', 'Total venta', 'Anulada', 'Factura N°', 'TS', 'Pagos', 'Costo', 'Stock'],
    'Gastos': ['ID', 'Fecha', 'Hora', 'Cajero', 'Concepto', 'Monto', 'Anulado', 'TS'],
    'Pedidos': ['ID', 'Creado', 'Cliente', 'Teléfono', 'Productos', 'Total', 'Seña', 'Falta', 'Entrega', 'Estado', 'Nota', 'Cajero', 'Datos', 'TS'],
    'Cierres': ['ID', 'Fecha', 'Desde', 'Hasta', 'Cajero', 'Ventas', 'Total vendido', 'Fondo', 'Efectivo', 'Otros medios', 'Detalle', 'Gastos', 'Tendría que haber', 'Contado', 'Diferencia', 'Primera diferencia', 'Veces comparado', 'Retiro', 'Queda', 'Observaciones', 'TS'],
    'Resumen': []
  };
  var TEXTO = { 'Catálogo': ['A', 'B', 'C', 'E', 'H'], 'Ventas': ['A', 'C', 'F', 'G', 'H', 'N', 'Q'], 'Pedidos': ['A', 'C', 'D', 'E', 'K', 'M'], 'Gastos': ['A', 'C', 'E'], 'Cierres': ['A', 'C', 'D', 'K', 'T'] };   // columnas de texto: así no se pierden ceros ni se inventan fechas

  var NO_SE_VENDE = ['Insumos 3D', 'Insumos del local'];   // categorías de Stock que no pasan solas al Catálogo
  var BOBINAS_EN_STOCK = true;                              // false = las bobinas no se descuentan acá (tiene que coincidir con negocio.js)
  function sinStock(cat) { return !BOBINAS_EN_STOCK && String(cat).toUpperCase() === 'FILAMENTO'; }

  function planilla() {
    if (libro) return libro;
    var id = PropertiesService.getScriptProperties().getProperty('CAJA_ID');
    if (!id) throw new Error('Falta ejecutar instalarCaja en Apps Script.');
    return libro = SpreadsheetApp.openById(id);
  }

  // ---------- 1. INSTALACIÓN ----------
  function instalar() {
    var P = PropertiesService.getScriptProperties();
    if (!P.getProperty('CLAVE_LOCAL')) throw new Error('Primero ejecutá crearClaveLocal: sin la clave del local cualquiera podría usar la caja.');
    if (!P.getProperty('PIN_DUENO_STOCK')) throw new Error('Primero ejecutá crearPinDuenoStock: es el PIN con el que se entra al panel.');
    if (!P.getProperty('CAJA_ID')) P.setProperty('CAJA_ID', SpreadsheetApp.create('Caja – Lita Pack & 3D').getId());
    var ss = planilla();
    ss.setSpreadsheetLocale('es_AR'); ss.setSpreadsheetTimeZone(ZONA);
    Object.keys(HOJAS).forEach(function (n) {
      if (ss.getSheetByName(n)) return;
      var sh = ss.insertSheet(n), h = HOJAS[n]; if (!h.length) return;
      (TEXTO[n] || []).forEach(function (c) { sh.getRange(c + ':' + c).setNumberFormat('@'); });
      sh.getRange(1, 1, 1, h.length).setValues([h]).setFontWeight('bold'); sh.setFrozenRows(1);
    });
    ss.getSheets().forEach(function (sh) { if (!(sh.getName() in HOJAS) && sh.getLastRow() === 0) ss.deleteSheet(sh); });   // la hoja vacía con la que nace la planilla
    var n = conLock_(traerDelStock);
    Logger.log('✅ Listo. Productos traídos del stock: ' + n + '. Cargá los precios en la hoja Catálogo: ' + ss.getUrl());
  }
  function revisarCatalogo_() {
    var vistos = {}, mal = [];
    filas('Catálogo').forEach(function (r, i) {
      var f = 'Fila ' + (i + 2) + ': ', cod = String(r[0]).trim(), pre = String(r[3]).trim(); if (!r.join('').trim() || no(r[5])) return;
      if (!String(r[1]).trim()) mal.push(f + 'sin nombre (no aparece en la caja)');
      if (cod && vistos[cod.toLowerCase()]) mal.push(f + 'código ' + cod + ' repetido (ya está en la fila ' + vistos[cod.toLowerCase()] + ')'); else if (cod) vistos[cod.toLowerCase()] = i + 2;
      if (pre && !(numero(r[3]) > 0)) mal.push(f + 'el precio "' + pre + '" no se entiende'); else if (!pre) mal.push(f + 'sin precio (la caja lo va a preguntar)');
      if (String(r[4]).trim() && !/^\s*\d+\s*x\s*\$?[\d.]+(\s*\/\s*\d+\s*x\s*\$?[\d.]+)*\s*$/i.test(String(r[4]))) mal.push(f + 'combo mal escrito: va como 3x12000');
      if (String(r[6]).trim() && !(numero(r[6]) > 0)) mal.push(f + 'el costo "' + r[6] + '" no se entiende'); else if (numero(r[6]) > 0 && numero(r[3]) > 0 && numero(r[3]) <= numero(r[6])) mal.push(f + 'se vende a menos del costo');
    });
    return mal;
  }


  // ---------- 2. LO QUE PIDE LA CAJA (la clave del local ya la revisó doPost) ----------
  function atender(p) {
    if (!PropertiesService.getScriptProperties().getProperty('CLAVE_LOCAL')) throw new Error('Falta crear la clave del local (crearClaveLocal).');
    if (p.accion === 'cajaPin') return { nombre: usuarioStock_(p.pin).nombre };
    if (p.accion === 'cajaPanel') return panel(p);
    if (p.accion === 'cajaCatalogo') return catalogo();
    if (p.accion === 'cajaStock') return verStock(usuarioStock_(p.pin));
    if (p.accion === 'cajaProducto') { var u = usuarioStock_(p.pin); soloDueno_(u); return conLock_(function () { return producto(u, p.datos || {}); }); }
    var f = { cajaVenta: venta, cajaAnulacion: anulacion, cajaGasto: gasto, cajaGastoAnulado: gastoAnulado, cajaPedido: pedido, cajaCierre: cierre }[p.accion];
    if (!f) throw new Error('Acción inválida.');
    var d = p.datos || {}; if (!/^[A-Z]-[a-z0-9]{6,20}$/.test(String(d.id || ''))) throw new Error('ID inválido');
    conLock_(function () { f(d); SpreadsheetApp.flush(); if (f === venta || f === anulacion) sincronizarStock(d.id); });
    if (f === cierre) {                                                                 // si algo de esto falla, el cierre ya quedó guardado
      try { conLock_(reintentarStock); } catch (x) { console.error(x); }
      try { resumen(); } catch (x) { console.error(x); }
    }
    return {};
  }
  function no(v) { return /^no$/i.test(String(v).trim()); }
  function catalogo() {                                                                 // 🔒 a la caja NO viajan costo ni proveedor
    var stock = {}, aviso = '';
    try {
      if (faltanEnCatalogo().length) conLock_(traerDelStock);
      productos_().forEach(function (p) { if (!sinStock(p.categoria)) stock[p.codigo.toLowerCase()] = p.stock; });
    } catch (x) { console.error(x); aviso = 'No se pudo leer el stock. Se puede vender igual.'; }
    return { aviso: aviso, pedidos: pedidosAbiertos(),
      items: filas('Catálogo').filter(function (r) { return String(r[1]).trim() && !no(r[5]); }).map(function (r) {
        var cod = String(r[0]).trim(), s = stock[cod.toLowerCase()];
        return { cod: cod, nombre: String(r[1]).trim(), cat: String(r[2]).trim().toUpperCase() || 'VARIOS', precio: Math.max(0, numero(r[3])), combo: String(r[4]).trim(), stock: s === undefined ? null : s }; }) };
  }

  // ---------- 3. GUARDAR (cada cosa tiene un ID: si llega dos veces, se guarda una) ----------
  function venta(d) {
    if (existe('Ventas', d.id)) return;
    if (!(d.items && d.items.length)) throw new Error('venta sin productos');
    var costos = costosPorProducto();
    agregar('Ventas', d.items.map(function (i) { return [d.id, dia(d.ts), hora(d.ts), limpio(d.cajero), plata(d.n), limpio(i.cod), limpio(i.nombre), limpio(i.cat), plata(i.cant), plata(i.precio), plata(i.sub), limpio(d.medio), plata(d.total), '', '', plata(d.ts), limpio(d.pagos), costos[llave(i.cod, i.nombre)] || '', '']; }));     // el costo queda fijo con el del día de la venta
  }
  function anulacion(d) {
      if (!existe('Ventas', d.id)) throw new Error('esa venta no está en la planilla');
      marcar('Ventas', d.id, 14, limpio('SI · ' + String(d.quien || '') + ' ' + hora(d.ts) + ' · ' + String(d.motivo || 'sin motivo')));
    }
  function gasto(d) { if (!existe('Gastos', d.id)) agregar('Gastos', [[d.id, dia(d.ts), hora(d.ts), limpio(d.cajero), limpio(d.concepto), plata(d.monto), '', plata(d.ts)]]); }
  function gastoAnulado(d) { marcar('Gastos', d.id, 7, limpio('SI · ' + String(d.quien || '') + ' ' + hora(d.ts))); }
  function costosPorProducto() { var c = {}; filas('Catálogo').forEach(function (r) { var x = numero(r[6]); if (x > 0) c[llave(r[0], r[1])] = x; }); return c; }
  function llave(cod, nombre) { cod = String(cod || '').trim().toLowerCase(); return cod ? 'c:' + cod : 'n:' + String(nombre || '').trim().toLowerCase(); }
  function pedido(d) {                                                                 // si ya existe, se pone al día
    var ent = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(d.entrega || '')), items = d.items || [], sena = plata(d.sena), estados = ['Presupuesto', 'Señado', 'Listo', 'Entregado', 'Cancelado'];
    if (estados.indexOf(d.estado) < 0) throw new Error('estado de pedido desconocido');
    var f = [d.id, dia(d.creado), limpio(d.cliente), limpio(d.tel), limpio(items.map(function (i) { return i.cant + ' x ' + i.nombre; }).join(' · '), 2000), plata(d.total), sena, plata(d.total) - sena, ent ? ent[3] + '/' + ent[2] + '/' + ent[1] : '', d.estado, limpio(d.nota, 500), limpio(d.cajero), JSON.stringify(d), plata(d.ts)];
    if (f[12].length > 45000) throw new Error('pedido demasiado largo');
    var ya = buscarId('Pedidos', d.id);
    if (ya.length) hoja('Pedidos').getRange(ya[0].getRow(), 1, 1, f.length).setValues([f]); else agregar('Pedidos', [f]);
  }
  function datosPedido(r) { try { return JSON.parse(r[12]); } catch (e) { return null; } }
  function pedidosAbiertos() { return filas('Pedidos').filter(function (r) { return !/^(Entregado|Cancelado)$/.test(r[9]); }).map(datosPedido).filter(Boolean); }
  function pagosDe(txt, medio, total) {                                                // "Posnet / QR 5000 + Efectivo 1500" → [['Posnet / QR', 5000], ['Efectivo', 1500]]
    var o = String(txt || '').split(' + ').map(function (x) { var m = /^(.+) (-?\d+)$/.exec(x); return m && [m[1], Number(m[2])]; }).filter(Boolean);
    return o.length ? o : [[String(medio), Number(total) || 0]];
  }
  function cierre(d) {
    if (existe('Cierres', d.id)) return;
    agregar('Cierres', [[d.id, dia(d.ts), dia(d.desde) + ' ' + hora(d.desde), hora(d.ts), limpio(d.cajero), plata(d.ventas), plata(d.total), plata(d.fondo), plata(d.efectivo), plata(d.otros), limpio(d.detalle), plata(d.gastos), plata(d.esperado), plata(d.contado), plata(d.dif), plata(d.primeraDif), plata(d.veces), plata(d.retiro), plata(d.queda), limpio(d.obs), plata(d.ts)]]);
  }


  // ---------- 3 bis. STOCK (hojas Stock y Movimientos de stock de la planilla de Gestión) ----------
  /** Productos de la hoja Stock que todavía no están en el Catálogo. Para que uno no se venda: Activo = NO (si se borra la fila, vuelve). */
  function faltanEnCatalogo() {
    var ya = {}; filas('Catálogo').forEach(function (r) { ya[String(r[0]).trim().toLowerCase()] = 1; });
    return productos_().filter(function (p) { return !ya[p.codigo.toLowerCase()] && NO_SE_VENDE.indexOf(p.categoria) < 0; });
  }
  /** Pestaña Stock: lo mismo que ve la app de stock, más el precio. El costo viaja solo si entró el dueño. */
  function verStock(u) {
    var d = stockDatos_(u), c = {}; filas('Catálogo').forEach(function (r) { c[String(r[0]).trim().toLowerCase()] = r; });
    d.productos.forEach(function (p) {
      var r = c[p.codigo.toLowerCase()]; p.precio = r ? numero(r[3]) : 0; p.combo = r ? String(r[4]).trim() : ''; p.activo = r ? !no(r[5]) : NO_SE_VENDE.indexOf(p.categoria) < 0;
      if (u.dueno) p.costo = r ? numero(r[6]) : 0;
    });
    return d;
  }
  /** Alta o edición desde la caja (solo dueño): el producto va a la hoja Stock y el precio al Catálogo. Primero se revisa todo. */
  function producto(u, d) {
    var nombre = String(d.producto || '').trim(), combo = String(d.combo || '').trim(), antes = productos_(), ya = {}, cod;
    if (!nombre) throw new Error('Poné el nombre del producto.');
    ['precio', 'costo', 'inicial', 'minimo'].forEach(function (k) { if (d[k] !== '' && d[k] != null && !(Number(d[k]) >= 0)) throw new Error('Revisá los números: ' + k + '.'); });
    if (combo && !/^\d+\s*x\s*\$?[\d.]+(\s*\/\s*\d+\s*x\s*\$?[\d.]+)*$/i.test(combo)) throw new Error('El combo va así: 3x12000.');
    antes.forEach(function (p) { ya[p.codigo] = p; });
    if (d.fila) {
      cod = String(d.codigo); if (!ya[cod]) throw new Error('No encuentro ese producto.');
      d.fila = ya[cod].fila;                                                           // por si la fila cambió de lugar
    } else if (antes.some(function (p) { return p.producto.trim().toLowerCase() === nombre.toLowerCase(); })) throw new Error('Ya hay un producto con ese nombre.');
    var r = stockProducto_(u, d); SpreadsheetApp.flush();
    if (!cod) cod = productos_().filter(function (p) { return !ya[p.codigo]; })[0].codigo;
    var f = [limpio(nombre), limpio(String(d.categoria || '').toUpperCase()), Number(d.precio) || '', combo, d.activo === false ? 'NO' : 'SI', Number(d.costo) || ''], c = buscarId('Catálogo', cod);
    if (c.length) hoja('Catálogo').getRange(c[0].getRow(), 2, 1, 6).setValues([f]); else agregar('Catálogo', [[cod].concat(f, [''])]);
    return r;
  }
  function traerDelStock() {
    var f = faltanEnCatalogo().map(function (p) { return [p.codigo, limpio(p.producto), limpio(p.categoria.toUpperCase()), '', '', 'SI', '', '']; });
    if (f.length) agregar('Catálogo', f);
    return f.length;
  }
  /** Deja el stock como tiene que quedar para esa venta. Se puede correr las veces que haga falta: cada movimiento se anota una sola vez. */
  function sincronizarStock(id) {
    var celdas = buscarId('Ventas', id); if (!celdas.length) return;
    var estado = 'OK';
    try {
      var cant = {}, cajero = '', anulada = '';
      celdas.forEach(function (c) {
        var r = hoja('Ventas').getRange(c.getRow(), 1, 1, HOJAS['Ventas'].length).getValues()[0], cod = String(r[5]).trim().toLowerCase();
        cajero = String(r[3]); anulada = String(r[13]);
        if (cod && !sinStock(r[7])) cant[cod] = (cant[cod] || 0) + (Number(r[8]) || 0);
      });
      if (Object.keys(cant).length) {
        mover('Venta en el local · ' + id, cant, false, cajero);
        if (/^SI/.test(anulada)) mover('Venta anulada · ' + id, cant, true, anulada.split(' · ')[1] ? anulada.split(' · ')[1].replace(/ \d\d:\d\d$/, '') : cajero);
      }
    } catch (x) { console.error(x); estado = 'PENDIENTE'; }                             // la venta ya está guardada; se reintenta en el cierre
    marcar('Ventas', id, 19, estado);
  }
  function mover(motivo, cant, entra, quien) {
    var sh = hojaG_(HOJA_MOVS), hechos = {}, reales = {};
    sh.getRange('F:F').createTextFinder(motivo).matchEntireCell(true).findAll().forEach(function (c) { hechos[String(sh.getRange(c.getRow(), 2).getValue()).trim().toLowerCase()] = 1; });
    productos_().forEach(function (p) { reales[p.codigo.toLowerCase()] = p.codigo; });
    Object.keys(cant).forEach(function (k) {
      if (!reales[k] || hechos[k] || !(cant[k] > 0)) return;                           // lo que no está en la hoja Stock no se controla
      anotarMovimiento_(reales[k], entra ? cant[k] : 0, entra ? 0 : cant[k], motivo, quien); SpreadsheetApp.flush();
    });
  }
  function reintentarStock() {
    var ids = {}; filas('Ventas').forEach(function (r) { if (r[18] === 'PENDIENTE') ids[r[0]] = 1; });
    Object.keys(ids).forEach(sincronizarStock);
  }

  // ---------- 4. RESUMEN (últimos 31 días; se rehace solo en cada cierre) ----------
  function resumen() {
    var desde = Date.now() - 31 * 864e5, dias = {}, medios = [], prod = {}, cats = {}, visto = {};
    var D = function (ts) { var k = Utilities.formatDate(new Date(ts), ZONA, 'yyyy-MM-dd'); return dias[k] = dias[k] || { n: 0, t: 0, g: 0, m: {} }; };
    filas('Ventas').forEach(function (r) {
      var ts = Number(r[15]); if (!(ts >= desde) || /^SI/.test(r[13])) return;
      var d = D(ts), sub = Number(r[10]) || 0, k = String(r[6]), c = String(r[7]) || 'VARIOS';
      if (!visto[r[0]]) { visto[r[0]] = 1; d.n++; pagosDe(r[16], r[11], r[12]).forEach(function (x) { if (medios.indexOf(x[0]) < 0) medios.push(x[0]); d.m[x[0]] = (d.m[x[0]] || 0) + x[1]; }); }
      d.t += sub; cats[c] = (cats[c] || 0) + sub;
      if (c === 'SEÑA') return;                                                        // la seña es plata, no un producto
      prod[k] = prod[k] || [0, 0]; prod[k][0] += Number(r[8]) || 0; prod[k][1] += sub;
    });
    filas('Gastos').forEach(function (r) { if (Number(r[7]) >= desde && !/^SI/.test(r[6])) D(Number(r[7])).g += Number(r[5]) || 0; });
    var ancho = Math.max(4 + medios.length, 4), out = [], fila = function (a) { a = a.slice(); while (a.length < ancho) a.push(''); out.push(a); };
    fila(['RESUMEN · últimos 31 días · no escribir acá: se rehace en cada cierre']); fila([]);
    fila(['Día', 'Ventas', 'Total'].concat(medios.map(function (m) { return limpio(m); }), ['Gastos']));
    Object.keys(dias).sort().reverse().forEach(function (k) { var d = dias[k]; fila([k.split('-').reverse().join('/'), d.n, d.t].concat(medios.map(function (m) { return d.m[m] || 0; }), [d.g])); });
    fila([]); fila(['Por categoría', 'Total']);
    Object.keys(cats).sort(function (a, b) { return cats[b] - cats[a]; }).forEach(function (c) { fila([limpio(c), cats[c]]); });
    fila([]); fila(['Más vendidos', 'Cantidad', 'Total']);
    Object.keys(prod).sort(function (a, b) { return prod[b][1] - prod[a][1]; }).slice(0, 30).forEach(function (k) { fila([limpio(k), prod[k][0], prod[k][1]]); });
    var ss = planilla(), sh = ss.getSheetByName('Resumen') || ss.insertSheet('Resumen');
    sh.clearContents(); sh.getRange(1, 1, out.length, ancho).setValues(out);
  }

  // ---------- 5. PANEL (solo lectura, con el PIN de dueño de la app de stock) ----------
  function panel(p) {
    soloDueno_(usuarioStock_(p.pin));
    var de = Number(p.desde) || 0, a = Number(p.hasta) || Date.now(), en = function (c) { return function (r) { var t = Number(r[c]); return t >= de && t <= a; }; };
    var ventas = {}, orden = [];
    filas('Ventas').filter(en(15)).forEach(function (r) {
      var v = ventas[r[0]];
      if (!v) { v = ventas[r[0]] = { ts: Number(r[15]), cajero: String(r[3]), n: r[4], total: Number(r[12]) || 0, pagos: pagosDe(r[16], r[11], r[12]), anulada: String(r[13]), factura: String(r[14]), items: [] }; orden.push(v); }
      v.items.push([String(r[6]), String(r[7]), Number(r[8]) || 0, Number(r[10]) || 0, numero(r[17])]);
    });
    return { avisos: revisarCatalogo_(), ventas: orden,
      gastos: filas('Gastos').filter(en(7)).map(function (r) { return { ts: Number(r[7]), cajero: String(r[3]), concepto: String(r[4]), monto: Number(r[5]) || 0, anulado: /^SI/.test(r[6]) }; }),
      cierres: filas('Cierres').filter(en(20)).map(function (r) { return { ts: Number(r[20]), cajero: String(r[4]), ventas: r[5], total: Number(r[6]) || 0, esperado: Number(r[12]) || 0, contado: Number(r[13]) || 0, dif: Number(r[14]) || 0, primera: Number(r[15]) || 0, veces: Number(r[16]) || 0, retiro: Number(r[17]) || 0, queda: Number(r[18]) || 0, obs: String(r[19]), detalle: String(r[10]) }; }),
      pedidos: filas('Pedidos').filter(function (r) { return !/^(Entregado|Cancelado)$/.test(r[9]) || en(13)(r); }).map(datosPedido).filter(Boolean),
      catalogo: filas('Catálogo').filter(function (r) { return String(r[1]).trim(); }).map(function (r) { return { cod: String(r[0]), nombre: String(r[1]), cat: String(r[2]), precio: numero(r[3]), combo: String(r[4]), activo: !no(r[5]), costo: numero(r[6]), prov: String(r[7]) }; }) };
  }

  // ---------- 6. AYUDAS ----------
  function hoja(n) { var sh = planilla().getSheetByName(n); if (!sh) throw new Error('falta la hoja ' + n + ': ejecutá instalarCaja'); return sh; }
  function filas(n) { var sh = hoja(n), u = sh.getLastRow(); return u < 2 ? [] : sh.getRange(2, 1, u - 1, HOJAS[n].length).getValues(); }
  function agregar(n, f) { var sh = hoja(n), u = sh.getLastRow() + 1; if (u + f.length > sh.getMaxRows()) sh.insertRowsAfter(sh.getMaxRows(), f.length + 500); sh.getRange(u, 1, f.length, f[0].length).setValues(f); }
  function buscarId(n, id) { return hoja(n).getRange('A:A').createTextFinder(String(id)).matchEntireCell(true).findAll(); }
  function existe(n, id) { return buscarId(n, id).length > 0; }
  function marcar(n, id, col, v) { buscarId(n, id).forEach(function (c) { hoja(n).getRange(c.getRow(), col).setValue(v); }); }
  function limpio(s, max) { s = String(s == null ? '' : s).slice(0, max || 200); return /^[=+\-@]/.test(s) ? "'" + s : s; }      // nadie puede meter una fórmula desde la caja
  function plata(v) { v = Number(v); return isFinite(v) ? v : 0; }
  function dia(ts) { return Utilities.formatDate(new Date(Number(ts)), ZONA, 'dd/MM/yyyy'); }
  function hora(ts) { return Utilities.formatDate(new Date(Number(ts)), ZONA, 'HH:mm'); }
  function numero(v) {
    if (typeof v === 'number') return v; var s = String(v || '').replace(/[$\s]/g, '');
    if (s.indexOf(',') >= 0) s = s.replace(/\./g, '').replace(',', '.'); else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
    var n = Number(s); return isFinite(n) ? n : 0;
  }

  return { instalar: instalar, atender: atender };
})();
