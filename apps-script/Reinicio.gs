/**
 * Reinicio.gs — Deja el sistema en cero para empezar a trabajar de verdad.
 *
 * Borra todos los registros de dinero y de actividad (ventas, abonos, compras,
 * gastos, diezmos, pedidos, técnico, marcas, permisos y roles de pago),
 * pone el stock de todos los productos en 0 y reinicia la numeración.
 *
 * Se quedan: productos (con sus precios), clientes, proveedores, empleados,
 * clientes y equipos del técnico, usuarios y la configuración.
 * Las fotos y PDF guardados en Drive no se tocan.
 */

const REINICIO_HOJAS = [
  'Ventas', 'VentaDetalle', 'Abonos',
  'Compras', 'Gastos', 'Diezmos', 'Pedidos',
  'Movimientos', 'Alertas',
  'Visitas', 'VisitaRepuestos', 'TecnicoMovs', 'AgendaTec',
  'Marcas', 'Excepciones', 'RolesPago'
];

const REINICIO_CORRELATIVOS = ['CORRELATIVO_VENTA', 'CORRELATIVO_COMPRA', 'CORRELATIVO_PEDIDO', 'CORRELATIVO_SERVICIO'];

/** Cuántos registros se borrarían (para mostrar antes de confirmar). */
function reinicioResumen_() {
  const hojas = {};
  let total = 0;
  REINICIO_HOJAS.forEach(function (n) {
    const c = Math.max(0, hoja_(n).getLastRow() - 1);
    hojas[n] = c;
    total += c;
  });
  const conStock = leerTabla_('Productos').filter(function (p) { return num_(p.Stock) !== 0; }).length;
  return { hojas: hojas, total: total, productosConStock: conStock };
}

function reinicioEjecutar_(d, u) {
  if (!d || String(d.confirmar || '').trim().toUpperCase() !== 'BORRAR') {
    throw new Error('Escribe BORRAR para confirmar.');
  }
  return conLock_(function () {
    const borrados = {};
    REINICIO_HOJAS.forEach(function (n) {
      const sh = hoja_(n);
      const filas = sh.getLastRow() - 1;
      borrados[n] = Math.max(0, filas);
      if (filas < 1) return;
      // Sheets no deja borrar todas las filas sin congelar: dejar una vacía de reserva
      if (sh.getMaxRows() - filas <= sh.getFrozenRows()) sh.insertRowsAfter(sh.getMaxRows(), 1);
      sh.deleteRows(2, filas);
    });

    // Stock en 0 (y sin avisos de stock bajo acumulados)
    const sh = hoja_('Productos');
    const ult = sh.getLastRow();
    let productos = 0;
    if (ult > 1) {
      const h = encabezados_('Productos');
      const cStock = h.indexOf('Stock') + 1;
      const cAlerta = h.indexOf('AlertaEnviada') + 1;
      const n = ult - 1;
      sh.getRange(2, cStock, n, 1).setValues(Array.from({ length: n }, function () { return [0]; }));
      if (cAlerta > 0) sh.getRange(2, cAlerta, n, 1).setValues(Array.from({ length: n }, function () { return [true]; }));
      productos = n;
    }

    __cfg = null;
    REINICIO_CORRELATIVOS.forEach(function (k) { cfgSet_(k, 0); });

    // Deja constancia en la campana de quién lo hizo
    agregarFila_('Alertas', {
      Id: id_('A'), Fecha: new Date(), Tipo: 'Sistema', Codigo: '',
      Mensaje: 'Datos reiniciados en cero por ' + (u && u.nombre ? u.nombre : 'admin') + '.',
      Leida: false, CorreoEnviado: true
    });

    let total = 0;
    Object.keys(borrados).forEach(function (k) { total += borrados[k]; });
    return { borrados: borrados, total: total, productos: productos };
  });
}
