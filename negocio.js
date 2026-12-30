/* =====================================================================
   DA BOX SIMPLE · negocio.js · LO DE TU LOCAL
   Es el archivo que más se toca. Los productos y precios NO van acá: van en la planilla.
   ⚠️ Este archivo es público: nunca pongas claves, costos ni datos de clientes.
   ===================================================================== */
"use strict";
const NEGOCIO = {
  nombre: "Lita Pack & 3D",                 // sale arriba en la caja y en el ticket
  rubro: "Descartables · Impresión 3D",
  direccion: "Av. Falcón 282, San Nicolás", // vacío = no sale en el ticket
  whatsapp: "",
  instagram: "",
  pieTicket: "¡Gracias por tu compra!",
};

/* Medios de cobro. El primero tiene que ser siempre el efectivo (k:"efectivo"): es el que se cuenta en el cierre.
   tecla = letra para elegirlo mientras se cobra. */
const MEDIOS = [
  { k: "efectivo", nombre: "Efectivo",      tecla: "E" },
  { k: "posnet",   nombre: "Posnet / QR",   tecla: "P" },
  { k: "transf",   nombre: "Transferencia", tecla: "T" },
];

/* Botones de precio abierto (Alt+1, Alt+2…): para lo que no está en el catálogo.
   detalle: true = obliga a escribir qué es. */
const BOTONES = [
  { nombre: "Descartables",  emoji: "🥤", cat: "DESCARTABLES",  detalle: false },
  { nombre: "Impresión 3D",  emoji: "🖨️", cat: "IMPRESIÓN 3D",  detalle: true },
  { nombre: "Varios",        emoji: "📦", cat: "VARIOS",        detalle: false },
];

/* Bobinas para vender: true = se descuentan por unidad en el stock de la caja, y ImpreTask queda solo para lo que se imprime.
   false = la caja no las cuenta y recuerda descontarlas en ImpreTask. Si se cambia, cambiar también BOBINAS_EN_STOCK en Caja.gs. */
const BOBINAS_EN_STOCK = true;
const CAT_FILAMENTO = "FILAMENTO";

const BILLETES = [20000, 10000, 2000, 1000, 500, 200, 100];   // para contar en el cierre
