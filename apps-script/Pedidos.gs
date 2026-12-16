/**
 * Pedidos.gs — Link público de pedidos (/pedido/) para RETIRAR EN EL LOCAL.
 *
 * El cliente ve los productos con stock, arma su pedido y lo envía.
 * El pedido NO descuenta stock: queda en "Pedidos" del sistema (con aviso en la campana).
 * Desde ahí el vendedor lo pasa a venta; al guardar la nota de venta el pedido queda "Entregado".
 *
 * Estados: Nuevo → Listo (preparado, se avisa al cliente) → Entregado (con N° de nota) | Cancelado
 */

const PEDIDO_ESTADOS = ['Nuevo', 'Listo', 'Entregado', 'Cancelado'];
const PEDIDO_MAX_LINEAS = 40;
const PEDIDO_MAX_ABIERTOS = 3;      // por WhatsApp, pedidos sin entregar
const PEDIDO_MAX_POR_HORA = 40;     // en total, para frenar abusos

/* ---------------- Público ---------------- */

/** Catálogo público: solo productos activos, con stock y precio. Nunca muestra el costo. */
function pedidoCatalogo_() {
  const productos = leerTabla_('Productos')
    .filter(function (p) { return bool_(p.Activo, true) && num_(p.Stock) > 0 && num_(p.Precio) > 0; })
    .map(function (p) {
      return {
        Codigo: String(p.Codigo), Nombre: p.Nombre, Categoria: p.Categoria || 'Otros', Marca: p.Marca || '',
        Unidad: p.Unidad || '', Precio: num_(p.Precio), Max: Math.min(num_(p.Stock), 99), FotoId: p.FotoId || ''
      };
    })
    .sort(function (a, b) { return String(a.Nombre).localeCompare(String(b.Nombre)); });
  return { negocio: negocioPedido_(), productos: productos };
}

function negocioPedido_() {
  return {
    nombre: cfg_('NEGOCIO_NOMBRE', 'TERMOELECTRIC'),
    descripcion: cfg_('NEGOCIO_DESCRIPCION', ''),
    whatsapp: waNorm_(cfg_('NEGOCIO_WHATSAPP', '')),
    direccion: cfg_('NEGOCIO_DIRECCION', ''),
    ciudad: cfg_('NEGOCIO_CIUDAD', ''),
    cuenta: String(cfg_('PEDIDO_CUENTA', '') || '')
  };
}

/**
 * Crear pedido (público).
 * d = { nombre, whatsapp, metodo: 'Efectivo'|'Transferencia', nota, items:[{codigo, cantidad}], web (trampa para robots) }
 */
function pedidoCrear_(d) {
  if (d.web) throw new Error('No se pudo enviar el pedido.');   // campo oculto: solo lo llenan robots
  const nombre = String(d.nombre || '').replace(/\s+/g, ' ').trim().slice(0, 80);
  if (nombre.length < 2) throw new Error('Escribe tu nombre.');
  const wa = waNorm_(d.whatsapp);
  if (wa.length < 11 || wa.length > 15) throw new Error('Escribe un WhatsApp válido. Ej.: 0991234567');
  const metodo = d.metodo === 'Transferencia' ? 'Transferencia' : d.metodo === 'Efectivo' ? 'Efectivo' : '';
  if (!metodo) throw new Error('Elige cómo vas a pagar: efectivo o transferencia.');
  const nota = String(d.nota || '').trim().slice(0, 300);

  // Agrupa líneas del mismo producto
  const pedidas = {};
  const orden = [];
  (Array.isArray(d.items) ? d.items : []).forEach(function (it) {
    const c = String((it && it.codigo) || '').trim().toUpperCase();
    const q = redondear_(it && it.cantidad, 3);
    if (!c) return;
    if (!(q > 0)) throw new Error('Cantidad no válida.');
    if (!(c in pedidas)) orden.push(c);
    pedidas[c] = redondear_((pedidas[c] || 0) + q, 3);
  });
  if (!orden.length) throw new Error('Tu pedido está vacío.');
  if (orden.length > PEDIDO_MAX_LINEAS) throw new Error('Máximo ' + PEDIDO_MAX_LINEAS + ' productos distintos por pedido.');

  const res = conLock_(function () {
    // Frenos contra abusos
    const cache = CacheService.getScriptCache();
    const hora = Number(cache.get('pedidos_hora') || 0);
    if (hora >= PEDIDO_MAX_POR_HORA) throw new Error('Estamos recibiendo muchos pedidos. Intenta en unos minutos o escríbenos por WhatsApp.');
    const abiertos = leerTabla_('Pedidos').filter(function (p) {
      return waNorm_(p.WhatsApp) === wa && (p.Estado === 'Nuevo' || p.Estado === 'Listo');
    }).length;
    if (abiertos >= PEDIDO_MAX_ABIERTOS) throw new Error('Ya tienes ' + abiertos + ' pedidos pendientes. Retíralos o escríbenos por WhatsApp.');

    // Precios y stock los pone el servidor, no el celular
    const productos = leerTabla_('Productos');
    const items = orden.map(function (c) {
      const p = productos.filter(function (x) { return String(x.Codigo).trim().toUpperCase() === c && bool_(x.Activo, true); })[0];
      if (!p || num_(p.Precio) <= 0) throw new Error('Un producto de tu pedido ya no está disponible. Actualiza la página.');
      if (num_(p.Stock) < pedidas[c]) {
        throw new Error(num_(p.Stock) > 0
          ? 'De "' + p.Nombre + '" solo quedan ' + cantidad_(p.Stock) + ' ' + abrevUnidad_(p.Unidad) + '.'
          : '"' + p.Nombre + '" se agotó. Quítalo de tu pedido.');
      }
      const precio = num_(p.Precio);
      return { codigo: String(p.Codigo), nombre: p.Nombre, unidad: p.Unidad || '', cantidad: pedidas[c],
        precio: precio, total: redondear_(precio * pedidas[c], 2) };
    });
    const total = redondear_(items.reduce(function (s, x) { return s + x.total; }, 0), 2);

    const numero = siguienteCorrelativo_('CORRELATIVO_PEDIDO', 4);
    const fecha = new Date();
    agregarFila_('Pedidos', {
      Id: id_('PD'), Numero: numero, Fecha: fecha, Cliente: nombre, WhatsApp: wa, Metodo: metodo, Nota: nota,
      Items: JSON.stringify(items), Total: total, Estado: 'Nuevo', Venta: '', Atendido: '', Actualizado: fecha
    });
    const n = items.length;
    agregarFila_('Alertas', {
      Id: id_('A'), Fecha: fecha, Tipo: 'Pedido', Codigo: numero,
      Mensaje: 'N° ' + numero + ' de ' + nombre + ': ' + n + (n === 1 ? ' producto' : ' productos') + ', ' + dinero_(total) +
        ' (' + metodo + '). Retira en el local.',
      Leida: false, CorreoEnviado: false
    });
    cache.put('pedidos_hora', String(hora + 1), 3600);
    return { numero: numero, total: total, items: items, metodo: metodo, nombre: nombre };
  });
  res.negocio = negocioPedido_();
  return res;
}

