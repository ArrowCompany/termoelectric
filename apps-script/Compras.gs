/**
 * Compras.gs — Fase 3: proveedores (con su precio por producto), compras que suben el stock,
 * gastos del local (con "repetir cada mes") y resumen mensual de la ganancia real:
 *   Ventas + servicios − costo de lo vendido − gastos = ganancia real.
 */

const CATEGORIAS_GASTO = ['Luz', 'Alquiler', 'Empleados', 'Comida', 'Internet', 'Gasolina', 'Otro'];

function mesDe_(v) { return fechaCelda_(v).slice(0, 7); }
function mesActual_() { return Utilities.formatDate(new Date(), TZ, 'yyyy-MM'); }
function mesValido_(m) {
  const s = String(m || '').slice(0, 7);
  return /^\d{4}-\d{2}$/.test(s) ? s : mesActual_();
}
function mesSumar_(mes, n) {
  const p = mes.split('-').map(Number);
  const d = new Date(p[0], p[1] - 1 + n, 1, 12);
  return Utilities.formatDate(d, TZ, 'yyyy-MM');
}

/* ---------------- Proveedores ---------------- */

function proveedorPublico_(p) {
  return { Id: p.Id, Nombre: p.Nombre, Contacto: p.Contacto || '', WhatsApp: waLocal_(p.WhatsApp), Notas: p.Notas || '', Activo: bool_(p.Activo, true) };
}

function proveedoresList_() {
  const precios = leerTabla_('ProveedorPrecios');
  const compras = leerTabla_('Compras');
  return leerTabla_('Proveedores').map(function (p) {
    const x = proveedorPublico_(p);
    x.productos = precios.filter(function (k) { return k.ProveedorId === p.Id; }).length;
    const cs = compras.filter(function (c) { return c.ProveedorId === p.Id; });
    x.comprado = redondear_(cs.reduce(function (t, c) { return t + num_(c.Total); }, 0), 2);
    x.ultimaCompra = cs.reduce(function (m, c) { const f = fechaCelda_(c.Fecha); return f > m ? f : m; }, '');
    return x;
  }).sort(function (a, b) { return (b.Activo - a.Activo) || a.Nombre.localeCompare(b.Nombre, 'es'); });
}

function proveedorSave_(d) {
  const nombre = String(d.Nombre || '').trim();
  if (!nombre) throw new Error('Escribe el nombre del proveedor.');
  const wa = soloDigitos_(d.WhatsApp);
  if (wa && (waNorm_(wa).length < 11 || waNorm_(wa).length > 15)) throw new Error('El WhatsApp no es válido. Ej.: 0991234567');
  return conLock_(function () {
    const todos = leerTabla_('Proveedores');
    const actual = d.Id ? todos.filter(function (p) { return p.Id === d.Id; })[0] : null;
    if (d.Id && !actual) throw new Error('Proveedor no encontrado.');
    const dup = todos.filter(function (p) { return p !== actual && norm_(p.Nombre) === norm_(nombre); })[0];
    if (dup) throw new Error('Ya existe el proveedor ' + dup.Nombre + '.');
    const datos = { Nombre: nombre, Contacto: String(d.Contacto || '').trim(), WhatsApp: wa, Notas: String(d.Notas || '').trim(),
      Activo: d.Activo === undefined ? true : !!d.Activo };
    if (actual) { actualizarFila_('Proveedores', actual._row, datos); return proveedorPublico_(Object.assign({}, actual, datos)); }
    datos.Id = id_('PR');
    agregarFila_('Proveedores', datos);
    return proveedorPublico_(datos);
  });
}

/** Precio que cobra un proveedor por un producto (upsert). d = { proveedorId, codigo, precio } ; precio vacío = quitar */
function proveedorPrecio_(d) {
  return conLock_(function () {
    const p = leerTabla_('Proveedores').filter(function (x) { return x.Id === d.proveedorId; })[0];
    if (!p) throw new Error('Proveedor no encontrado.');
    const prod = buscarProducto_(d.codigo);
    if (!prod) throw new Error('Producto no encontrado.');
    precioProveedorSet_(p.Id, prod.Codigo, d.precio);
    return comparativa_({ codigo: prod.Codigo });
  });
}

