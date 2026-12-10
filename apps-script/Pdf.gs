/**
 * Pdf.gs — Piezas comunes para los PDF (rol de pago, servicio técnico).
 * Mismo estilo que la nota de venta: franja oscura arriba y franjas grises por sección.
 * El conversor de Google ignora los fondos; por eso se pintan con box-shadow inset.
 */

const PDF_COL = { ORO: '#f5b301', NEGRO: '#1f2024', AZUL: '#0a4fb8', GRIS: '#6b7380', FRANJA: '#ececec', LINEA: '#dcdcdc', ROJO: '#c0262d', VERDE: '#15803d' };

function pdfTd_(bg, estilo, html, extra) {
  return '<td' + (bg ? ' bgcolor="' + bg + '"' : '') + (extra || '') + ' style="' +
    (bg ? 'background-color:' + bg + ';box-shadow:inset 0 0 0 1000px ' + bg + ';' : '') + (estilo || '') + '">' + html + '</td>';
}

function pdfFranja_(titulo) {
  return '<table width="100%" cellspacing="0" cellpadding="0" style="width:100%;border-collapse:collapse;margin-top:16px"><tr>' +
    pdfTd_(PDF_COL.FRANJA, 'padding:6px 8px;font-size:10px;font-weight:bold;letter-spacing:.5px;color:#222', titulo) + '</tr></table>';
}

function pdfFila_(etq, val) {
  return '<tr>' + pdfTd_('', 'padding:4px 8px;width:160px;color:' + PDF_COL.GRIS + ';font-size:10.5px;vertical-align:top', etq) +
    pdfTd_('', 'padding:4px 8px;font-size:11.5px', val) + '</tr>';
}

function pdfDatos_(filas) {
  return '<table width="100%" cellspacing="0" cellpadding="0" style="width:100%;border-collapse:collapse;margin-top:4px">' + filas + '</table>';
}

/** Tabla con encabezado. cols = [{t:'TITULO', w:'80px', a:'right'}], filas = [[celda, celda…]] */
function pdfTabla_(cols, filas) {
  const th = 'padding:6px 8px;font-size:10px;font-weight:bold;color:#222;border-bottom:1px solid #222;';
  const td = 'padding:6px 8px;border-bottom:1px solid ' + PDF_COL.LINEA + ';font-size:11px;';
  return '<table width="100%" cellspacing="0" cellpadding="0" style="width:100%;border-collapse:collapse;margin-top:4px"><tr>' +
    cols.map(function (c) { return pdfTd_('', th + (c.w ? 'width:' + c.w + ';' : '') + 'text-align:' + (c.a || 'left'), c.t); }).join('') + '</tr>' +
    filas.map(function (f) {
      return '<tr>' + f.map(function (x, i) {
        const c = cols[i] || {};
        return pdfTd_(x && x.bg ? x.bg : '', td + 'text-align:' + (c.a || 'left') + ';' + (x && x.estilo ? x.estilo : ''), x && x.html !== undefined ? x.html : x);
      }).join('') + '</tr>';
    }).join('') + '</table>';
}

/** Caja de total (negra con el valor en dorado). */
function pdfTotal_(etiqueta, valor) {
  return '<table width="100%" cellspacing="0" cellpadding="0" style="width:100%;border-collapse:collapse;margin-top:10px"><tr>' +
    pdfTd_('', 'padding:8px', '&nbsp;') +
    pdfTd_(PDF_COL.NEGRO, 'width:150px;padding:9px 10px;color:#ffffff;font-weight:bold;font-size:12px;text-align:right', etiqueta) +
    pdfTd_(PDF_COL.NEGRO, 'width:110px;padding:9px 10px;color:' + PDF_COL.ORO + ';font-weight:bold;font-size:15px;text-align:right;white-space:nowrap', valor) +
    '</tr></table>';
}

/** Documento completo con encabezado del negocio. */
function pdfDocumento_(titulo, numero, fechaTxt, cuerpo, pie) {
  const n = negocioPdf_();
  const logo = logoDataUrl_();
  const contacto = [];
  if (n.whatsapp) contacto.push('WhatsApp: ' + esc_(n.whatsapp));
  if (n.instagram) contacto.push('Instagram: ' + esc_(n.instagram));
  const dir = [n.direccion, n.ciudad].filter(function (x) { return x; }).map(esc_).join(' · ');
  const N = PDF_COL.NEGRO;
  return '<!DOCTYPE html><html><head><meta charset="utf-8"><title>' + esc_(titulo + ' ' + numero) + '</title></head>' +
    '<body style="margin:0;padding:24px 30px;font-family:Arial,Helvetica,sans-serif;font-size:12px;color:#141821">' +
    '<table width="100%" cellspacing="0" cellpadding="0" style="width:100%;border-collapse:collapse"><tr>' +
      (logo ? pdfTd_(N, 'width:96px;padding:12px 4px 12px 14px;vertical-align:middle', '<img src="' + logo + '" width="84" height="84" style="width:84px;height:84px">') : '') +
      pdfTd_(N, 'padding:12px 14px;vertical-align:middle;color:#ffffff',
        '<div style="font-size:20px;font-weight:bold;letter-spacing:1.5px;color:' + PDF_COL.ORO + '">' + esc_(n.nombre) + '</div>' +
        '<div style="font-size:10.5px;color:#d6d9df;margin-top:3px">' + esc_(n.descripcion) + '</div>' +
        '<div style="font-size:10.5px;color:#d6d9df;margin-top:3px">' + contacto.join(' · ') + '</div>' +
        (dir ? '<div style="font-size:10.5px;color:#d6d9df;margin-top:3px">' + dir + '</div>' : '')) +
      pdfTd_(N, 'width:170px;padding:12px 14px;vertical-align:middle;text-align:right;color:#ffffff',
        '<div style="font-size:11px;font-weight:bold;letter-spacing:1px;color:' + PDF_COL.ORO + '">' + esc_(titulo) + '</div>' +
        '<div style="font-size:20px;font-weight:bold;color:#ffffff;margin-top:2px">' + esc_(numero) + '</div>' +
        '<div style="font-size:10.5px;color:#d6d9df;margin-top:3px">' + esc_(fechaTxt) + '</div>') +
    '</tr><tr>' + pdfTd_(PDF_COL.AZUL, 'height:3px;font-size:1px;line-height:1px', '&nbsp;', ' colspan="' + (logo ? 3 : 2) + '"') + '</tr></table>' +
    cuerpo +
    '<div style="margin-top:22px;border-top:1px solid ' + PDF_COL.LINEA + ';padding-top:6px;font-size:9px;font-style:italic;color:#9a9a9a">' +
      esc_(pie || ('Documento generado por el sistema de ' + n.nombre)) + '</div>' +
    '</body></html>';
}

function pdfCrear_(html, partes, nombre) {
  const blob = Utilities.newBlob(html, 'text/html', 'doc.html').getAs('application/pdf');
  return guardarBlob_(blob, partes, String(nombre).replace(/[\\/:*?"<>|]/g, '') + '.pdf');
}

/** "dd/MM/yyyy HH:mm" desde ISO local. */
function fechaTxt_(iso, conHora) {
  const k = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2}))?/);
  if (!k) return String(iso || '');
  return k[3] + '/' + k[2] + '/' + k[1] + (conHora && k[4] ? ' ' + k[4] + ':' + k[5] : '');
}
