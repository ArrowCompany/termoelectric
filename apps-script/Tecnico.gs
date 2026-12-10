/**
 * Tecnico.gs — App del técnico: clientes con sus equipos, agenda de mantenimientos,
 * visitas (fotos, repuestos del inventario, firma, PDF, WhatsApp) y caja del técnico
 * (ingresos y gastos en vivo).
 */

const TIPOS_EQUIPO = ['Split', 'Central', 'Ventana', 'Mini split', 'Cassette', 'Otro'];
const BTUS = ['12.000', '18.000', '24.000', '36.000', 'Otro'];
const TIPOS_SERVICIO = ['Instalación', 'Limpieza', 'Revisión técnica', 'Fuga de gas', 'Mantenimiento preventivo', 'Reparación', 'Otro'];
const CATEGORIAS_GASTO_TEC = ['Comida', 'Gasolina', 'Repuestos', 'Agua/bebidas', 'Implementos de trabajo', 'Otro'];

/* ---------------- Clientes y equipos ---------------- */

/** BTU como texto "12.000" (la hoja a veces lo convierte en el número 12 o 12000). */
function btuTxt_(v) {
  if (v === '' || v === null || v === undefined) return '';
  const t = String(v).replace(/^'/, '').trim();
  if (typeof v === 'number' || /^\d+$/.test(t)) {
    const x = Number(t);
    const n = x < 1000 ? Math.round(x * 1000) : Math.round(x);
    return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  }
  return t;
}

function equipoTexto_(q) {
  if (!q) return '';
  return [q.Tipo, btuTxt_(q.BTU) ? btuTxt_(q.BTU) + ' BTU' : '', q.Marca, q.Ubicacion ? '(' + q.Ubicacion + ')' : ''].filter(function (x) { return x; }).join(' ');
}

function equipoPublico_(q) {
  return { Id: q.Id, ClienteId: q.ClienteId, Tipo: q.Tipo || '', BTU: btuTxt_(q.BTU), Marca: q.Marca || '',
    Ubicacion: q.Ubicacion || '', Notas: q.Notas || '', Texto: equipoTexto_(q) };
}

function clienteTecPublico_(c) {
  return { Id: c.Id, Nombre: c.Nombre, WhatsApp: waLocal_(c.WhatsApp), Direccion: c.Direccion || '', Referencia: c.Referencia || '',
    Lat: c.Lat === '' ? null : num_(c.Lat), Lng: c.Lng === '' ? null : num_(c.Lng), Notas: c.Notas || '', Creado: c.Creado };
}

/** Clientes con sus equipos, última visita y próximo mantenimiento. */
function tecClientesList_() {
  const equipos = leerTabla_('Equipos');
  const visitas = leerTabla_('Visitas').filter(function (v) { return v.Estado !== 'Anulada'; });
  return leerTabla_('ClientesTec').map(function (c) {
    const o = clienteTecPublico_(c);
    o.equipos = equipos.filter(function (q) { return q.ClienteId === c.Id; }).map(equipoPublico_);
    const vs = visitas.filter(function (v) { return v.ClienteId === c.Id; }).sort(function (a, b) { return String(b.Fecha).localeCompare(String(a.Fecha)); });
    o.visitas = vs.length;
    o.ultimaVisita = vs[0] ? String(vs[0].Fecha) : '';
    o.total = redondear_(vs.reduce(function (s, v) { return s + num_(v.Monto); }, 0), 2);
    return o;
  }).sort(function (a, b) { return String(b.ultimaVisita || b.Creado).localeCompare(String(a.ultimaVisita || a.Creado)); });
}

function tecClienteSave_(d) {
  const nombre = String(d.Nombre || '').trim();
  if (!nombre) throw new Error('Escribe el nombre del cliente.');
  const wa = soloDigitos_(d.WhatsApp);
  if (wa && (waNorm_(wa).length < 11 || waNorm_(wa).length > 15)) throw new Error('El WhatsApp no es válido. Ej.: 0991234567');
  return conLock_(function () {
    const todos = leerTabla_('ClientesTec');
    const actual = d.Id ? todos.filter(function (c) { return c.Id === d.Id; })[0] : null;
    if (d.Id && !actual) throw new Error('Cliente no encontrado.');
    if (wa) {
      const dup = todos.filter(function (c) { return c !== actual && c.WhatsApp && waNorm_(c.WhatsApp) === waNorm_(wa); })[0];
      if (dup) throw new Error('Ya existe un cliente con ese WhatsApp: ' + dup.Nombre + '.');
    }
    const lat = d.Lat === '' || d.Lat === null || d.Lat === undefined ? '' : Number(d.Lat);
    const lng = d.Lng === '' || d.Lng === null || d.Lng === undefined ? '' : Number(d.Lng);
    const datos = { Nombre: nombre, WhatsApp: wa, Direccion: String(d.Direccion || '').trim(), Referencia: String(d.Referencia || '').trim(),
      Lat: isFinite(lat) ? lat : '', Lng: isFinite(lng) ? lng : '', Notas: String(d.Notas || '').trim() };
    if (actual) { actualizarFila_('ClientesTec', actual._row, datos); return clienteTecPublico_(Object.assign({}, actual, datos)); }
    datos.Id = id_('CT'); datos.Creado = new Date();
    agregarFila_('ClientesTec', datos);
    datos.Creado = ahoraIso_();
    return clienteTecPublico_(datos);
  });
}

function tecEquipoSave_(d) {
  if (!d.ClienteId) throw new Error('Falta el cliente.');
  if (TIPOS_EQUIPO.indexOf(d.Tipo) === -1) throw new Error('Elige el tipo de equipo.');
  return conLock_(function () {
    if (!leerTabla_('ClientesTec').filter(function (c) { return c.Id === d.ClienteId; })[0]) throw new Error('Cliente no encontrado.');
    const datos = { ClienteId: d.ClienteId, Tipo: d.Tipo, BTU: "'" + String(d.BTU || '').trim(), Marca: String(d.Marca || '').trim(),
      Ubicacion: String(d.Ubicacion || '').trim(), Notas: String(d.Notas || '').trim() };
    if (d.Id) {
      const q = leerTabla_('Equipos').filter(function (x) { return x.Id === d.Id; })[0];
      if (!q) throw new Error('Equipo no encontrado.');
      actualizarFila_('Equipos', q._row, datos);
      return equipoPublico_(Object.assign({ Id: d.Id }, datos));
    }
    datos.Id = id_('EQ');
    agregarFila_('Equipos', datos);
    return equipoPublico_(datos);
  });
}

/* ---------------- Agenda de mantenimientos ---------------- */

/**
 * Agenda del técnico: eventos programados (citas) + próximos mantenimientos que dejó cada visita.
 * El técnico ve lo suyo (y las citas sin técnico asignado); el admin ve todo.
 */
function tecAgenda_(d, u) {
  d = d || {};
  const esTec = u && u.rol === 'tecnico';
  const filtroTec = esTec ? u.usuario : (d.tecnico || '');
  const hoy = Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd');
  const clientes = {}; leerTabla_('ClientesTec').forEach(function (c) { clientes[c.Id] = c; });
  const equipos = {}; leerTabla_('Equipos').forEach(function (q) { equipos[q.Id] = q; });
  const diasA = function (f) { return Math.round((new Date(f + 'T12:00:00') - new Date(hoy + 'T12:00:00')) / 86400000); };
  const base = function (c, q, equipoTxt) {
    return { clienteId: c.Id, cliente: c.Nombre, whatsapp: waLocal_(c.WhatsApp), direccion: c.Direccion || '', referencia: c.Referencia || '',
      lat: c.Lat === '' ? null : num_(c.Lat), lng: c.Lng === '' ? null : num_(c.Lng),
      equipoId: q ? q.Id : '', equipo: q ? equipoTexto_(q) : (equipoTxt || '') };
  };

  // 1) Citas programadas pendientes
  const citas = leerTabla_('AgendaTec').filter(function (e) {
    if ((e.Estado || 'Pendiente') !== 'Pendiente') return false;
    if (filtroTec && e.Tecnico && e.Tecnico !== filtroTec) return false;
    return !!clientes[e.ClienteId];
  }).map(function (e) {
    const f = fechaCelda_(e.Fecha), dias = diasA(f);
    return Object.assign(base(clientes[e.ClienteId], equipos[e.EquipoId], e.Equipo), {
      tipo: 'cita', id: e.Id, fecha: f, hora: horaTexto_(String(e.Hora).replace(/^'/, '')), dias: dias, vencida: f < hoy, hoy: f === hoy,
      tipoServicio: e.TipoServicio || '', nota: e.Nota || '', tecnico: e.Tecnico || '', tecnicoNombre: e.TecnicoNombre || '' });
  });
  const conCita = {};
  citas.forEach(function (c) { conCita[c.equipoId || ('C:' + c.clienteId)] = true; });

  // 2) Próximo mantenimiento según la última visita de cada equipo (o cliente)
  const ultima = {};
  leerTabla_('Visitas').filter(function (v) { return v.Estado !== 'Anulada'; }).forEach(function (v) {
    const k = v.EquipoId || ('C:' + v.ClienteId);
    if (!ultima[k] || String(v.Fecha) > String(ultima[k].Fecha)) ultima[k] = v;
  });
  const mant = Object.keys(ultima).map(function (k) { return ultima[k]; })
    .filter(function (v) {
      return v.ProximaVisita && clientes[v.ClienteId] && !conCita[v.EquipoId || ('C:' + v.ClienteId)] &&
        (!filtroTec || v.Tecnico === filtroTec);
    })
    .map(function (v) {
      const f = String(v.ProximaVisita).slice(0, 10), dias = diasA(f);
      return Object.assign(base(clientes[v.ClienteId], equipos[v.EquipoId], v.Equipo), {
        tipo: 'mantenimiento', id: v.Id, fecha: f, hora: '', dias: dias, vencida: f < hoy, hoy: f === hoy,
        tipoServicio: 'Mantenimiento preventivo', nota: '', ultimoServicio: v.TipoServicio, ultimaFecha: String(v.Fecha).slice(0, 10),
        visitaId: v.Id, tecnico: v.Tecnico || '', tecnicoNombre: v.TecnicoNombre || v.Tecnico || '' });
    });

  const items = citas.concat(mant).sort(function (a, b) {
    return a.fecha.localeCompare(b.fecha) || String(a.hora || '99').localeCompare(String(b.hora || '99'));
  });
  return { hoy: hoy, items: items, vencidas: items.filter(function (x) { return x.vencida; }).length,
    hoyCant: items.filter(function (x) { return x.hoy; }).length };
}

/** Fecha 'yyyy-MM-dd' desde una celda (texto, texto con apóstrofo o Date). */
function fechaCelda_(v) {
  if (v instanceof Date) return Utilities.formatDate(v, TZ, 'yyyy-MM-dd');
  return String(v || '').replace(/^'/, '').slice(0, 10);
}

/**
 * Resumen por técnico (mes actual): visitas, ingresos, gastos, balance y agenda.
 * El técnico recibe solo el suyo; el admin, uno por técnico.
 */
function tecResumen_(d, u) {
  const hoy = Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd'), mes = hoy.slice(0, 7);
  const lista = u.rol === 'tecnico' ? [{ usuario: u.usuario, nombre: u.nombre }] : tecTecnicos_();
  const visitas = leerTabla_('Visitas').filter(function (v) { return v.Estado !== 'Anulada'; });
  const movs = leerTabla_('TecnicoMovs');
  return lista.map(function (t) {
    const vm = visitas.filter(function (v) { return v.Tecnico === t.usuario && String(v.Fecha).slice(0, 7) === mes; });
    const mm = movs.filter(function (m) { return m.Tecnico === t.usuario && String(m.Fecha).slice(0, 7) === mes; });
    const ing = redondear_(mm.filter(function (m) { return m.Tipo === 'Ingreso'; }).reduce(function (s, m) { return s + num_(m.Monto); }, 0), 2);
    const gas = redondear_(mm.filter(function (m) { return m.Tipo === 'Gasto'; }).reduce(function (s, m) { return s + num_(m.Monto); }, 0), 2);
    const ag = tecAgenda_({ tecnico: t.usuario }, { rol: 'admin' });
    const ult = visitas.filter(function (v) { return v.Tecnico === t.usuario; }).sort(function (a, b) { return String(b.Fecha).localeCompare(String(a.Fecha)); })[0];
    return { usuario: t.usuario, nombre: t.nombre, visitasMes: vm.length, ingresos: ing, gastos: gas, balance: redondear_(ing - gas, 2),
      agendaHoy: ag.hoyCant, vencidas: ag.vencidas, proximos: ag.items.length,
      ultima: ult ? { fecha: String(ult.Fecha), cliente: ult.Cliente, servicio: ult.TipoServicio } : null };
  });
}

/** Crear o editar una cita. d = { Id?, clienteId, equipoId, fecha, hora, tipoServicio, nota, tecnico (solo admin) } */
function tecEventoSave_(d, u) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(d.fecha || ''))) throw new Error('Elige la fecha.');
  const hora = d.hora ? minutos_(d.hora) : null;
  if (d.hora && hora === null) throw new Error('Hora no válida.');
  if (d.tipoServicio && TIPOS_SERVICIO.indexOf(d.tipoServicio) === -1) throw new Error('Tipo de servicio no válido.');
  return conLock_(function () {
    const c = leerTabla_('ClientesTec').filter(function (x) { return x.Id === d.clienteId; })[0];
    if (!c) throw new Error('Elige el cliente.');
    const q = d.equipoId ? leerTabla_('Equipos').filter(function (x) { return x.Id === d.equipoId && x.ClienteId === c.Id; })[0] : null;
    let tec = u.usuario, tecNom = u.nombre;
    if (u.rol === 'admin') {
      const t = d.tecnico ? tecTecnicos_().filter(function (x) { return x.usuario === d.tecnico; })[0] : null;
      tec = t ? t.usuario : ''; tecNom = t ? t.nombre : '';
    }
    const datos = { Fecha: "'" + d.fecha, Hora: hora === null ? '' : "'" + hhmm_(hora), Tecnico: tec, TecnicoNombre: tecNom,
      ClienteId: c.Id, Cliente: c.Nombre, EquipoId: q ? q.Id : '', Equipo: q ? equipoTexto_(q) : '',
      TipoServicio: d.tipoServicio || '', Nota: String(d.nota || '').trim().slice(0, 500) };
    if (d.Id) {
      const e = leerTabla_('AgendaTec').filter(function (x) { return x.Id === d.Id; })[0];
      if (!e) throw new Error('Evento no encontrado.');
      if (u.rol === 'tecnico' && e.Tecnico && e.Tecnico !== u.usuario) throw new Error('Este evento es de otro técnico.');
      actualizarFila_('AgendaTec', e._row, datos);
      return { Id: d.Id };
    }
    datos.Id = id_('AG'); datos.Estado = 'Pendiente'; datos.VisitaId = ''; datos.Creado = new Date(); datos.CreadoPor = u.nombre;
    agregarFila_('AgendaTec', datos);
    return { Id: datos.Id };
  });
}

/** d = { id, estado: 'Cancelada' | 'Hecha' | 'Pendiente', visitaId } */
function tecEventoEstado_(d, u) {
  if (['Cancelada', 'Hecha', 'Pendiente'].indexOf(d.estado) === -1) throw new Error('Estado no válido.');
  return conLock_(function () {
    const e = leerTabla_('AgendaTec').filter(function (x) { return x.Id === d.id; })[0];
    if (!e) throw new Error('Evento no encontrado.');
    if (u.rol === 'tecnico' && e.Tecnico && e.Tecnico !== u.usuario) throw new Error('Este evento es de otro técnico.');
    actualizarFila_('AgendaTec', e._row, { Estado: d.estado, VisitaId: d.visitaId || e.VisitaId || '' });
    return { ok: true };
  });
}

/* ---------------- Visitas ---------------- */

function sumarMeses_(fecha, n) {
  const d = new Date(fecha.getFullYear(), fecha.getMonth() + n, fecha.getDate(), 12);
  return Utilities.formatDate(d, TZ, 'yyyy-MM-dd');
}

function visitaPublica_(v, repuestos) {
  return {
    Id: v.Id, Fecha: v.Fecha, Tecnico: v.Tecnico, TecnicoNombre: v.TecnicoNombre || v.Tecnico, ClienteId: v.ClienteId, Cliente: v.Cliente,
    WhatsApp: waLocal_(v.WhatsApp), EquipoId: v.EquipoId || '', Equipo: v.Equipo || '', TipoServicio: v.TipoServicio,
    Observaciones: v.Observaciones || '', ManoObra: num_(v.ManoObra), Repuestos: num_(v.Repuestos), Monto: num_(v.Monto),
    Metodo: v.Metodo || '', FotosUrls: String(v.FotosUrls || '').split('\n').filter(function (x) { return x; }),
    FirmaUrl: v.FirmaUrl || '', PdfId: v.PdfId || '', PdfUrl: v.PdfUrl || '',
    ProximaVisita: v.ProximaVisita ? String(v.ProximaVisita).slice(0, 10) : '', IntervaloMeses: v.IntervaloMeses || '',
    Estado: v.Estado || 'Realizada', repuestos: repuestos || undefined
  };
}

function repuestosVisita_(id) {
  return leerTabla_('VisitaRepuestos').filter(function (r) { return r.VisitaId === id; })
    .map(function (r) { return { Codigo: String(r.Codigo), Producto: r.Producto, Cantidad: num_(r.Cantidad), Precio: num_(r.Precio),
      Total: redondear_(num_(r.Cantidad) * num_(r.Precio), 2) }; });
}

/** d = { clienteId, desde, hasta, tecnico, limite }. El técnico ve solo sus visitas. */
function tecVisitasList_(d, u) {
  const tecnico = u.rol === 'tecnico' ? u.usuario : (d.tecnico || '');
  const items = leerTabla_('Visitas').filter(function (v) {
    const dia = String(v.Fecha).slice(0, 10);
    if (d.desde && dia < d.desde) return false;
    if (d.hasta && dia > d.hasta) return false;
    if (d.clienteId && v.ClienteId !== d.clienteId) return false;
    if (tecnico && v.Tecnico !== tecnico) return false;
    return true;
  }).sort(function (a, b) { return String(b.Fecha).localeCompare(String(a.Fecha)); });
  return { cantidad: items.length, total: redondear_(items.reduce(function (s, v) { return s + num_(v.Monto); }, 0), 2),
    items: items.slice(0, Number(d.limite) || 200).map(function (v) { return visitaPublica_(v); }) };
}

function tecVisitaGet_(d) {
  const v = leerTabla_('Visitas').filter(function (x) { return x.Id === d.id; })[0];
  if (!v) throw new Error('Visita no encontrada.');
  return visitaPublica_(v, repuestosVisita_(v.Id));
}

/**
 * Guardar visita.
 * d = { clienteId, equipoId, tipoServicio, observaciones, fotos:[dataURL], repuestos:[{codigo,cantidad,precio}],
 *       manoObra, metodo, firma: dataURL, intervalo: 0|3|4|5|10|'otro', proxima: 'yyyy-MM-dd' }
 */
function tecVisitaCrear_(d, u) {
  if (TIPOS_SERVICIO.indexOf(d.tipoServicio) === -1) throw new Error('Elige el tipo de servicio.');
  const metodo = METODOS_PAGO.indexOf(d.metodo) >= 0 ? d.metodo : null;
  const manoObra = redondear_(d.manoObra, 2);
  if (manoObra < 0) throw new Error('El monto no puede ser negativo.');
  const fotos = (d.fotos || []).filter(function (f) { return /^data:image\//.test(String(f)); }).slice(0, 6);
  if (!/^data:image\/png;base64,/.test(String(d.firma || ''))) throw new Error('Falta la firma del cliente.');

  const ahora = new Date();
  let proxima = '';
  const intervalo = String(d.intervalo || '0');
  if (intervalo === 'otro') {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(d.proxima || ''))) throw new Error('Elige la fecha del próximo mantenimiento.');
    proxima = d.proxima;
  } else if (Number(intervalo) > 0) {
    proxima = sumarMeses_(ahora, Number(intervalo));
  }

  const lineas = [];
  (d.repuestos || []).forEach(function (r) {
    const codigo = String(r.codigo || '').trim().toUpperCase(), cant = redondear_(r.cantidad, 3), precio = redondear_(r.precio, 2);
    if (!codigo) return;
    if (!(cant > 0)) throw new Error('Cantidad no válida para ' + codigo + '.');
    if (precio < 0) throw new Error('Precio no válido para ' + codigo + '.');
    lineas.push({ codigo: codigo, cantidad: cant, precio: precio });
  });

  const res = conLock_(function () {
    const c = leerTabla_('ClientesTec').filter(function (x) { return x.Id === d.clienteId; })[0];
    if (!c) throw new Error('Elige el cliente.');
    const q = d.equipoId ? leerTabla_('Equipos').filter(function (x) { return x.Id === d.equipoId && x.ClienteId === c.Id; })[0] : null;
    if (d.equipoId && !q) throw new Error('El equipo no pertenece a este cliente.');

    // Validar stock de todos los repuestos antes de descontar
    const productos = leerTabla_('Productos'), usado = {};
    const det = lineas.map(function (l) {
      const p = productos.filter(function (x) { return String(x.Codigo).toUpperCase() === l.codigo && bool_(x.Activo, true); })[0];
      if (!p) throw new Error('Repuesto no encontrado: ' + l.codigo);
      usado[l.codigo] = redondear_((usado[l.codigo] || 0) + l.cantidad, 3);
      if (num_(p.Stock) < usado[l.codigo]) throw new Error('Stock insuficiente de "' + p.Nombre + '". Disponible: ' + cantidad_(p.Stock) + ' ' + abrevUnidad_(p.Unidad) + '.');
      return { p: p, cantidad: l.cantidad, precio: l.precio };
    });
    const totalRep = redondear_(det.reduce(function (s, x) { return s + x.cantidad * x.precio; }, 0), 2);
    const total = redondear_(manoObra + totalRep, 2);
    if (total > 0 && !metodo) throw new Error('Elige el método de pago.');

    const id = 'S-' + siguienteCorrelativo_('CORRELATIVO_SERVICIO', 6);
    const alertas = [];
    det.forEach(function (x) {
      const r = moverStock_({ p: x.p, codigo: x.p.Codigo, tipo: 'Servicio', cantidad: x.cantidad, referencia: 'Servicio ' + id, usuario: u.nombre });
      if (r.alerta) alertas.push(r.alerta);
      agregarFila_('VisitaRepuestos', { VisitaId: id, Codigo: x.p.Codigo, Producto: x.p.Nombre, Cantidad: x.cantidad, Precio: x.precio });
    });
    const v = {
      Id: id, Fecha: ahora, Tecnico: u.usuario, TecnicoNombre: u.nombre, ClienteId: c.Id, Cliente: c.Nombre, WhatsApp: c.WhatsApp,
      EquipoId: q ? q.Id : '', Equipo: q ? equipoTexto_(q) : '', TipoServicio: d.tipoServicio,
      Observaciones: String(d.observaciones || '').trim().slice(0, 2000), ManoObra: manoObra, Repuestos: totalRep, Monto: total,
      Metodo: total > 0 ? metodo : '', FotosIds: '', FotosUrls: '', FirmaId: '', FirmaUrl: '', PdfId: '', PdfUrl: '',
      ProximaVisita: proxima, IntervaloMeses: intervalo === 'otro' ? 'otro' : (Number(intervalo) || ''), Estado: 'Realizada'
    };
    agregarFila_('Visitas', v);
    // Ingreso automático en la caja del técnico
    if (total > 0) {
      agregarFila_('TecnicoMovs', { Id: id_('TM'), Fecha: ahora, Tecnico: u.usuario, TecnicoNombre: u.nombre, Tipo: 'Ingreso',
        Categoria: 'Servicio', Descripcion: d.tipoServicio + ' · ' + c.Nombre, Monto: total, Origen: 'Visita', Referencia: id });
    }
    v.Fecha = fechaIso_(ahora);
    return { v: v, cliente: c, equipo: q, det: det, alertas: alertas };
  });

  // Fotos, firma y PDF (fuera del bloqueo: pueden tardar)
  const avisos = [];
  const v = res.v;
  const ruta = rutaPorFecha_('Servicios técnicos', ahora);
  const fotosIds = [], fotosUrls = [];
  fotos.forEach(function (f, i) {
    try { const x = guardarBase64_(f, ruta, v.Id + ' foto ' + (i + 1) + '.jpg'); fotosIds.push(x.id); fotosUrls.push(x.url); }
    catch (e) { avisos.push('No se pudo guardar la foto ' + (i + 1) + '.'); }
  });
  let firma = null;
  try { firma = guardarBase64_(d.firma, ruta, v.Id + ' firma.png'); } catch (e) { avisos.push('No se pudo guardar la firma.'); }
  Object.assign(v, { FotosIds: fotosIds.join('\n'), FotosUrls: fotosUrls.join('\n'), FirmaId: firma ? firma.id : '', FirmaUrl: firma ? firma.url : '' });
  try {
    const rep = res.det.map(function (x) { return { Codigo: x.p.Codigo, Producto: x.p.Nombre, Cantidad: x.cantidad, Precio: x.precio, Total: redondear_(x.cantidad * x.precio, 2) }; });
    const f = pdfCrear_(servicioHtml_(visitaPublica_(v, rep), res.cliente, fotos, d.firma), ruta, 'Servicio ' + v.Id + ' - ' + res.cliente.Nombre);
    v.PdfId = f.id; v.PdfUrl = f.url;
  } catch (e) { avisos.push('La visita se guardó, pero no se pudo crear el PDF: ' + (e.message || e)); }
  conLock_(function () {
    const fila = leerTabla_('Visitas').filter(function (x) { return x.Id === v.Id; })[0];
    if (fila) actualizarFila_('Visitas', fila._row, { FotosIds: v.FotosIds, FotosUrls: v.FotosUrls, FirmaId: v.FirmaId, FirmaUrl: v.FirmaUrl, PdfId: v.PdfId, PdfUrl: v.PdfUrl });
  });
  if (d.eventoId) {
    try { tecEventoEstado_({ id: d.eventoId, estado: 'Hecha', visitaId: v.Id }, u); } catch (e) { avisos.push('No se pudo cerrar el evento de la agenda.'); }
  }
  const pub = visitaPublica_(v, repuestosVisita_(v.Id));
  return { visita: pub, alertas: res.alertas, aviso: avisos.join(' '), mensaje: mensajeServicio_(pub) };
}

function mensajeServicio_(v) {
  const neg = cfg_('NEGOCIO_NOMBRE', 'TERMOELECTRIC');
  return 'Hola ' + String(v.Cliente).split(' ')[0] + ' 👋\nGracias por confiar en *' + neg + '* ⚡\n\n' +
    '🔧 Servicio: ' + v.TipoServicio + (v.Equipo ? '\n❄️ Equipo: ' + v.Equipo : '') +
    (v.Monto > 0 ? '\n💵 Total: ' + dinero_(v.Monto) : '') +
    (v.ProximaVisita ? '\n📅 Próximo mantenimiento: ' + fechaTxt_(v.ProximaVisita) : '') +
    (v.PdfUrl ? '\n\nReporte del servicio:\n' + v.PdfUrl : '') + '\n\nCualquier consulta, estamos para servirle.';
}

/** Vuelve a crear el PDF (lee fotos y firma desde Drive). */
function tecVisitaPdf_(d) {
  const v = leerTabla_('Visitas').filter(function (x) { return x.Id === d.id; })[0];
  if (!v) throw new Error('Visita no encontrada.');
  const c = leerTabla_('ClientesTec').filter(function (x) { return x.Id === v.ClienteId; })[0] || { Nombre: v.Cliente };
  const aData = function (id) {
    try { const b = DriveApp.getFileById(id).getBlob(); return 'data:' + b.getContentType() + ';base64,' + Utilities.base64Encode(b.getBytes()); }
    catch (e) { return ''; }
  };
  const fotos = String(v.FotosIds || '').split('\n').filter(function (x) { return x; }).map(aData).filter(function (x) { return x; });
  const firma = v.FirmaId ? aData(v.FirmaId) : '';
  const fecha = new Date(String(v.Fecha));
  const f = pdfCrear_(servicioHtml_(visitaPublica_(v, repuestosVisita_(v.Id)), c, fotos, firma),
    rutaPorFecha_('Servicios técnicos', isNaN(fecha) ? new Date() : fecha), 'Servicio ' + v.Id + ' - ' + v.Cliente);
  conLock_(function () {
    const fila = leerTabla_('Visitas').filter(function (x) { return x.Id === v.Id; })[0];
    if (fila) actualizarFila_('Visitas', fila._row, { PdfId: f.id, PdfUrl: f.url });
  });
  return { PdfId: f.id, PdfUrl: f.url };
}

function servicioHtml_(v, c, fotos, firma) {
  const C = PDF_COL;
  const rep = v.repuestos || [];
  const fotosHtml = fotos.length ? pdfFranja_('EVIDENCIAS FOTOGRÁFICAS') +
    '<table cellspacing="0" cellpadding="0" style="margin-top:6px"><tr>' + fotos.map(function (f, i) {
      return (i && i % 3 === 0 ? '</tr><tr>' : '') + '<td style="padding:4px"><img src="' + f + '" width="170" style="width:170px;max-height:200px"></td>';
    }).join('') + '</tr></table>' : '';
  const cuerpo =
    pdfFranja_('INFORMACIÓN DEL CLIENTE') +
    pdfDatos_(pdfFila_('Nombre', '<b>' + esc_(v.Cliente) + '</b>') + pdfFila_('WhatsApp', esc_(v.WhatsApp || '—')) +
      pdfFila_('Dirección', esc_([c.Direccion, c.Referencia].filter(function (x) { return x; }).join(' · ') || '—'))) +
    pdfFranja_('SERVICIO') +
    pdfDatos_(pdfFila_('Tipo', '<b>' + esc_(v.TipoServicio) + '</b>') + pdfFila_('Equipo', esc_(v.Equipo || '—')) +
      pdfFila_('Fecha', esc_(fechaTxt_(v.Fecha, true))) + pdfFila_('Técnico', esc_(v.TecnicoNombre || '')) +
      (v.ProximaVisita ? pdfFila_('Próximo mantenimiento', '<b>' + esc_(fechaTxt_(v.ProximaVisita)) + '</b>') : '')) +
    pdfFranja_('OBSERVACIONES / TRABAJO REALIZADO') +
    '<div style="padding:6px 8px;font-size:11.5px;white-space:pre-wrap">' + esc_(v.Observaciones || '—') + '</div>' +
    (rep.length ? pdfFranja_('REPUESTOS USADOS') + pdfTabla_([{ t: 'CANT.', a: 'center', w: '60px' }, { t: 'REPUESTO' }, { t: 'P. UNIT.', a: 'right', w: '80px' }, { t: 'TOTAL', a: 'right', w: '80px' }],
      rep.map(function (r) { return [cantidad_(r.Cantidad), esc_(r.Producto) + '<br><span style="color:' + C.GRIS + ';font-size:9.5px">' + esc_(r.Codigo) + '</span>', dinero_(r.Precio), '<b>' + dinero_(r.Total) + '</b>']; })) : '') +
    pdfFranja_('PAGO') +
    pdfDatos_((rep.length ? pdfFila_('Mano de obra', dinero_(v.ManoObra)) + pdfFila_('Repuestos', dinero_(v.Repuestos)) : '') +
      pdfFila_('Método de pago', esc_(v.Metodo || '—'))) +
    pdfTotal_('TOTAL', dinero_(v.Monto)) +
    fotosHtml +
    pdfFranja_('FIRMA DEL CLIENTE') +
    (firma ? '<div style="padding:8px"><img src="' + firma + '" width="240" style="width:240px;height:auto"></div>' : '<div style="padding:8px">—</div>') +
    '<div style="margin-left:8px;width:260px;border-top:1px solid #444;font-size:10px;padding-top:4px">' + esc_(v.Cliente) + '</div>';
  return pdfDocumento_('REPORTE DE SERVICIO', v.Id, fechaTxt_(v.Fecha, true), cuerpo, 'Reporte de servicio técnico generado por el sistema de ' + cfg_('NEGOCIO_NOMBRE', 'TERMOELECTRIC'));
}

/* ---------------- Caja del técnico (ingresos y gastos) ---------------- */

function movPublico_(m) {
  return { Id: m.Id, Fecha: m.Fecha, Tecnico: m.Tecnico, TecnicoNombre: m.TecnicoNombre || m.Tecnico, Tipo: m.Tipo,
    Categoria: m.Categoria || '', Descripcion: m.Descripcion || '', Monto: num_(m.Monto), FotoUrl: m.FotoUrl || '',
    Origen: m.Origen || 'Manual', Referencia: m.Referencia || '' };
}

/** d = { desde, hasta, tecnico }. El técnico solo ve lo suyo; el admin puede filtrar. */
function cajaList_(d, u) {
  const hoy = Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd');
  const desde = d.desde || hoy, hasta = d.hasta || hoy;
  const tecnico = u.rol === 'tecnico' ? u.usuario : (d.tecnico || '');
  const todos = leerTabla_('TecnicoMovs').filter(function (m) { return !tecnico || m.Tecnico === tecnico; });
  const tot = function (lista) {
    const ing = redondear_(lista.filter(function (m) { return m.Tipo === 'Ingreso'; }).reduce(function (s, m) { return s + num_(m.Monto); }, 0), 2);
    const gas = redondear_(lista.filter(function (m) { return m.Tipo === 'Gasto'; }).reduce(function (s, m) { return s + num_(m.Monto); }, 0), 2);
    return { ingresos: ing, gastos: gas, balance: redondear_(ing - gas, 2), cantidad: lista.length };
  };
  const rango = todos.filter(function (m) { const k = String(m.Fecha).slice(0, 10); return k >= desde && k <= hasta; })
    .sort(function (a, b) { return String(b.Fecha).localeCompare(String(a.Fecha)); });
  const mes = hoy.slice(0, 7);
  return {
    desde: desde, hasta: hasta, totales: tot(rango), items: rango.slice(0, 400).map(movPublico_),
    hoy: tot(todos.filter(function (m) { return String(m.Fecha).slice(0, 10) === hoy; })),
    mes: tot(todos.filter(function (m) { return String(m.Fecha).slice(0, 7) === mes; }))
  };
}

/** d = { tipo: 'Ingreso'|'Gasto', categoria, descripcion, monto, foto } */
function cajaAgregar_(d, u) {
  const tipo = d.tipo === 'Gasto' ? 'Gasto' : d.tipo === 'Ingreso' ? 'Ingreso' : null;
  if (!tipo) throw new Error('Elige Ingreso o Gasto.');
  const monto = redondear_(d.monto, 2);
  if (!(monto > 0)) throw new Error('Escribe el monto.');
  const desc = String(d.descripcion || '').trim().slice(0, 300);
  if (!desc) throw new Error('Escribe una descripción (ej. "Flete: llevar un aire").');
  let categoria = String(d.categoria || '').trim();
  if (tipo === 'Gasto' && CATEGORIAS_GASTO_TEC.indexOf(categoria) === -1) throw new Error('Elige la categoría del gasto.');
  if (tipo === 'Ingreso') categoria = categoria || 'Otro ingreso';
  const ahora = new Date();
  let foto = null;
  if (d.foto) foto = guardarBase64_(d.foto, rutaPorFecha_('Caja técnico', ahora), tipo + ' ' + u.nombre + ' ' + Utilities.formatDate(ahora, TZ, 'yyyy-MM-dd HH.mm') + '.jpg');
  return conLock_(function () {
    const m = { Id: id_('TM'), Fecha: ahora, Tecnico: u.usuario, TecnicoNombre: u.nombre, Tipo: tipo, Categoria: categoria,
      Descripcion: desc, Monto: monto, FotoId: foto ? foto.id : '', FotoUrl: foto ? foto.url : '', Origen: 'Manual', Referencia: '' };
    agregarFila_('TecnicoMovs', m);
    // Los gastos del técnico también suman a Gastos del local
    if (tipo === 'Gasto') {
      const catLocal = ['Comida', 'Gasolina'].indexOf(categoria) >= 0 ? categoria : 'Otro';
      agregarFila_('Gastos', { Id: id_('G'), Fecha: ahora, Categoria: catLocal, Monto: monto,
        Descripcion: 'Técnico ' + u.nombre + ' · ' + categoria + ': ' + desc, FotoId: m.FotoId, FotoUrl: m.FotoUrl,
        Recurrente: false, Origen: 'Tecnico', Referencia: m.Id, Usuario: u.nombre });
    }
    m.Fecha = fechaIso_(ahora);
    return movPublico_(m);
  });
}

/** Borra un registro manual (por si se equivocó). El técnico solo los suyos y solo del día. */
function cajaBorrar_(d, u) {
  return conLock_(function () {
    const m = leerTabla_('TecnicoMovs').filter(function (x) { return x.Id === d.id; })[0];
    if (!m) throw new Error('Registro no encontrado.');
    if ((m.Origen || 'Manual') !== 'Manual') throw new Error('Este ingreso viene de una visita; no se borra aquí.');
    if (u.rol === 'tecnico') {
      if (m.Tecnico !== u.usuario) throw new Error('Solo puedes borrar tus registros.');
      if (String(m.Fecha).slice(0, 10) !== Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd')) throw new Error('Solo puedes borrar registros de hoy. Pide al administrador.');
    }
    hoja_('TecnicoMovs').deleteRow(m._row);
    const g = leerTabla_('Gastos').filter(function (x) { return x.Origen === 'Tecnico' && x.Referencia === m.Id; })[0];
    if (g) hoja_('Gastos').deleteRow(g._row);
    return { ok: true };
  });
}

/** Técnicos (para el filtro del supervisor). */
function tecTecnicos_() {
  return leerTabla_('Usuarios').filter(function (x) { return x.Rol === 'tecnico' && bool_(x.Activo, true); })
    .map(function (x) { return { usuario: String(x.Usuario).toLowerCase(), nombre: x.Nombre }; });
}

/** Listas para los formularios. */
function tecCatalogos_() {
  return { tiposEquipo: TIPOS_EQUIPO, btus: BTUS, tiposServicio: TIPOS_SERVICIO, categoriasGasto: CATEGORIAS_GASTO_TEC, metodos: METODOS_PAGO };
}