function precioProveedorSet_(proveedorId, codigo, precio) {
  const fila = leerTabla_('ProveedorPrecios').filter(function (k) {
    return k.ProveedorId === proveedorId && String(k.Codigo).toUpperCase() === String(codigo).toUpperCase();
  })[0];
  if (precio === '' || precio === null || precio === undefined) {
    if (fila) hoja_('ProveedorPrecios').deleteRow(fila._row);
    return;
  }
  const v = redondear_(precio, 4);
  if (!(v > 0)) throw new Error('El precio debe ser mayor a 0.');
  const datos = { ProveedorId: proveedorId, Codigo: String(codigo), Precio: v, Actualizado: new Date() };
  if (fila) actualizarFila_('ProveedorPrecios', fila._row, datos); else agregarFila_('ProveedorPrecios', datos);
}

/**
 * Tabla comparativa: por producto, el precio de cada proveedor y cuál es el más barato.
 * d = { codigo? , proveedorId? }
 */
function comparativa_(d) {
  d = d || {};
  const provs = {};
  leerTabla_('Proveedores').forEach(function (p) { provs[p.Id] = p; });
  const prods = {};
  leerTabla_('Productos').forEach(function (p) { prods[String(p.Codigo).toUpperCase()] = p; });
  const grupos = {};
  leerTabla_('ProveedorPrecios').forEach(function (k) {
    const cod = String(k.Codigo).toUpperCase();
    if (d.codigo && cod !== String(d.codigo).toUpperCase()) return;
    const prov = provs[k.ProveedorId], prod = prods[cod];
    if (!prov || !prod || !bool_(prov.Activo, true)) return;
    (grupos[cod] = grupos[cod] || { codigo: String(prod.Codigo), producto: prod.Nombre, unidad: prod.Unidad, costoActual: num_(prod.Costo), precios: [] })
      .precios.push({ proveedorId: prov.Id, proveedor: prov.Nombre, whatsapp: waLocal_(prov.WhatsApp), precio: num_(k.Precio), actualizado: fechaCelda_(k.Actualizado) });
  });
  let lista = Object.keys(grupos).map(function (c) {
    const g = grupos[c];
    g.precios.sort(function (a, b) { return a.precio - b.precio; });
    const min = g.precios[0].precio, max = g.precios[g.precios.length - 1].precio;
    g.precios.forEach(function (x) { x.masBarato = x.precio === min; });
    g.ahorro = redondear_(max - min, 4);
    return g;
  });
  if (d.proveedorId) lista = lista.filter(function (g) { return g.precios.some(function (x) { return x.proveedorId === d.proveedorId; }); });
  return lista.sort(function (a, b) { return a.producto.localeCompare(b.producto, 'es'); });
}

/* ---------------- Compras ---------------- */

/**
 * Registrar una compra (una factura con uno o varios productos). Sube el stock.
 * d = { proveedorId, factura?: dataURL, items: [{ codigo, cantidad, costoUnit, precioVenta? }] }
 * precioVenta (opcional) actualiza el precio de venta del producto.
 */
