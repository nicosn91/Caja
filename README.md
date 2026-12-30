# Caja · Lita Pack & 3D

Caja del local. Se abre en `https://nicosn91.github.io/Caja/`; el panel del dueño, en `https://nicosn91.github.io/Caja/panel.html`.

Basada en **DA BOX Simple** de Roman Gervasoni (2026). Licencia de uso para el local, no de reventa: ver `LICENCIA.txt`.

**Este repositorio es público: acá no van claves, PIN, costos ni datos de clientes.**

## Cómo funciona
- Usa el mismo Apps Script que la asistencia y el stock: mismos PIN y misma clave del local. El código del servidor es `apps-script/Caja.gs`.
- Ventas, pedidos, gastos, cierres y precios viven en la planilla «Caja – Lita Pack & 3D» (cuenta admlitapack3d), que crea `instalarCaja`.
- Sin internet sigue vendiendo y manda todo cuando vuelve. Es para **una sola PC** y una sola pestaña.
- Sin conexión cargada, o con `?demo` al final del link, está en modo práctica: PIN 1111 o 2222, y 9999 como dueño. Trae productos de ejemplo.
- No factura.

## Instalar (una vez, con la cuenta admlitapack3d)
1. En el proyecto de Apps Script de la asistencia: **+ → Secuencia de comandos**, nombre `Caja`, y pegar `apps-script/Caja.gs`.
2. En `doPost` de `Code.gs`, justo debajo de `validarClave_(d.clave);`, agregar:
   `if (String(d.accion).indexOf('caja') === 0) return cajaResponder_(d);`
3. Elegir `instalarCaja` y tocar **Ejecutar**.
4. **Implementar → Administrar implementaciones → ✏️ → Versión: Nueva versión**. La dirección no cambia.
5. Cargar los precios en la hoja Catálogo.
6. En la PC del local: abrir la caja → «Ir a Ajustes» → **Guardar y probar** (si ya usa la asistencia, los datos aparecen puestos).

Si algo falla con la asistencia o el stock, en el paso 4 se elige la versión anterior y todo vuelve a como estaba.

## Productos y stock
- Los productos de la app de stock aparecen solos en el Catálogo, sin precio. Mientras no tengan precio, la caja lo pregunta. Para que uno no se venda: Activo = NO (si se borra la fila, vuelve a aparecer).
- Cada venta descuenta de la app de stock y cada anulación devuelve. Si el stock no responde, la venta se guarda igual y se descuenta en el cierre.
- Pestaña **Stock**: se entra con PIN. Los empleados anotan lo que entra, sale o llega de un pedido. Con el PIN de dueño también se cargan productos, precios y costos, y se corrige por conteo. Son los mismos datos que la app de stock, que sigue andando.
- **Bobinas para vender:** se cuentan por unidad acá. ImpreTask queda para lo que se imprime: «Abrir para imprimir» descuenta la bobina y recuerda sumarla allá. Se cambia con `BOBINAS_EN_STOCK` (`negocio.js` y `Caja.gs`).
- Combo: `3x12000`, o varios: `3x12000/10x35000`.

## Control
- Se entra con PIN. Anular pide motivo y PIN, y queda quién lo hizo.
- El empleado no ve totales, medios de cobro ni la diferencia del cierre. Si el primer conteo no coincide, la caja lo avisa una vez, sin decir cuánto. La diferencia, los dos conteos y los motivos están en el panel y en la planilla.
- El panel se abre con el PIN de dueño de la app de stock. No abrirlo en la PC de la caja.

## Al cambiar algo
Subir el número en `VERSION` (`base.js`), en todos los `?v=` de `index.html` y `panel.html`, y en `CACHE` (`sw.js`). Columnas nuevas de la planilla: siempre al final. Publicar primero `Caja.gs` y después la página, con la caja cerrada.
