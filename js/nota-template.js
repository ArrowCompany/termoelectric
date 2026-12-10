/* COPIA de apps-script/NotaVenta.gs — usada solo para la vista previa del modo demo. No editar aquí. */
/**
 * NotaVenta.gs — Plantilla HTML de la nota de venta (se convierte a PDF).
 *
 * Esta función es autosuficiente (no usa otras funciones del proyecto) y
 * hay una copia idéntica en js/nota-template.js para la vista previa del
 * modo demo. Si cambias el diseño aquí, copia el archivo allá también.
 *
 * v:     { Numero, Fecha 'yyyy-MM-ddTHH:mm:ss', Cliente, WhatsApp, CedulaRuc,
 *          Subtotal, Descuento, Total, Recibido, Vuelto, Metodo, Pagado, Saldo,
 *          Entrega, Banco, NumTransferencia, Usuario }
 * items: [{ Codigo, Producto, Unidad, Cantidad, Precio, Total }]
 * n:     { nombre, descripcion, whatsapp, instagram, direccion, ciudad, ruc, pie }
 * logo:  dataURL de la imagen ('' = sin logo)
 */
function notaVentaHtml_(v, items, n, logo) {
  function e(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function r(x, d) { var f = Math.pow(10, d); return Math.round((Number(x) || 0) * f) / f; }
  function m(x) {
    var val = r(x, 2), p = Math.abs(val).toFixed(2).split('.');
    return (val < 0 ? '-' : '') + '$' + p[0].replace(/\B(?=(\d{3})+(?!\d))/g, '.') + ',' + p[1];
  }
  function q(x) { return String(r(x, 3)).replace('.', ','); }
  function u(x) { return { unidad: 'u', libra: 'lb', metro: 'm' }[x] || x || ''; }
  function f(s) {
    var k = String(s || '').match(/^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})/);
    return k ? k[3] + '/' + k[2] + '/' + k[1] + ' ' + k[4] + ':' + k[5] : String(s || '');
  }

  // Colores. El conversor HTML→PDF de Google IGNORA todo fondo (background, bgcolor).
  // Lo que sí pinta es una sombra interior: box-shadow:inset 0 0 0 1000px COLOR. Así se hacen
  // la franja oscura, las franjas grises y el cuadro del total (bgcolor queda para la vista previa).
  var ORO = '#f5b301', NEGRO = '#1f2024', AZUL = '#0a4fb8', GRIS = '#6b7380', FRANJA = '#ececec', LINEA = '#dcdcdc';
  function td(bg, estilo, html, extra) {
    return '<td' + (bg ? ' bgcolor="' + bg + '"' : '') + (extra || '') + ' style="' + (bg ? 'background-color:' + bg + ';box-shadow:inset 0 0 0 1000px ' + bg + ';' : '') + (estilo || '') + '">' + html + '</td>';
  }
  function franja(titulo) {   // franja gris de sección, como en el reporte de referencia
    return '<table width="100%" cellspacing="0" cellpadding="0" style="width:100%;border-collapse:collapse;margin-top:18px"><tr>' +
      td(FRANJA, 'padding:6px 8px;font-size:10px;font-weight:bold;letter-spacing:.5px;color:#222', titulo) + '</tr></table>';
  }
  function fila(etq, val) {
    return '<tr>' + td('', 'padding:4px 8px;width:150px;color:' + GRIS + ';font-size:10.5px', etq) +
      td('', 'padding:4px 8px;font-size:11.5px', val) + '</tr>';
  }
  function datos(filas) {
    return '<table width="100%" cellspacing="0" cellpadding="0" style="width:100%;border-collapse:collapse;margin-top:4px">' + filas + '</table>';
  }

  var contacto = [];
  if (n.whatsapp) contacto.push('WhatsApp: ' + e(n.whatsapp));
  if (n.instagram) contacto.push('Instagram: ' + e(n.instagram));
  var dir = [n.direccion, n.ciudad].filter(function (x) { return x; }).map(e).join(' · ');

  var celda = 'padding:7px 8px;border-bottom:1px solid ' + LINEA + ';font-size:11.5px;';
  var filas = items.map(function (it) {
    return '<tr>' +
      td('', celda + 'text-align:center;white-space:nowrap', q(it.Cantidad) + ' ' + e(u(it.Unidad))) +
      td('', celda, e(it.Producto) + '<br><span style="color:' + GRIS + ';font-size:9.5px">' + e(it.Codigo) + '</span>') +
      td('', celda + 'text-align:right;white-space:nowrap', m(it.Precio)) +
      td('', celda + 'text-align:right;white-space:nowrap', '<b>' + m(it.Total) + '</b>') + '</tr>';
  }).join('');
  var th = 'padding:6px 8px;font-size:10px;font-weight:bold;color:#222;';

  var efectivo = v.Metodo === 'Efectivo';
  var total = Number(v.Total) || 0, desc = Number(v.Descuento) || 0;
  var subtotal = v.Subtotal === undefined || v.Subtotal === '' ? total + desc : Number(v.Subtotal) || 0;
  var saldo = Number(v.Saldo) || 0;
  var pagado = v.Pagado === undefined || v.Pagado === '' ? total - saldo : Number(v.Pagado) || 0;
  var conSaldo = saldo > 0.004;
  var pendienteEntrega = v.Entrega === 'Pendiente';
  var ROJO = '#c0262d';
  var pago = fila('Forma de pago', '<b>' + e(v.Metodo) + '</b>') +
    (v.Metodo === 'Transferencia' && v.Banco ? fila('Banco', e(v.Banco)) : '') +
    (v.Metodo === 'Transferencia' && v.NumTransferencia ? fila('N° de transferencia', e(v.NumTransferencia)) : '') +
    (efectivo && !conSaldo && pagado >= total ? fila('Recibido', m(v.Recibido)) + fila('Vuelto', m(v.Vuelto)) : '') +
    (conSaldo || pagado < total ? fila('Abonado', '<b>' + m(pagado) + '</b>') +
      fila('Saldo pendiente', '<b style="color:' + ROJO + '">' + m(saldo) + '</b>') : fila('Estado de pago', '<b>Pagado</b>')) +
    fila('Entrega', pendienteEntrega ? '<b style="color:' + ROJO + '">Pendiente de entrega</b>' : '<b>Entregado</b>') +
    fila('Atendido por', e(v.Usuario || ''));
  var filaSub = function (etq, val, color) {
    return '<tr>' + td('', 'padding:5px 8px', '&nbsp;', ' colspan="2"') +
      td('', 'padding:5px 8px;text-align:right;font-size:11px;color:' + GRIS, etq) +
      td('', 'padding:5px 8px;text-align:right;font-size:11.5px;white-space:nowrap' + (color ? ';color:' + color : ''), val) + '</tr>';
  };

  return '<!DOCTYPE html><html><head><meta charset="utf-8"><title>Nota de venta ' + e(v.Numero) + '</title></head>' +
  '<body style="margin:0;padding:24px 30px;font-family:Arial,Helvetica,sans-serif;font-size:12px;color:#141821">' +

  // Encabezado: franja oscura
  '<table width="100%" cellspacing="0" cellpadding="0" style="width:100%;border-collapse:collapse"><tr>' +
    (logo ? td(NEGRO, 'width:96px;padding:12px 4px 12px 14px;vertical-align:middle', '<img src="' + logo + '" width="84" height="84" style="width:84px;height:84px">') : '') +
    td(NEGRO, 'padding:12px 14px;vertical-align:middle;color:#ffffff',
      '<div style="font-size:20px;font-weight:bold;letter-spacing:1.5px;color:' + ORO + '">' + e(n.nombre) + '</div>' +
      '<div style="font-size:10.5px;color:#d6d9df;margin-top:3px">' + e(n.descripcion) + '</div>' +
      (n.ruc ? '<div style="font-size:10.5px;color:#d6d9df;margin-top:3px">RUC: ' + e(n.ruc) + '</div>' : '') +
      '<div style="font-size:10.5px;color:#d6d9df;margin-top:3px">' + contacto.join(' · ') + '</div>' +
      (dir ? '<div style="font-size:10.5px;color:#d6d9df;margin-top:3px">' + dir + '</div>' : '')) +
    td(NEGRO, 'width:150px;padding:12px 14px;vertical-align:middle;text-align:right;color:#ffffff',
      '<div style="font-size:11px;font-weight:bold;letter-spacing:1px;color:' + ORO + '">NOTA DE VENTA</div>' +
      '<div style="font-size:22px;font-weight:bold;color:#ffffff;margin-top:2px">N° ' + e(v.Numero) + '</div>' +
      '<div style="font-size:10.5px;color:#d6d9df;margin-top:3px">' + f(v.Fecha) + '</div>') +
  '</tr><tr>' + td(AZUL, 'height:3px;font-size:1px;line-height:1px', '&nbsp;', ' colspan="' + (logo ? 3 : 2) + '"') + '</tr></table>' +

  franja('INFORMACIÓN DEL CLIENTE') +
  datos(fila('Cliente', '<b>' + e(v.Cliente || 'Consumidor final') + '</b>') +
        fila('Cédula / RUC', e(v.CedulaRuc || '—')) +
        fila('WhatsApp', e(v.WhatsApp || '—'))) +

  franja('DETALLE DE PRODUCTOS') +
  '<table width="100%" cellspacing="0" cellpadding="0" style="width:100%;border-collapse:collapse;margin-top:4px"><tr>' +
    td('', th + 'width:70px;text-align:center;border-bottom:1px solid #222', 'CANT.') +
    td('', th + 'border-bottom:1px solid #222', 'DESCRIPCIÓN') +
    td('', th + 'width:85px;text-align:right;border-bottom:1px solid #222', 'P. UNIT.') +
    td('', th + 'width:85px;text-align:right;border-bottom:1px solid #222', 'TOTAL') + '</tr>' +
    filas +
    (desc > 0 ? filaSub('Subtotal', m(subtotal)) + filaSub('Descuento', '− ' + m(desc), ROJO) : '') +
    '<tr>' + td('', 'padding:10px 8px', '&nbsp;', ' colspan="2"') +
      td(NEGRO, 'padding:9px 8px;color:#ffffff;font-weight:bold;font-size:12px;text-align:right', 'TOTAL') +
      td(NEGRO, 'padding:9px 8px;color:' + ORO + ';font-weight:bold;font-size:15px;text-align:right;white-space:nowrap', m(v.Total)) + '</tr>' +
  '</table>' +

  franja('PAGO Y ENTREGA') +
  datos(pago) +
  (conSaldo ? '<table width="100%" cellspacing="0" cellpadding="0" style="width:100%;border-collapse:collapse;margin-top:12px"><tr>' +
    td(ROJO, 'padding:9px 12px;color:#ffffff;font-weight:bold;font-size:12px', 'SALDO PENDIENTE') +
    td(ROJO, 'padding:9px 12px;color:#ffffff;font-weight:bold;font-size:15px;text-align:right;white-space:nowrap', m(saldo)) +
    '</tr></table>' : '') +

  (n.pie ? '<div style="margin-top:22px;font-size:10.5px;color:' + GRIS + '">' + e(n.pie) + '</div>' : '') +
  '<div style="margin-top:18px;text-align:center;font-size:12.5px;font-weight:bold;color:' + AZUL + '">¡Gracias por su compra!</div>' +
  '<div style="margin-top:22px;border-top:1px solid ' + LINEA + ';padding-top:6px;font-size:9px;font-style:italic;color:#9a9a9a">Nota de venta generada por el sistema de ' + e(n.nombre) + '</div>' +
  '</body></html>';
}
