/**
 * Inventario.gs — Productos, movimientos de stock y alertas de stock mínimo.
 *
 * moverStock_() es la ÚNICA función que cambia el stock. Las ventas (fase 2),
 * compras (fase 3) y visitas técnicas (fase 5) la usarán, así todo queda
 * registrado en Movimientos y siempre se revisa la alerta de stock mínimo.
 */

const CATEGORIAS = ['Aires', 'Refrigeradoras', 'Lavadoras', 'Cocinas', 'Microondas', 'Gases', 'Otros'];
const UNIDADES = ['unidad', 'libra', 'metro'];
const PREFIJOS = { Aires: 'AIR', Refrigeradoras: 'REF', Lavadoras: 'LAV', Cocinas: 'COC', Microondas: 'MIC', Gases: 'GAS', Otros: 'OTR' };
const TIPOS_ENTRADA = ['Entrada', 'Compra', 'Devolución'];

/* ---------------- Productos ---------------- */

function prodPublico_(p) {
  return {
    Codigo: String(p.Codigo), Nombre: p.Nombre, Categoria: p.Categoria, Marca: p.Marca || '',
    Unidad: p.Unidad, Stock: num_(p.Stock), StockMin: num_(p.StockMin),
    Costo: num_(p.Costo), Precio: num_(p.Precio), Ubicacion: p.Ubicacion || '',
    FotoId: p.FotoId || '', FotoUrl: p.FotoUrl || '', Actualizado: p.Actualizado
  };
}

function buscarProducto_(codigo) {
  const c = String(codigo || '').trim().toUpperCase();
  if (!c) return null;
  return leerTabla_('Productos').filter(function (p) {
    return String(p.Codigo).trim().toUpperCase() === c;
  })[0] || null;
}

function productosList_(d, u) {
  const tecnico = u && u.rol === 'tecnico';
  return leerTabla_('Productos')
    .filter(function (p) { return bool_(p.Activo, true); })
    .map(function (p) {
      const o = prodPublico_(p);
      if (tecnico) { delete o.Costo; } // el técnico solo ve lo necesario para usar repuestos
      return o;
    });
}

function generarCodigo_(categoria) {
  const pref = PREFIJOS[categoria] || 'OTR';
  let max = 0;
  leerTabla_('Productos').forEach(function (p) {
    const m = String(p.Codigo).match(new RegExp('^' + pref + '-(\\d+)$'));
    if (m) max = Math.max(max, Number(m[1]));
  });
  return pref + '-' + ('0000' + (max + 1)).slice(-4);
}

/**
 * Crear o editar producto.
 * d.editar = true para editar (el código no cambia).
 * d.Stock solo se usa al crear (stock inicial → movimiento de Entrada).
 * d.FotoBase64 opcional; d.QuitarFoto para borrar la foto.
 */
