/**
 * Ventas.gs — Nota de venta: guardar, descontar stock, PDF en Drive,
 * registro de notas y reenvío.
 */

const METODOS_PAGO = ['Efectivo', 'Transferencia'];

/** Numero siempre como texto de 6 dígitos ("000001"), aunque la hoja lo guarde como número. */
function numVenta_(x) {
  const s = String(x == null ? '' : x).replace(/^'/, '').trim();
  return /^\d+$/.test(s) ? ('000000' + s).slice(-Math.max(6, s.length)) : s;
}

function ventaPublica_(v) {
  return {
    Numero: numVenta_(v.Numero), Fecha: v.Fecha, ClienteId: v.ClienteId || '', Cliente: v.Cliente || 'Consumidor final',
    WhatsApp: waLocal_(v.WhatsApp), CedulaRuc: String(v.CedulaRuc || ''), Total: num_(v.Total),
    Recibido: num_(v.Recibido), Vuelto: num_(v.Vuelto), Metodo: v.Metodo, PdfId: v.PdfId || '',
    PdfUrl: v.PdfUrl || '', Usuario: v.Usuario || '', Estado: v.Estado || 'Emitida'
  };
}

function detallePublico_(d) {
  return {
    Numero: numVenta_(d.Numero), Codigo: String(d.Codigo), Producto: d.Producto, Unidad: d.Unidad,
    Cantidad: num_(d.Cantidad), Precio: num_(d.Precio), Total: num_(d.Total)
  };
}

function buscarVenta_(numero) {
  const n = numVenta_(numero);
  return leerTabla_('Ventas').filter(function (v) { return numVenta_(v.Numero) === n; })[0] || null;
}

function detalleVenta_(numero) {
  const n = numVenta_(numero);
  return leerTabla_('VentaDetalle').filter(function (d) { return numVenta_(d.Numero) === n; });
}

/**
 * Crear nota de venta.
 * d = { items:[{codigo, cantidad, precio}], metodo, recibido,
 *       cliente:{ id, nombre, whatsapp, cedulaRuc } }
 */
function ventaCrear_(d, u) {
  // Agrupa líneas repetidas del mismo producto (mismo precio)
  const lineas = [];
  (d.items || []).forEach(function (it) {
    const codigo = String(it.codigo || '').trim().toUpperCase();
    const cant = redondear_(it.cantidad, 3);
    const precio = redondear_(it.precio, 2);
    if (!codigo) return;
    if (!(cant > 0)) throw new Error('Cantidad no válida para ' + codigo + '.');
    if (precio < 0) throw new Error('Precio no válido para ' + codigo + '.');
    const ex = lineas.filter(function (l) { return l.codigo === codigo && l.precio === precio; })[0];
    if (ex) ex.cantidad = redondear_(ex.cantidad + cant, 3);
    else lineas.push({ codigo: codigo, cantidad: cant, precio: precio });
  });
  if (!lineas.length) throw new Error('Agrega al menos un producto.');
  const metodo = METODOS_PAGO.indexOf(d.metodo) >= 0 ? d.metodo : null;
  if (!metodo) throw new Error('Elige el método de pago.');

  const res = conLock_(function () {
    // 1) Validar todo ANTES de tocar el stock
    const productos = leerTabla_('Productos');
    const usado = {};
    const det = lineas.map(function (l) {
      const p = productos.filter(function (x) {
        return String(x.Codigo).toUpperCase() === l.codigo && bool_(x.Activo, true);
      })[0];
      if (!p) throw new Error('Producto no encontrado: ' + l.codigo);
      usado[l.codigo] = redondear_((usado[l.codigo] || 0) + l.cantidad, 3);
      if (num_(p.Stock) < usado[l.codigo]) {
        throw new Error('Stock insuficiente de "' + p.Nombre + '". Disponible: ' +
          cantidad_(p.Stock) + ' ' + abrevUnidad_(p.Unidad) + '.');
      }
      return { p: p, cantidad: l.cantidad, precio: l.precio, total: redondear_(l.cantidad * l.precio, 2) };
    });
    const total = redondear_(det.reduce(function (s, x) { return s + x.total; }, 0), 2);
    let recibido = metodo === 'Efectivo' ? redondear_(d.recibido, 2) : total;
    if (metodo === 'Efectivo' && !recibido) recibido = total;
    if (recibido < total) throw new Error('El monto recibido (' + dinero_(recibido) + ') es menor al total (' + dinero_(total) + ').');
    const vuelto = redondear_(recibido - total, 2);

    // 2) Cliente (crea o actualiza)
    const cliente = clienteDesdeVenta_(d.cliente);

    // 3) Número correlativo
    const numero = siguienteCorrelativo_('CORRELATIVO_VENTA', 6);
    const fecha = new Date();

    // 4) Descontar stock + detalle
    const alertas = [], prodsAct = [], detalle = [];
    det.forEach(function (x) {
      const r = moverStock_({
        p: x.p, codigo: x.p.Codigo, tipo: 'Venta', cantidad: x.cantidad,
        referencia: 'Nota ' + numero, usuario: u.nombre
      });
      prodsAct.push(r.producto);
      if (r.alerta) alertas.push(r.alerta);
      const fila = {
        Numero: numero, Codigo: x.p.Codigo, Producto: x.p.Nombre, Unidad: x.p.Unidad,
        Cantidad: x.cantidad, Precio: x.precio, Costo: num_(x.p.Costo), Total: x.total
      };
      agregarFila_('VentaDetalle', fila);
      detalle.push(detallePublico_(fila));
    });

    // 5) Cabecera
    const venta = {
      Numero: numero, Fecha: fecha, ClienteId: cliente.Id, Cliente: cliente.Nombre, WhatsApp: cliente.WhatsApp,
      CedulaRuc: cliente.CedulaRuc, Total: total, Recibido: recibido, Vuelto: vuelto, Metodo: metodo,
      PdfId: '', PdfUrl: '', Usuario: u.nombre, Estado: 'Emitida'
    };
    agregarFila_('Ventas', venta);
    venta.Fecha = fechaIso_(fecha);
    return { venta: venta, detalle: detalle, productos: prodsAct, alertas: alertas, fecha: fecha };
  });

  // 6) PDF (fuera del bloqueo: puede tardar unos segundos)
  let pdfError = '';
  try {
    const f = generarPdfVenta_(res.venta, res.detalle, res.fecha);
    res.venta.PdfId = f.id; res.venta.PdfUrl = f.url;
  } catch (e) {
    console.error('PDF venta ' + res.venta.Numero + ': ' + e);
    pdfError = 'La venta se guardó, pero no se pudo crear el PDF: ' + (e.message || e);
  }
  return {
    venta: ventaPublica_(res.venta), detalle: res.detalle, productos: res.productos,
    alertas: res.alertas, pdfError: pdfError
  };
}

/** Datos del negocio para la plantilla. */
function negocioPdf_() {
  return {
    nombre: cfg_('NEGOCIO_NOMBRE', 'TERMOELECTRIC'), descripcion: cfg_('NEGOCIO_DESCRIPCION', ''),
    whatsapp: cfg_('NEGOCIO_WHATSAPP', ''), instagram: cfg_('NEGOCIO_INSTAGRAM', ''),
    direccion: cfg_('NEGOCIO_DIRECCION', ''), ciudad: cfg_('NEGOCIO_CIUDAD', ''),
    ruc: cfg_('NEGOCIO_RUC', ''), pie: cfg_('NOTA_PIE', '')
  };
}

/** Genera el PDF, lo guarda en Drive (Notas de venta/AÑO/MES) y anota el link en la hoja. */
function generarPdfVenta_(venta, detalle, fecha) {
  const v = ventaPublica_(venta);
  const html = notaVentaHtml_(v, detalle, negocioPdf_(), logoDataUrl_());
  const nombre = 'Nota de venta ' + v.Numero + ' - ' + String(v.Cliente).replace(/[\\/:*?"<>|]/g, '') + '.pdf';
  const blob = Utilities.newBlob(html, 'text/html', 'nota.html').getAs('application/pdf');
  const f = guardarBlob_(blob, rutaPorFecha_('Notas de venta', fecha || new Date()), nombre);
  conLock_(function () {
    const fila = buscarVenta_(v.Numero);
    if (fila) actualizarFila_('Ventas', fila._row, { PdfId: f.id, PdfUrl: f.url });
  });
  return f;
}

/* ---------------- Registro de notas ---------------- */

/**
 * d = { q, desde:'yyyy-MM-dd', hasta:'yyyy-MM-dd', clienteId, limite }
 */
function ventasList_(d) {
  const q = norm_(d.q);
  const desde = String(d.desde || ''), hasta = String(d.hasta || '');
  const lista = leerTabla_('Ventas').filter(function (v) {
    const dia = String(v.Fecha).slice(0, 10);
    if (desde && dia < desde) return false;
    if (hasta && dia > hasta) return false;
    if (d.clienteId && String(v.ClienteId) !== String(d.clienteId)) return false;
    if (q) {
      const h = norm_([numVenta_(v.Numero), v.Cliente, v.WhatsApp, v.CedulaRuc].join(' '));
      return q.split(/\s+/).every(function (t) { return h.indexOf(t) >= 0; });
    }
    return true;
  }).sort(function (a, b) { return String(b.Fecha).localeCompare(String(a.Fecha)); });

  const validas = lista.filter(function (v) { return v.Estado !== 'Anulada'; });
  return {
    cantidad: validas.length,
    total: redondear_(validas.reduce(function (s, v) { return s + num_(v.Total); }, 0), 2),
    items: lista.slice(0, Number(d.limite) || 300).map(ventaPublica_)
  };
}

function ventaGet_(d) {
  const v = buscarVenta_(d.numero);
  if (!v) throw new Error('No existe la nota ' + d.numero + '.');
  return { venta: ventaPublica_(v), detalle: detalleVenta_(d.numero).map(detallePublico_) };
}

/** Vuelve a generar el PDF (si falló o se borró). */
function ventaPdf_(d) {
  const v = buscarVenta_(d.numero);
  if (!v) throw new Error('No existe la nota ' + d.numero + '.');
  const det = detalleVenta_(d.numero).map(detallePublico_);
  const fecha = new Date(String(v.Fecha));
  const f = generarPdfVenta_(v, det, isNaN(fecha) ? new Date() : fecha);
  return { PdfId: f.id, PdfUrl: f.url };
}

/** Totales de hoy y del mes (para Inicio). */
function ventasResumen_() {
  const hoy = Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd');
  const mes = hoy.slice(0, 7);
  const r = { hoy: { total: 0, cantidad: 0 }, mes: { total: 0, cantidad: 0 } };
  leerTabla_('Ventas').forEach(function (v) {
    if (v.Estado === 'Anulada') return;
    const f = String(v.Fecha);
    if (f.slice(0, 7) === mes) { r.mes.total += num_(v.Total); r.mes.cantidad++; }
    if (f.slice(0, 10) === hoy) { r.hoy.total += num_(v.Total); r.hoy.cantidad++; }
  });
  r.hoy.total = redondear_(r.hoy.total, 2); r.mes.total = redondear_(r.mes.total, 2);
  return r;
}

/* ---------------- Logo para los PDF ---------------- */

/** Devuelve el logo como dataURL (guardado en Drive, con caché de 6 h). */
function logoDataUrl_() {
  const cache = CacheService.getScriptCache();
  const c = cache.get('logo_b64');
  if (c) return c;
  const id = cfg_('LOGO_ID', '');
  if (!id) return '';
  try {
    const blob = DriveApp.getFileById(id).getBlob();
    const url = 'data:' + blob.getContentType() + ';base64,' + Utilities.base64Encode(blob.getBytes());
    if (url.length < 95000) cache.put('logo_b64', url, 21600);
    return url;
  } catch (e) {
    console.warn('Logo: ' + e);
    return '';
  }
}

/** Guarda el logo que envía la app (assets/logo-web.jpg) en Drive. Solo admin. */
function configLogo_(d) {
  if (!d.base64) throw new Error('Falta la imagen.');
  const f = guardarBase64_(d.base64, ['Sistema'], 'logo-termoelectric.jpg');
  cfgSet_('LOGO_ID', f.id);
  CacheService.getScriptCache().remove('logo_b64');
  return { LOGO_ID: f.id };
}
