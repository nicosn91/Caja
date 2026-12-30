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

/* Filamento: el stock se lleva en ImpreTask (por gramos), no acá. Al vender una bobina la caja recuerda descontarla ahí. */
const CAT_FILAMENTO = "FILAMENTO";

const BILLETES = [20000, 10000, 2000, 1000, 500, 200, 100];   // para contar en el cierre

/* Productos de muestra: solo se ven en MODO PRÁCTICA (sin planilla conectada) */
const MUESTRA = [
  { cod: "1001", nombre: "Vaso plástico 180 cc x 100", cat: "VASOS", precio: 4500, combo: "3x12000", stock: 20 },
  { cod: "1002", nombre: "Vaso térmico 240 cc x 25",   cat: "VASOS", precio: 3200, combo: "" },
  { cod: "1010", nombre: "Bandeja plástica 105 x 100", cat: "BANDEJAS", precio: 8900, combo: "" },
  { cod: "1020", nombre: "Servilletas 30x30 x 100",    cat: "SERVILLETAS", precio: 2100, combo: "" },
  { cod: "1030", nombre: "Bolsa camiseta 40x50 x 100", cat: "BOLSAS", precio: 5600, combo: "" },
  { cod: "3001", nombre: "Llavero impreso 3D",         cat: "IMPRESIÓN 3D", precio: 2500, combo: "", stock: 4 },
  { cod: "FIL-1", nombre: "PLA+ negro · bobina 1 kg", cat: "FILAMENTO", precio: 20000, combo: "" },
];