function productoSave_(d, u) {
  return conLock_(function () {
    const nombre = String(d.Nombre || '').trim();
    if (!nombre) throw new Error('El nombre es obligatorio.');
    const categoria = CATEGORIAS.indexOf(d.Categoria) >= 0 ? d.Categoria : 'Otros';
    const unidad = UNIDADES.indexOf(d.Unidad) >= 0 ? d.Unidad : 'unidad';
    const stockMin = (d.StockMin === '' || d.StockMin == null) ? num_(cfg_('STOCK_MIN_DEFECTO', 3)) : num_(d.StockMin);
    const costo = redondear_(d.Costo, 4);
    const precio = redondear_(d.Precio, 2);
    if (stockMin < 0 || costo < 0 || precio < 0) throw new Error('Los valores no pueden ser negativos.');

    let existente = null;
    let codigo = String(d.Codigo || '').trim().toUpperCase();
    if (d.editar) {
      existente = buscarProducto_(codigo);
      if (!existente) throw new Error('Producto no encontrado.');
    } else {
      if (!codigo) codigo = generarCodigo_(categoria);
      if (!/^[A-Z0-9._-]{2,30}$/.test(codigo)) throw new Error('Código no válido (solo letras, números y guiones).');
      const ya = buscarProducto_(codigo);
      if (ya) throw new Error(bool_(ya.Activo, true)
        ? 'Ya existe un producto con el código ' + codigo + '.'
        : 'El código ' + codigo + ' es de "' + ya.Nombre + '", que está en Ajustes → Inventario borrado. Restáuralo o usa otro código.');
    }

    const datos = {
      Codigo: codigo, Nombre: nombre, Categoria: categoria, Marca: String(d.Marca || '').trim(),
      Unidad: unidad, StockMin: stockMin, Costo: costo, Precio: precio,
      Ubicacion: String(d.Ubicacion || '').trim(), Actualizado: new Date()
    };
    if (d.FotoBase64) {
      const f = guardarBase64_(d.FotoBase64, ['Fotos de productos'], codigo + '_' + Date.now() + '.jpg');
      datos.FotoId = f.id; datos.FotoUrl = f.url;
    } else if (d.QuitarFoto) {
      datos.FotoId = ''; datos.FotoUrl = '';
    }

    let alerta = null;
    if (existente) {
      actualizarFila_('Productos', existente._row, datos);
      alerta = revisarAlerta_(buscarProducto_(codigo)); // por si cambió el stock mínimo
    } else {
      agregarFila_('Productos', Object.assign(datos, {
        Stock: 0, AlertaEnviada: false, Activo: true, Creado: new Date()
      }));
      const inicial = num_(d.Stock);
      if (inicial > 0) {
        alerta = moverStock_({ codigo: codigo, tipo: 'Entrada', cantidad: inicial, nota: 'Stock inicial', usuario: u.nombre }).alerta;
      } else {
        alerta = revisarAlerta_(buscarProducto_(codigo));
      }
    }
    return { producto: prodPublico_(buscarProducto_(codigo)), alerta: alerta };
  });
}

function productoDelete_(d, u) {
  if (!productosBorrar_({ codigos: [d.Codigo] }, u).borrados) throw new Error('Producto no encontrado.');
  return true;
}

/* ---------------- Movimientos de stock ---------------- */

/**
 * o = { codigo, tipo, cantidad, nota, referencia, usuario, permitirNegativo, p }
 * tipo: Entrada | Salida | Ajuste | Venta | Compra | Servicio | Devolución
 *  - Ajuste: "cantidad" es el NUEVO stock contado (conteo físico).
 *  - Los demás: "cantidad" es cuánto entra o sale.
 */
function moverStock_(o) {
  return conLock_(function () {
    // o.p: producto ya leído dentro del mismo bloqueo (ahorra lecturas en ventas con varios productos)
    const p = o.p || buscarProducto_(o.codigo);
    if (!p || !bool_(p.Activo, true)) throw new Error('Producto no encontrado: ' + o.codigo);

    const cant = redondear_(o.cantidad, 3);
    const antes = num_(p.Stock);
    let despues, movCant;

    if (o.tipo === 'Ajuste') {
      if (cant < 0) throw new Error('El stock contado no puede ser negativo.');
      despues = cant;
      movCant = redondear_(despues - antes, 3);
    } else {
      if (!(cant > 0)) throw new Error('La cantidad debe ser mayor a 0.');
      const entra = TIPOS_ENTRADA.indexOf(o.tipo) >= 0;
      despues = entra ? antes + cant : antes - cant;
      movCant = entra ? cant : -cant;
      if (despues < 0 && !o.permitirNegativo) {
        throw new Error('Stock insuficiente de "' + p.Nombre + '". Disponible: ' +
          cantidad_(antes) + ' ' + abrevUnidad_(p.Unidad) + '.');
      }
    }
    despues = redondear_(despues, 3);

    actualizarFila_('Productos', p._row, { Stock: despues, Actualizado: new Date() });
    p.Stock = despues;

    const mov = {
      Id: id_('M'), Fecha: o.fecha || new Date(), Codigo: p.Codigo, Producto: p.Nombre, Tipo: o.tipo,
      Cantidad: movCant, StockAntes: antes, StockDespues: despues,
      Referencia: o.referencia || '', Usuario: o.usuario || '', Nota: o.nota || ''
    };
    agregarFila_('Movimientos', mov);

    const alerta = revisarAlerta_(p);
    mov.Fecha = fechaIso_(mov.Fecha);
    return { producto: prodPublico_(p), movimiento: mov, alerta: alerta };
  });
}