function compraRegistrar_(d, u) {
  const items = Array.isArray(d.items) ? d.items : [];
  if (!items.length) throw new Error('Agrega al menos un producto.');
  if (items.length > 60) throw new Error('Máximo 60 productos por compra.');
  items.forEach(function (x, i) {
    if (!(num_(x.cantidad) > 0)) throw new Error('Fila ' + (i + 1) + ': la cantidad debe ser mayor a 0.');
    if (!(num_(x.costoUnit) > 0)) throw new Error('Fila ' + (i + 1) + ': el costo unitario debe ser mayor a 0.');
    if (x.precioVenta !== undefined && x.precioVenta !== '' && x.precioVenta !== null && num_(x.precioVenta) < 0) throw new Error('Fila ' + (i + 1) + ': precio de venta no válido.');
  });
  return conLock_(function () {
    const prov = leerTabla_('Proveedores').filter(function (p) { return p.Id === d.proveedorId; })[0];
    if (!prov) throw new Error('Elige el proveedor.');
    const prods = items.map(function (x) {
      const p = buscarProducto_(x.codigo);
      if (!p || !bool_(p.Activo, true)) throw new Error('Producto no encontrado: ' + x.codigo);
      return p;
    });
    const id = 'C-' + siguienteCorrelativo_('CORRELATIVO_COMPRA', 6);
    // Fecha de la compra: hoy o una fecha pasada (ej. compras de julio registradas después)
    const ahora = fechaPasada_(d.fecha);
    const diaCompra = fechaCelda_(ahora);
    const comprasPrevias = leerTabla_('Compras');
    let factura = null;
    if (d.factura) {
      if (!/^data:image\/(jpeg|png|webp);base64,/.test(String(d.factura))) throw new Error('Foto de la factura no válida.');
      factura = guardarBase64_(d.factura, rutaPorFecha_('Facturas de compra', ahora), id + '.jpg');
    }
    const alertas = [];
    let total = 0;
    items.forEach(function (x, i) {
      const p = prods[i];
      const cant = redondear_(x.cantidad, 3), costo = redondear_(x.costoUnit, 4);
      const tot = redondear_(cant * costo, 2);
      const pv = x.precioVenta === undefined || x.precioVenta === '' || x.precioVenta === null ? num_(p.Precio) : redondear_(x.precioVenta, 2);
      total += tot;
      agregarFila_('Compras', { Id: id, Fecha: ahora, ProveedorId: prov.Id, Proveedor: prov.Nombre, Codigo: String(p.Codigo), Producto: p.Nombre,
        Cantidad: cant, CostoUnit: costo, Total: tot, PrecioVenta: pv, FacturaId: factura ? factura.id : '', FacturaUrl: factura ? factura.url : '', Usuario: u.nombre });
      const mov = moverStock_({ codigo: p.Codigo, tipo: 'Compra', cantidad: cant, fecha: ahora, referencia: id, nota: 'Compra a ' + prov.Nombre, usuario: u.nombre });
      if (mov && mov.alerta) alertas.push(mov.alerta);
      // El costo del producto pasa a ser el de esta compra; el precio de venta si se cambió
      // Si ya hay una compra más reciente de este producto, una compra antigua no cambia el costo ni el precio actual
      const hayPosterior = comprasPrevias.some(function (c) { return String(c.Codigo) === String(p.Codigo) && fechaCelda_(c.Fecha) > diaCompra; });
      if (!hayPosterior) {
        const cambios = { Costo: costo, Actualizado: new Date() };
        if (pv !== num_(p.Precio)) cambios.Precio = pv;
        actualizarFila_('Productos', buscarProducto_(p.Codigo)._row, cambios);
        precioProveedorSet_(prov.Id, p.Codigo, costo);
      }
    });
    return { compra: compraGet_({ id: id }), alertas: alertas };
  });
}

function compraAgrupar_(filas) {
  const por = {};
  filas.forEach(function (c) {
    const g = por[c.Id] = por[c.Id] || { Id: c.Id, Fecha: c.Fecha, ProveedorId: c.ProveedorId, Proveedor: c.Proveedor,
      FacturaUrl: c.FacturaUrl || '', FacturaId: c.FacturaId || '', Usuario: c.Usuario, Total: 0, items: [] };
    const cant = num_(c.Cantidad), costo = num_(c.CostoUnit), pv = num_(c.PrecioVenta);
    g.items.push({ Codigo: String(c.Codigo), Producto: c.Producto, Cantidad: cant, CostoUnit: costo, Total: num_(c.Total), PrecioVenta: pv,
      GananciaUnit: redondear_(pv - costo, 4), Margen: costo > 0 ? redondear_((pv - costo) / costo * 100, 1) : 0 }); // % sobre el costo (ej. 6,00 → 8,50 = 41,7 %)
    g.Total = redondear_(g.Total + num_(c.Total), 2);
  });
  return Object.keys(por).map(function (k) {
    const g = por[k];
    g.GananciaEsperada = redondear_(g.items.reduce(function (t, x) { return t + x.GananciaUnit * x.Cantidad; }, 0), 2);
    return g;
  });
}

/** d = { id } */
function compraGet_(d) {
  const g = compraAgrupar_(leerTabla_('Compras').filter(function (c) { return c.Id === d.id; }))[0];
  if (!g) throw new Error('Compra no encontrada.');
  return g;
}

/** Historial. d = { desde?, hasta?, proveedorId?, codigo? } */
function comprasList_(d) {
  d = d || {};
  const filas = leerTabla_('Compras').filter(function (c) {
    const f = fechaCelda_(c.Fecha);
    return (!d.desde || f >= d.desde) && (!d.hasta || f <= d.hasta) && (!d.proveedorId || c.ProveedorId === d.proveedorId) &&
      (!d.codigo || String(c.Codigo).toUpperCase() === String(d.codigo).toUpperCase());
  });
  const lista = compraAgrupar_(filas).sort(function (a, b) { return String(b.Fecha).localeCompare(String(a.Fecha)); });
  return { items: lista.slice(0, 200), cantidad: lista.length, total: redondear_(lista.reduce(function (t, c) { return t + c.Total; }, 0), 2) };
}

