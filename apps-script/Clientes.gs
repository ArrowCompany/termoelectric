/**
 * Clientes.gs — Clientes de la tienda: ficha, historial, total gastado y ranking.
 * El campo Descuento queda guardado pero NO se aplica todavía (próxima etapa).
 */

/** Solo números. */
function soloDigitos_(s) { return String(s == null ? '' : s).replace(/\D/g, ''); }

/** WhatsApp en formato internacional sin "+" (Ecuador: 0991234567 → 593991234567). */
function waNorm_(s) {
  const d = soloDigitos_(s);
  if (!d) return '';
  if (d.indexOf('593') === 0 && d.length >= 11) return d;
  if (d.charAt(0) === '0' && d.length === 10) return '593' + d.slice(1);
  if (d.charAt(0) === '9' && d.length === 9) return '593' + d; // la hoja borró el 0 inicial
  return d;
}

/** WhatsApp para mostrar (formato local 0991234567 cuando es de Ecuador). */
function waLocal_(s) {
  const n = waNorm_(s);
  if (n.indexOf('593') === 0 && n.length === 12) return '0' + n.slice(3);
  return n;
}

function norm_(s) {
  return String(s == null ? '' : s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
}

function validarCliente_(wa, ced) {
  if (wa && (waNorm_(wa).length < 11 || waNorm_(wa).length > 15)) throw new Error('El WhatsApp no es válido. Ej.: 0991234567');
  if (ced && !(ced.length === 10 || ced.length === 13)) throw new Error('La cédula debe tener 10 dígitos y el RUC 13.');
}

function clientePublico_(c) {
  return {
    Id: String(c.Id), Nombre: c.Nombre, WhatsApp: waLocal_(c.WhatsApp), CedulaRuc: String(c.CedulaRuc || ''),
    Direccion: c.Direccion || '', Email: c.Email || '', Descuento: num_(c.Descuento), Creado: c.Creado
  };
}

/**
 * Usado al guardar una venta: busca el cliente por Id, WhatsApp o cédula;
 * si existe lo actualiza, si no lo crea. Sin datos = Consumidor final.
 */
function clienteDesdeVenta_(c) {
  c = c || {};
  const nombre = String(c.nombre || '').trim();
  const wa = soloDigitos_(c.whatsapp);
  const ced = soloDigitos_(c.cedulaRuc);
  if (!nombre && !wa && !ced) return { Id: '', Nombre: 'Consumidor final', WhatsApp: '', CedulaRuc: '' };
  if (!nombre) throw new Error('Escribe el nombre del cliente.');
  validarCliente_(wa, ced);

  return conLock_(function () {
    const todos = leerTabla_('Clientes');
    let ex = c.id ? todos.filter(function (x) { return String(x.Id) === String(c.id); })[0] : null;
    if (!ex && wa) ex = todos.filter(function (x) { return waNorm_(x.WhatsApp) === waNorm_(wa); })[0];
    if (!ex && ced) ex = todos.filter(function (x) { return soloDigitos_(x.CedulaRuc) === ced; })[0];

    if (ex) {
      const cambios = { Nombre: nombre };
      if (!bool_(ex.Activo, true)) { cambios.Activo = true; cambios.Borrado = ''; cambios.BorradoPor = ''; } // volvió a comprar: sale de la papelera
      if (wa) cambios.WhatsApp = wa;
      if (ced) cambios.CedulaRuc = ced;
      actualizarFila_('Clientes', ex._row, cambios);
      return { Id: String(ex.Id), Nombre: nombre, WhatsApp: wa || soloDigitos_(ex.WhatsApp), CedulaRuc: ced || String(ex.CedulaRuc || '') };
    }
    const nuevo = { Id: id_('C'), Nombre: nombre, WhatsApp: wa, CedulaRuc: ced, Direccion: '', Email: '', Descuento: 0, Creado: new Date() };
    agregarFila_('Clientes', nuevo);
    return { Id: nuevo.Id, Nombre: nombre, WhatsApp: wa, CedulaRuc: ced };
  });
}

/** Lista de clientes con sus totales calculados desde Ventas. */
function clientesList_() {
  const tot = {};
  leerTabla_('Ventas').forEach(function (v) {
    if (!v.ClienteId || v.Estado === 'Anulada') return;
    const k = String(v.ClienteId);
    const t = tot[k] || (tot[k] = { Compras: 0, Total: 0, Ultima: '' });
    t.Compras++;
    t.Total += num_(v.Total);
    if (String(v.Fecha) > t.Ultima) t.Ultima = String(v.Fecha);
  });
  return leerTabla_('Clientes').filter(function (c) { return bool_(c.Activo, true); }).map(function (c) {
    const o = clientePublico_(c);
    const t = tot[o.Id] || { Compras: 0, Total: 0, Ultima: '' };
    o.Compras = t.Compras; o.Total = redondear_(t.Total, 2); o.Ultima = t.Ultima;
    return o;
  });
}

/** Crear o editar cliente desde la pantalla de Clientes. */
function clienteSave_(d) {
  const nombre = String(d.Nombre || '').trim();
  if (!nombre) throw new Error('El nombre es obligatorio.');
  const wa = soloDigitos_(d.WhatsApp);
  const ced = soloDigitos_(d.CedulaRuc);
  validarCliente_(wa, ced);
  const email = String(d.Email || '').trim();
  if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new Error('Correo no válido.');

  return conLock_(function () {
    const todos = leerTabla_('Clientes');
    const ex = d.Id ? todos.filter(function (x) { return String(x.Id) === String(d.Id); })[0] : null;
    if (d.Id && !ex) throw new Error('Cliente no encontrado.');
    const dup = todos.filter(function (x) {
      return (!ex || x._row !== ex._row) &&
        ((wa && waNorm_(x.WhatsApp) === waNorm_(wa)) || (ced && soloDigitos_(x.CedulaRuc) === ced));
    })[0];
    if (dup) throw new Error(bool_(dup.Activo, true)
      ? 'Ya existe un cliente con ese WhatsApp o cédula: ' + dup.Nombre + '.'
      : dup.Nombre + ' tiene ese WhatsApp o cédula y está en Ajustes → Clientes borrados. Restáuralo desde ahí.');

    const datos = { Nombre: nombre, WhatsApp: wa, CedulaRuc: ced, Direccion: String(d.Direccion || '').trim(), Email: email };
    if (ex) {
      actualizarFila_('Clientes', ex._row, datos);
      return clientePublico_(Object.assign({}, ex, datos));
    }
    const nuevo = Object.assign({ Id: id_('C'), Descuento: 0, Creado: new Date(), Activo: true }, datos);
    agregarFila_('Clientes', nuevo);
    nuevo.Creado = fechaIso_(nuevo.Creado);
    return clientePublico_(nuevo);
  });
}