/** Movimiento manual desde la pantalla de Inventario. */
function stockMover_(d, u) {
  if (['Entrada', 'Salida', 'Ajuste'].indexOf(d.tipo) === -1) throw new Error('Tipo de movimiento no válido.');
  return moverStock_({
    codigo: d.codigo, tipo: d.tipo, cantidad: d.cantidad,
    // El ajuste (reconteo) siempre es de hoy; entradas y salidas pueden ser de una fecha pasada
    fecha: d.tipo === 'Ajuste' ? null : fechaPasada_(d.fecha),
    nota: String(d.nota || '').slice(0, 300), usuario: u.nombre
  });
}

/**
 * Fecha de un registro que puede ser del pasado (ej. una compra de julio).
 * Vacía o de hoy → ahora mismo. Pasada → ese día a las 12:00. Futura → error.
 */
function fechaPasada_(f) {
  if (!f) return new Date();
  const s = fechaValida_(f);
  const hoy = Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd');
  if (s > hoy) throw new Error('La fecha no puede ser futura.');
  if (s < '2000-01-01') throw new Error('Revisa la fecha.');
  if (s === hoy) return new Date();
  const p = s.split('-').map(Number);
  return new Date(p[0], p[1] - 1, p[2], 12);
}

function movimientosList_(d) {
  const c = String(d.codigo || '').toUpperCase();
  return leerTabla_('Movimientos')
    .filter(function (m) { return !c || String(m.Codigo).toUpperCase() === c; })
    .sort(function (a, b) { return String(b.Fecha).localeCompare(String(a.Fecha)); })
    .slice(0, Number(d.limite) || 200)
    .map(limpio_);
}

/* ---------------- Alertas de stock mínimo ---------------- */

/**
 * Si el stock llegó al mínimo y aún no se avisó: envía correo al dueño,
 * crea un aviso para la campanita y marca AlertaEnviada = TRUE.
 * Cuando el producto se repone (stock > mínimo) se reinicia la marca,
 * así el correo no se repite hasta la próxima vez que baje.
 */
function revisarAlerta_(p) {
  if (!p) return null;
  const stock = num_(p.Stock);
  const min = num_(p.StockMin);
  const enviada = bool_(p.AlertaEnviada, false);

  if (stock <= min && !enviada) {
    const tipo = stock <= 0 ? 'Agotado' : 'Stock bajo';
    const mensaje = tipo === 'Agotado'
      ? p.Nombre + ' está AGOTADO.'
      : p.Nombre + ' llegó a su stock mínimo: quedan ' + cantidad_(stock) + ' ' + abrevUnidad_(p.Unidad) +
        ' (mínimo ' + cantidad_(min) + ').';

    let correo = false;
    try { correo = enviarCorreoAlerta_(p, tipo, mensaje); }
    catch (e) { console.error('Correo de alerta: ' + e); }

    agregarFila_('Alertas', {
      Id: id_('A'), Fecha: new Date(), Tipo: tipo, Codigo: p.Codigo,
      Mensaje: mensaje, Leida: false, CorreoEnviado: correo
    });
    actualizarFila_('Productos', p._row, { AlertaEnviada: true });
    p.AlertaEnviada = true;
    return { tipo: tipo, mensaje: mensaje, correo: correo, codigo: String(p.Codigo) };
  }

  if (stock > min && enviada) {
    actualizarFila_('Productos', p._row, { AlertaEnviada: false });
    p.AlertaEnviada = false;
  }
  return null;
}