/* ---------------- Gastos del local ---------------- */

function gastoPublico_(g) {
  return { Id: g.Id, Fecha: g.Fecha instanceof Date ? fechaIso_(g.Fecha) : String(g.Fecha || ''), Categoria: g.Categoria, Monto: num_(g.Monto),
    Descripcion: g.Descripcion || '', FotoId: g.FotoId || '', FotoUrl: g.FotoUrl || '', Recurrente: bool_(g.Recurrente, false),
    Origen: g.Origen || '', Referencia: g.Referencia || '', Usuario: g.Usuario || '',
    Editable: !g.Origen || g.Origen === 'Manual' || g.Origen === 'Recurrente' };
}

/** Crea en el mes pedido las copias de los gastos marcados "repetir cada mes" (solo hasta el mes actual). */
function generarRecurrentes_(mes) {
  if (mes > mesActual_()) return 0;
  const todos = leerTabla_('Gastos');
  const base = todos.filter(function (g) { return bool_(g.Recurrente, false) && (!g.Origen || g.Origen === 'Manual') && mesDe_(g.Fecha) < mes; });
  let n = 0;
  base.forEach(function (g) {
    const ref = g.Id + '@' + mes;
    if (todos.some(function (x) { return x.Origen === 'Recurrente' && x.Referencia === ref; })) return;
    const dia = Math.min(Number(fechaCelda_(g.Fecha).slice(8, 10)) || 1, 28);
    const p = mes.split('-').map(Number);
    agregarFila_('Gastos', { Id: id_('G'), Fecha: new Date(p[0], p[1] - 1, dia, 9), Categoria: g.Categoria, Monto: num_(g.Monto),
      Descripcion: g.Descripcion, Recurrente: false, Origen: 'Recurrente', Referencia: ref, Usuario: 'Automático' });
    n++;
  });
  return n;
}

/** d = { mes: 'yyyy-MM' } */
function gastosList_(d) {
  const mes = mesValido_(d && d.mes);
  conLock_(function () { generarRecurrentes_(mes); });
  const items = leerTabla_('Gastos').filter(function (g) { return mesDe_(g.Fecha) === mes; }).map(gastoPublico_)
    .sort(function (a, b) { return b.Fecha.localeCompare(a.Fecha); });
  const porCat = {};
  items.forEach(function (g) { porCat[g.Categoria] = redondear_((porCat[g.Categoria] || 0) + g.Monto, 2); });
  return { mes: mes, items: items, total: redondear_(items.reduce(function (t, g) { return t + g.Monto; }, 0), 2),
    categorias: Object.keys(porCat).map(function (c) { return { categoria: c, total: porCat[c] }; }).sort(function (a, b) { return b.total - a.total; }),
    recurrentes: leerTabla_('Gastos').filter(function (g) { return bool_(g.Recurrente, false); }).map(gastoPublico_),
    lista: CATEGORIAS_GASTO };
}

/** d = { Id?, fecha?, categoria, monto, descripcion, foto?, recurrente } */
function gastoSave_(d, u) {
  const cat = CATEGORIAS_GASTO.indexOf(d.categoria) >= 0 ? d.categoria : null;
  if (!cat) throw new Error('Elige la categoría.');
  const monto = redondear_(d.monto, 2);
  if (!(monto > 0)) throw new Error('El monto debe ser mayor a 0.');
  const desc = String(d.descripcion || '').trim().slice(0, 200);
  if (desc.length < 2) throw new Error('Escribe una descripción (ej. "Luz de noviembre").');
  let fecha = new Date();
  if (d.fecha) { const f = fechaValida_(d.fecha); const p = f.split('-').map(Number); fecha = new Date(p[0], p[1] - 1, p[2], 12); }
  return conLock_(function () {
    const actual = d.Id ? leerTabla_('Gastos').filter(function (g) { return g.Id === d.Id; })[0] : null;
    if (d.Id && !actual) throw new Error('Gasto no encontrado.');
    if (actual && !gastoPublico_(actual).Editable) throw new Error('Este gasto se registró solo (rol de pago o técnico); cámbialo desde su módulo.');
    const datos = { Fecha: fecha, Categoria: cat, Monto: monto, Descripcion: desc, Recurrente: !!d.recurrente && (!actual || actual.Origen !== 'Recurrente'), Usuario: u.nombre };
    if (d.foto) {
      if (!/^data:image\/(jpeg|png|webp);base64,/.test(String(d.foto))) throw new Error('Foto no válida.');
      const f = guardarBase64_(d.foto, rutaPorFecha_('Comprobantes de gastos', fecha), 'Gasto_' + cat + '_' + Date.now() + '.jpg');
      datos.FotoId = f.id; datos.FotoUrl = f.url;
    }
    if (actual) { actualizarFila_('Gastos', actual._row, datos); return gastoPublico_(Object.assign({}, actual, datos)); }
    datos.Id = id_('G'); datos.Origen = 'Manual'; datos.Referencia = '';
    agregarFila_('Gastos', datos);
    return gastoPublico_(datos);
  });
}

