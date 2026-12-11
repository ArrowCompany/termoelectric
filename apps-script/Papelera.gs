/**
 * Papelera.gs — Borrar productos y clientes sin perder nada.
 * Lo borrado se oculta (Activo = falso) y queda en Ajustes → Inventario borrado / Clientes borrados,
 * desde donde se puede restaurar. Las ventas, compras y movimientos antiguos no se tocan.
 */

function listaIds_(v) {
  const arr = Array.isArray(v) ? v : [v];
  const out = [];
  arr.forEach(function (x) { const s = String(x == null ? '' : x).trim(); if (s && out.indexOf(s) < 0) out.push(s); });
  if (!out.length) throw new Error('No elegiste nada para borrar.');
  if (out.length > 500) throw new Error('Máximo 500 a la vez.');
  return out;
}

/** d = { codigos: [...] } */
function productosBorrar_(d, u) {
  const codigos = listaIds_(d.codigos).map(function (c) { return c.toUpperCase(); });
  return conLock_(function () {
    let n = 0;
    leerTabla_('Productos').forEach(function (p) {
      if (codigos.indexOf(String(p.Codigo).trim().toUpperCase()) < 0 || !bool_(p.Activo, true)) return;
      actualizarFila_('Productos', p._row, { Activo: false, Borrado: new Date(), BorradoPor: u ? u.nombre : '', Actualizado: new Date() });
      n++;
    });
    return { borrados: n };
  });
}

/** d = { ids: [...] } */
function clientesBorrar_(d, u) {
  const ids = listaIds_(d.ids);
  return conLock_(function () {
    let n = 0;
    leerTabla_('Clientes').forEach(function (c) {
      if (ids.indexOf(String(c.Id)) < 0 || !bool_(c.Activo, true)) return;
      actualizarFila_('Clientes', c._row, { Activo: false, Borrado: new Date(), BorradoPor: u ? u.nombre : '' });
      n++;
    });
    return { borrados: n };
  });
}

function papeleraList_() {
  const productos = leerTabla_('Productos').filter(function (p) { return !bool_(p.Activo, true); }).map(function (p) {
    return { Codigo: String(p.Codigo), Nombre: p.Nombre, Categoria: p.Categoria || '', Stock: num_(p.Stock), Unidad: p.Unidad || '',
      Precio: num_(p.Precio), Borrado: p.Borrado || p.Actualizado || '', BorradoPor: p.BorradoPor || '' };
  });
  const clientes = leerTabla_('Clientes').filter(function (c) { return !bool_(c.Activo, true); }).map(function (c) {
    const o = clientePublico_(c);
    o.Borrado = c.Borrado || ''; o.BorradoPor = c.BorradoPor || '';
    return o;
  });
  const orden = function (a, b) { return String(b.Borrado).localeCompare(String(a.Borrado)); };
  return { productos: productos.sort(orden), clientes: clientes.sort(orden) };
}

/** d = { tipo: 'producto' | 'cliente', ids: [...] } */
function papeleraRestaurar_(d) {
  const ids = listaIds_(d.ids);
  const esProd = d.tipo === 'producto';
  if (!esProd && d.tipo !== 'cliente') throw new Error('Tipo no válido.');
  return conLock_(function () {
    let n = 0;
    leerTabla_(esProd ? 'Productos' : 'Clientes').forEach(function (x) {
      const k = esProd ? String(x.Codigo).trim().toUpperCase() : String(x.Id);
      const lista = esProd ? ids.map(function (i) { return i.toUpperCase(); }) : ids;
      if (lista.indexOf(k) < 0 || bool_(x.Activo, true)) return;
      const cambios = { Activo: true, Borrado: '', BorradoPor: '' };
      if (esProd) cambios.Actualizado = new Date();
      actualizarFila_(esProd ? 'Productos' : 'Clientes', x._row, cambios);
      n++;
    });
    return { restaurados: n };
  });
}