function enviarCorreoAlerta_(p, tipo, mensaje) {
  const para = String(cfg_('EMAIL_DUENO', '') || Session.getEffectiveUser().getEmail());
  if (!para) return false;
  const color = tipo === 'Agotado' ? '#d92d20' : '#b77900';
  const url = cfg_('URL_SISTEMA', '');
  const html =
    '<div style="font-family:Arial,sans-serif;max-width:520px;margin:auto;border:1px solid #e5eae7;border-radius:12px;overflow:hidden">' +
    '<div style="background:#0b0d12;color:#f5b301;padding:16px 20px;font-weight:bold;font-size:18px;letter-spacing:1px">TERMOELECTRIC</div>' +
    '<div style="padding:20px">' +
    '<p style="margin:0 0 6px;color:' + color + ';font-weight:bold;font-size:16px">⚠ ' + esc_(tipo) + '</p>' +
    '<p style="margin:0 0 16px;font-size:15px">' + esc_(mensaje) + '</p>' +
    '<table style="width:100%;border-collapse:collapse;font-size:14px">' +
    fila_('Código', p.Codigo) + fila_('Producto', p.Nombre) + fila_('Categoría', p.Categoria) +
    fila_('Marca / modelo', p.Marca) + fila_('Stock actual', cantidad_(p.Stock) + ' ' + abrevUnidad_(p.Unidad)) +
    fila_('Stock mínimo', cantidad_(p.StockMin)) + fila_('Ubicación', p.Ubicacion) +
    fila_('Último costo', dinero_(p.Costo)) +
    '</table>' +
    (url ? '<p style="margin-top:18px"><a href="' + esc_(url) + '" style="background:#1e8fff;color:#fff;padding:10px 16px;border-radius:8px;text-decoration:none">Abrir sistema</a></p>' : '') +
    '<p style="color:#6b7380;font-size:12px;margin-top:18px">No se volverá a avisar de este producto hasta que se reponga.</p>' +
    '</div></div>';
  MailApp.sendEmail({
    to: para,
    subject: '⚠ ' + tipo + ': ' + p.Nombre + ' (' + p.Codigo + ')',
    htmlBody: html,
    name: 'TERMOELECTRIC Sistema'
  });
  return true;
}

function fila_(k, v) {
  return '<tr><td style="padding:6px 0;color:#6b7380;border-bottom:1px solid #eef1ef">' + esc_(k) +
    '</td><td style="padding:6px 0;text-align:right;border-bottom:1px solid #eef1ef"><b>' + esc_(v || '—') + '</b></td></tr>';
}

/* ---------------- Campanita ---------------- */

function alertasList_() {
  const todas = leerTabla_('Alertas')
    .sort(function (a, b) { return String(b.Fecha).localeCompare(String(a.Fecha)); });
  return {
    noLeidas: todas.filter(function (a) { return !bool_(a.Leida, false); }).length,
    items: todas.slice(0, 40).map(function (a) {
      return { Id: a.Id, Fecha: a.Fecha, Tipo: a.Tipo, Codigo: String(a.Codigo), Mensaje: a.Mensaje,
        Leida: bool_(a.Leida, false), CorreoEnviado: bool_(a.CorreoEnviado, false) };
    })
  };
}

/** d.ids = [..] para marcar algunas, o vacío para marcar todas. */
function alertasLeer_(d) {
  return conLock_(function () {
    const ids = d.ids && d.ids.length ? d.ids.map(String) : null;
    const sh = hoja_('Alertas');
    const h = encabezados_('Alertas');
    const cId = h.indexOf('Id'), cLeida = h.indexOf('Leida');
    const n = sh.getLastRow() - 1;
    if (n < 1) return true;
    const rango = sh.getRange(2, 1, n, h.length);
    const vals = rango.getValues();
    vals.forEach(function (r) { if (!ids || ids.indexOf(String(r[cId])) >= 0) r[cLeida] = true; });
    sh.getRange(2, cLeida + 1, n, 1).setValues(vals.map(function (r) { return [r[cLeida]]; }));
    return true;
  });
}

/** Ejecuta esto a mano en el editor para probar que el correo funciona. */
function probarCorreoAlerta() {
  const p = { Codigo: 'PRUEBA', Nombre: 'Producto de prueba', Categoria: 'Otros', Marca: '', Unidad: 'unidad',
    Stock: 1, StockMin: 3, Ubicacion: 'A1', Costo: 1 };
  enviarCorreoAlerta_(p, 'Stock bajo', 'Este es un correo de prueba del sistema TERMOELECTRIC.');
  Logger.log('Correo enviado a: ' + (cfg_('EMAIL_DUENO', '') || Session.getEffectiveUser().getEmail()));
}