function gastoBorrar_(d) {
  return conLock_(function () {
    const g = leerTabla_('Gastos').filter(function (x) { return x.Id === d.id; })[0];
    if (!g) throw new Error('Gasto no encontrado.');
    if (!gastoPublico_(g).Editable) throw new Error('Este gasto se registró solo (rol de pago o técnico); bórralo desde su módulo.');
    hoja_('Gastos').deleteRow(g._row);
    return { ok: true };
  });
}

/* ---------------- Resumen mensual: ganancia real ---------------- */

/** d = { mes: 'yyyy-MM' } */
function resumenMes_(d) {
  const mes = mesValido_(d && d.mes);
  conLock_(function () { generarRecurrentes_(mes); });
  const calc = function (m) {
    const ventas = leerTabla_('Ventas').filter(function (v) { return v.Estado !== 'Anulada' && mesDe_(v.Fecha) === m; });
    const nums = {};
    ventas.forEach(function (v) { nums[String(v.Numero)] = true; });
    const det = leerTabla_('VentaDetalle').filter(function (x) { return nums[String(x.Numero)]; });
    const totalVentas = ventas.reduce(function (t, v) { return t + num_(v.Total); }, 0);
    const costoVentas = det.reduce(function (t, x) { return t + num_(x.Costo) * num_(x.Cantidad); }, 0);
    // Servicios técnicos: lo cobrado y el costo de los repuestos usados (al costo actual del producto)
    const visitas = leerTabla_('Visitas').filter(function (v) { return mesDe_(v.Fecha) === m && v.Estado !== 'Anulada'; });
    const vids = {};
    visitas.forEach(function (v) { vids[v.Id] = true; });
    const costos = {};
    leerTabla_('Productos').forEach(function (p) { costos[String(p.Codigo).toUpperCase()] = num_(p.Costo); });
    const costoRep = leerTabla_('VisitaRepuestos').filter(function (r) { return vids[r.VisitaId]; })
      .reduce(function (t, r) { return t + (costos[String(r.Codigo).toUpperCase()] || 0) * num_(r.Cantidad); }, 0);
    const totalServicios = visitas.reduce(function (t, v) { return t + num_(v.Monto); }, 0);
    const otrosTec = leerTabla_('TecnicoMovs').filter(function (x) { return x.Tipo === 'Ingreso' && x.Origen !== 'Visita' && mesDe_(x.Fecha) === m; })
      .reduce(function (t, x) { return t + num_(x.Monto); }, 0);
    const gastos = leerTabla_('Gastos').filter(function (g) { return mesDe_(g.Fecha) === m; });
    const totalGastos = gastos.reduce(function (t, g) { return t + num_(g.Monto); }, 0);
    const porCat = {};
    gastos.forEach(function (g) { porCat[g.Categoria] = (porCat[g.Categoria] || 0) + num_(g.Monto); });
    const ingresos = totalVentas + totalServicios + otrosTec;
    const costo = costoVentas + costoRep;
    const bruta = ingresos - costo;
    const real = bruta - totalGastos;
    // Productos que más ganancia dejaron
    const porProd = {};
    det.forEach(function (x) {
      const k = String(x.Codigo);
      const p = porProd[k] = porProd[k] || { codigo: k, producto: x.Producto, cantidad: 0, venta: 0, ganancia: 0 };
      p.cantidad += num_(x.Cantidad); p.venta += num_(x.Total); p.ganancia += num_(x.Total) - num_(x.Costo) * num_(x.Cantidad);
    });
    const r2 = function (v) { return redondear_(v, 2); };
    // Diezmo: porcentaje de la GANANCIA de lo vendido (lo que entró menos lo que costaron los productos
    // y repuestos). Los gastos del local no se restan. Si no hubo ganancia, no hay diezmo.
    const pct = diezmoPct_();
    const baseDiezmo = Math.max(0, bruta);
    const diezmo = r2(baseDiezmo * pct / 100);
    const entregas = leerTabla_('Diezmos').filter(function (x) { return String(x.Mes).replace(/^'/, '') === m; });
    const entregado = r2(entregas.reduce(function (t, x) { return t + num_(x.Monto); }, 0));
    return {
      diezmo: { pct: pct, base: r2(baseDiezmo), monto: diezmo, entregado: entregado, pendiente: r2(Math.max(0, diezmo - entregado)),
        quedaDespues: r2(real - diezmo),
        entregas: entregas.map(function (x) { return { Id: x.Id, Fecha: fechaCelda_(x.Fecha), Monto: num_(x.Monto), Nota: x.Nota || '', Usuario: x.Usuario || '' }; })
          .sort(function (a, b) { return String(b.Fecha).localeCompare(String(a.Fecha)); }) },
      mes: m, notas: ventas.length, servicios: visitas.length,
      ventas: r2(totalVentas), costoVentas: r2(costoVentas), totalServicios: r2(totalServicios), costoRepuestos: r2(costoRep), otrosIngresosTec: r2(otrosTec),
      ingresos: r2(ingresos), costo: r2(costo), gananciaBruta: r2(bruta), gastos: r2(totalGastos), gananciaReal: r2(real),
      margen: ingresos > 0 ? redondear_(real / ingresos * 100, 1) : 0,
      gastosPorCategoria: Object.keys(porCat).map(function (c) { return { categoria: c, total: r2(porCat[c]) }; }).sort(function (a, b) { return b.total - a.total; }),
      topProductos: Object.keys(porProd).map(function (k) { const p = porProd[k]; p.venta = r2(p.venta); p.ganancia = r2(p.ganancia); p.cantidad = redondear_(p.cantidad, 3); return p; })
        .sort(function (a, b) { return b.ganancia - a.ganancia; }).slice(0, 8)
    };
  };
  const actual = calc(mes);
  actual.anterior = calc(mesSumar_(mes, -1));
  // Últimos 6 meses para el gráfico
  actual.historial = [];
  for (let i = 5; i >= 0; i--) {
    const m = mesSumar_(mes, -i);
    const c = i === 0 ? actual : i === 1 ? actual.anterior : calc(m);
    actual.historial.push({ mes: m, ingresos: c.ingresos, gastos: r2_(c.gastos + c.costo), gananciaReal: c.gananciaReal, diezmo: c.diezmo.monto, diezmoEntregado: c.diezmo.entregado });
  }
  return actual;
}
function r2_(v) { return redondear_(v, 2); }

/* ---------------- Diezmo ---------------- */

function diezmoPct_() {
  const v = Number(String(cfg_('DIEZMO_PCT', 10)).replace(',', '.'));
  return isFinite(v) && v >= 0 && v <= 100 ? v : 10;
}

/** d = { mes: 'yyyy-MM', monto, fecha?: 'yyyy-MM-dd', nota? } — registra un diezmo entregado. */
function diezmoRegistrar_(d, u) {
  const mes = mesValido_(d && d.mes);
  if (mes > mesActual_()) throw new Error('No se puede registrar el diezmo de un mes futuro.');
  const monto = redondear_(num_(String(d.monto == null ? '' : d.monto).replace(',', '.')), 2);
  if (!(monto > 0)) throw new Error('Escribe el monto entregado.');
  if (monto > 1000000) throw new Error('Revisa el monto.');
  const fecha = fechaPasada_(d.fecha);
  return conLock_(function () {
    const fila = { Id: id_('DZ'), Mes: mes, Fecha: fecha, Monto: monto, Nota: String(d.nota || '').trim().slice(0, 200), Usuario: u.nombre, Creado: new Date() };
    agregarFila_('Diezmos', fila);
    return { Id: fila.Id, Mes: mes, Monto: monto };
  });
}

function diezmoBorrar_(d) {
  return conLock_(function () {
    const x = leerTabla_('Diezmos').filter(function (r) { return String(r.Id) === String(d.id); })[0];
    if (!x) throw new Error('Registro no encontrado.');
    hoja_('Diezmos').deleteRow(x._row);
    return true;
  });
}