/* ---------------- Sistema (admin y vendedor) ---------------- */

function isoPedido_(v) {
  if (!v) return '';
  return Object.prototype.toString.call(v) === '[object Date]' ? fechaIso_(v) : String(v);
}

function pedidoPublico_(p) {
  let items = [];
  try { items = JSON.parse(p.Items || '[]'); } catch (e) { items = []; }
  return {
    Id: p.Id, Numero: String(p.Numero), Fecha: isoPedido_(p.Fecha), Cliente: p.Cliente, WhatsApp: String(p.WhatsApp || ''),
    Metodo: p.Metodo, Nota: p.Nota || '', Items: items, Total: num_(p.Total), Estado: p.Estado || 'Nuevo',
    Venta: String(p.Venta || ''), Atendido: p.Atendido || '', Actualizado: isoPedido_(p.Actualizado)
  };
}

/** d = { filtro: 'abiertos' | 'entregados' | 'cancelados' } */
function pedidosList_(d) {
  const filtro = (d && d.filtro) || 'abiertos';
  const todos = leerTabla_('Pedidos');
  const cuenta = { abiertos: 0, entregados: 0, cancelados: 0 };
  todos.forEach(function (p) {
    if (p.Estado === 'Entregado') cuenta.entregados++;
    else if (p.Estado === 'Cancelado') cuenta.cancelados++;
    else cuenta.abiertos++;
  });
  const lista = todos.filter(function (p) {
    if (filtro === 'entregados') return p.Estado === 'Entregado';
    if (filtro === 'cancelados') return p.Estado === 'Cancelado';
    return p.Estado !== 'Entregado' && p.Estado !== 'Cancelado';
  }).map(pedidoPublico_).sort(function (a, b) { return String(b.Fecha).localeCompare(String(a.Fecha)); });
  // Los abiertos, del más antiguo al más nuevo (se atienden en orden)
  if (filtro === 'abiertos') lista.reverse();
  return { pedidos: lista.slice(0, 200), cuenta: cuenta, link: cfg_('URL_SISTEMA', '') };
}

/** d = { id, estado: 'Nuevo' | 'Listo' | 'Cancelado' } — "Entregado" solo se pone al guardar la venta. */
function pedidoEstado_(d, u) {
  const estado = String(d.estado || '');
  if (['Nuevo', 'Listo', 'Cancelado'].indexOf(estado) < 0) throw new Error('Estado no válido.');
  return conLock_(function () {
    const p = leerTabla_('Pedidos').filter(function (x) { return x.Id === d.id; })[0];
    if (!p) throw new Error('Pedido no encontrado.');
    if (p.Estado === 'Entregado') throw new Error('Este pedido ya se entregó con la nota ' + p.Venta + '.');
    actualizarFila_('Pedidos', p._row, { Estado: estado, Atendido: u ? u.nombre : '', Actualizado: new Date() });
    p.Estado = estado; p.Atendido = u ? u.nombre : ''; p.Actualizado = new Date();
    return pedidoPublico_(p);
  });
}

/** Lo llama ventaCrear_ dentro de su bloqueo: revisa que el pedido se pueda entregar. */
function pedidoParaVenta_(id) {
  if (!id) return null;
  const p = leerTabla_('Pedidos').filter(function (x) { return x.Id === id; })[0];
  if (!p) throw new Error('El pedido ya no existe.');
  if (p.Estado === 'Entregado') throw new Error('El pedido N° ' + p.Numero + ' ya se entregó con la nota ' + p.Venta + '.');
  if (p.Estado === 'Cancelado') throw new Error('El pedido N° ' + p.Numero + ' está cancelado.');
  return p;
}

function pedidoEntregado_(p, numeroVenta, u) {
  if (!p) return;
  actualizarFila_('Pedidos', p._row, { Estado: 'Entregado', Venta: numeroVenta, Atendido: u ? u.nombre : '', Actualizado: new Date() });
}
