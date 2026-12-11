/**
 * Empleados.gs — Empleados, marcas de entrada/salida (foto + GPS + hora del servidor),
 * tabla semanal (horas, horas extra, atrasos) y rol de pago en PDF.
 *
 * Los empleados NO son usuarios del sistema: marcan en /empleados/ con su propio PIN.
 */

const DIAS_SEMANA = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];

/* ---------------- Utilidades de horas ---------------- */

/** "08:00" → 480 minutos. Acepta "8:00", "08:00:00" o una fecha de la hoja. */
function minutos_(h) {
  if (h instanceof Date) return h.getHours() * 60 + h.getMinutes();
  const k = String(h || '').match(/(\d{1,2}):(\d{2})/);
  return k ? Number(k[1]) * 60 + Number(k[2]) : null;
}
function hhmm_(min) {
  if (min === null || min === undefined) return '';
  return ('0' + Math.floor(min / 60)).slice(-2) + ':' + ('0' + (min % 60)).slice(-2);
}
/** 9.58 h → "9:35 h" */
function horasHM_(h) { const m = Math.round(num_(h) * 60); return Math.floor(m / 60) + ':' + ('0' + (m % 60)).slice(-2) + ' h'; }
function horaTexto_(h) { const m = minutos_(h); return m === null ? '' : hhmm_(m); }

/** Distancia en metros entre dos coordenadas (fórmula haversine). */
function haversine_(lat1, lng1, lat2, lng2) {
  const R = 6371000, rad = Math.PI / 180;
  const dLat = (lat2 - lat1) * rad, dLng = (lng2 - lng1) * rad;
  const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return Math.round(2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}

/** Lunes de la semana de una fecha 'yyyy-MM-dd' (o de hoy). */
function lunes_(dia) {
  const k = String(dia || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
  const d = k ? new Date(Number(k[1]), Number(k[2]) - 1, Number(k[3]), 12) : new Date();
  const dow = (d.getDay() + 6) % 7; // 0 = lunes
  d.setDate(d.getDate() - dow);
  return Utilities.formatDate(d, TZ, 'yyyy-MM-dd');
}
function sumarDias_(dia, n) {
  const k = String(dia).match(/^(\d{4})-(\d{2})-(\d{2})/);
  const d = new Date(Number(k[1]), Number(k[2]) - 1, Number(k[3]) + n, 12);
  return Utilities.formatDate(d, TZ, 'yyyy-MM-dd');
}

/* ---------------- Empleados (dueño) ---------------- */

function empleadoPublico_(e) {
  return {
    Id: e.Id, Nombre: e.Nombre, Cargo: e.Cargo || '', WhatsApp: waLocal_(e.WhatsApp),
    HoraEntrada: horaTexto_(e.HoraEntrada) || '08:00', HoraSalida: horaTexto_(e.HoraSalida) || '18:00',
    SueldoSemanal: num_(e.SueldoSemanal), ValorHoraExtra: num_(e.ValorHoraExtra),
    DiasLaborables: diasLab_(e.DiasLaborables), ValorHora: num_(e.ValorHora),
    ValorHoraNormal: valorHoraNormal_(e),
    TienePin: !!e.PinHash, Activo: bool_(e.Activo, true)
  };
}

function diasLab_(v) { const n = Math.round(num_(v)); return n >= 1 && n <= 7 ? n : 6; }

/** Valor de la hora normal: el que puso el dueño, o sueldo ÷ (días × horas del día sin almuerzo). */
function valorHoraNormal_(e) {
  if (num_(e.ValorHora) > 0) return num_(e.ValorHora);
  const he = minutos_(e.HoraEntrada) || 480, hs = minutos_(e.HoraSalida) || 1080;
  const horasDia = Math.max(1, (hs - he - num_(cfg_('ALMUERZO_MIN', 60))) / 60);
  return redondear_(num_(e.SueldoSemanal) / (diasLab_(e.DiasLaborables) * horasDia), 2);
}

function empleadosList_() {
  return leerTabla_('Empleados').map(empleadoPublico_)
    .sort(function (a, b) { return (b.Activo - a.Activo) || a.Nombre.localeCompare(b.Nombre, 'es'); });
}

function empleadoSave_(d) {
  const nombre = String(d.Nombre || '').trim();
  if (!nombre) throw new Error('Escribe el nombre del empleado.');
  const he = minutos_(d.HoraEntrada), hs = minutos_(d.HoraSalida);
  if (he === null || hs === null) throw new Error('Escribe el horario (ej. 08:00 a 18:00).');
  if (hs <= he) throw new Error('La hora de salida debe ser después de la de entrada.');
  const wa = soloDigitos_(d.WhatsApp);
  if (wa && (waNorm_(wa).length < 11 || waNorm_(wa).length > 15)) throw new Error('El WhatsApp no es válido. Ej.: 0991234567');
  const sueldo = redondear_(d.SueldoSemanal, 2), extra = redondear_(d.ValorHoraExtra, 2);
  if (sueldo < 0 || extra < 0) throw new Error('Sueldo y hora extra no pueden ser negativos.');
  const pin = String(d.Pin || '').trim();
  if (pin) validarPin_(pin);

  return conLock_(function () {
    const todos = leerTabla_('Empleados');
    const actual = d.Id ? todos.filter(function (e) { return e.Id === d.Id; })[0] : null;
    if (d.Id && !actual) throw new Error('Empleado no encontrado.');
    const dup = todos.filter(function (e) { return e !== actual && norm_(e.Nombre) === norm_(nombre) && bool_(e.Activo, true); })[0];
    if (dup) throw new Error('Ya existe un empleado llamado ' + dup.Nombre + '.');
    if (!actual && !pin) throw new Error('Asigna un PIN de 4 a 6 dígitos para que pueda marcar.');
    const datos = {
      Nombre: nombre, Cargo: String(d.Cargo || '').trim(), WhatsApp: wa,
      HoraEntrada: hhmm_(he), HoraSalida: hhmm_(hs), SueldoSemanal: sueldo, ValorHoraExtra: extra,
      DiasLaborables: diasLab_(d.DiasLaborables), ValorHora: Math.max(0, redondear_(d.ValorHora, 2) || 0),
      Activo: d.Activo === undefined ? true : bool_(d.Activo, true)
    };
    if (pin) datos.PinHash = hashPin_(pin);
    if (actual) {
      actualizarFila_('Empleados', actual._row, datos);
      return empleadoPublico_(Object.assign({}, actual, datos));
    }
    datos.Id = id_('E');
    agregarFila_('Empleados', datos);
    return empleadoPublico_(datos);
  });
}

/* ---------------- Página de marcar (pública, con PIN del empleado) ---------------- */

/** Lista de nombres para que el empleado elija el suyo. */
function marcaEmpleados_() {
  return {
    empleados: leerTabla_('Empleados').filter(function (e) { return bool_(e.Activo, true) && e.PinHash; })
      .map(function (e) { return { Id: e.Id, Nombre: e.Nombre, Cargo: e.Cargo || '' }; })
      .sort(function (a, b) { return a.Nombre.localeCompare(b.Nombre, 'es'); }),
    negocio: cfg_('NEGOCIO_NOMBRE', 'TERMOELECTRIC'),
    hora: ahoraIso_()
  };
}

/** Valida el PIN del empleado (5 intentos fallidos → 10 minutos de bloqueo). */
function empleadoConPin_(empleadoId, pin) {
  const cache = CacheService.getScriptCache();
  const clave = 'failemp_' + empleadoId;
  const intentos = Number(cache.get(clave) || 0);
  if (intentos >= 5) throw new Error('Demasiados intentos. Espera 10 minutos.');
  const e = leerTabla_('Empleados').filter(function (x) { return x.Id === empleadoId && bool_(x.Activo, true); })[0];
  if (!e || !e.PinHash || String(e.PinHash) !== hashPin_(String(pin || '').trim())) {
    cache.put(clave, String(intentos + 1), 600);
    throw new Error('PIN incorrecto.');
  }
  cache.remove(clave);
  return e;
}

/** Último estado del día: ¿tiene una entrada abierta? (para mostrar el botón correcto). */
function marcaEstado_(d) {
  const e = empleadoConPin_(d.empleadoId, d.pin);
  const hoy = Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd');
  const marcas = marcasDelDia_(e.Id, hoy);
  const ult = marcas[marcas.length - 1];
  return { empleado: e.Nombre, ultima: ult ? { tipo: ult.Tipo, hora: String(ult.Fecha).slice(11, 16) } : null,
    siguiente: ult && ult.Tipo === 'Entrada' ? 'Salida' : 'Entrada' };
}

function marcasDelDia_(empleadoId, dia) {
  return leerTabla_('Marcas').filter(function (m) {
    return m.EmpleadoId === empleadoId && String(m.Fecha).slice(0, 10) === dia && m.Estado !== 'Rechazada';
  }).sort(function (a, b) { return String(a.Fecha).localeCompare(String(b.Fecha)); });
}

/**
 * Registrar ENTRADA o SALIDA. La hora la pone este servidor.
 * d = { empleadoId, pin, tipo, foto (dataURL de la cámara), lat, lng, precision, nota }
 */
function marcaRegistrar_(d) {
  const tipo = d.tipo === 'Salida' ? 'Salida' : d.tipo === 'Entrada' ? 'Entrada' : null;
  if (!tipo) throw new Error('Elige ENTRADA o SALIDA.');
  if (!/^data:image\/(jpeg|png|webp);base64,/.test(String(d.foto || ''))) throw new Error('La foto es obligatoria.');
  const nota = String(d.nota || '').trim().slice(0, 300);
  if (nota.length < 2) throw new Error('Escribe una nota corta (ej. "Llegué al local").');
  const e = empleadoConPin_(d.empleadoId, d.pin);

  const ahora = new Date();
  const hoy = Utilities.formatDate(ahora, TZ, 'yyyy-MM-dd');
  // Orden lógico: no dos entradas seguidas ni salida sin entrada
  const previas = marcasDelDia_(e.Id, hoy);
  const ult = previas[previas.length - 1];
  if (tipo === 'Entrada' && ult && ult.Tipo === 'Entrada') {
    throw new Error('Ya marcaste ENTRADA hoy a las ' + String(ult.Fecha).slice(11, 16) + '. Ahora te toca SALIDA.');
  }
  if (tipo === 'Salida' && (!ult || ult.Tipo !== 'Entrada')) {
    throw new Error('Primero marca ENTRADA.');
  }

  // Ubicación y distancia al local
  const lat = Number(d.lat), lng = Number(d.lng);
  const conGps = isFinite(lat) && isFinite(lng) && !(lat === 0 && lng === 0) && d.lat !== '' && d.lat !== null && d.lat !== undefined;
  const localLat = num_(cfg_('LOCAL_LAT', 0)), localLng = num_(cfg_('LOCAL_LNG', 0));
  const radio = num_(cfg_('RADIO_MARCA_M', 100)) || 100;
  const dist = conGps && (localLat || localLng) ? haversine_(lat, lng, localLat, localLng) : '';

  const horaTxt = Utilities.formatDate(ahora, TZ, 'HH:mm');
  const foto = guardarBase64_(d.foto, rutaPorFecha_('Marcas', ahora),
    e.Nombre + ' - ' + tipo + ' - ' + hoy + ' ' + horaTxt.replace(':', 'h') + '.jpg');

  const marca = {
    Id: id_('MK'), Fecha: ahora, EmpleadoId: e.Id, Empleado: e.Nombre, Tipo: tipo,
    Lat: conGps ? lat : '', Lng: conGps ? lng : '', PrecisionM: conGps ? Math.round(num_(d.precision)) : '',
    DistanciaM: dist, FotoId: foto.id, FotoUrl: foto.url, Nota: nota, Estado: 'Pendiente', RevisadoPor: ''
  };
  conLock_(function () { agregarFila_('Marcas', marca); });
  return {
    empleado: e.Nombre, tipo: tipo, fecha: hoy, hora: horaTxt, distanciaM: dist, radioM: radio,
    dentro: dist !== '' && dist <= radio, conGps: conGps, lat: conGps ? lat : null, lng: conGps ? lng : null,
    localLat: localLat, localLng: localLng
  };
}

/* ---------------- Revisión de marcas (dueño) ---------------- */

function marcaPublica_(m, radio) {
  const dist = m.DistanciaM === '' || m.DistanciaM === null ? null : num_(m.DistanciaM);
  return {
    Id: m.Id, Fecha: m.Fecha, EmpleadoId: m.EmpleadoId, Empleado: m.Empleado, Tipo: m.Tipo,
    Lat: m.Lat === '' ? null : num_(m.Lat), Lng: m.Lng === '' ? null : num_(m.Lng), PrecisionM: num_(m.PrecisionM),
    DistanciaM: dist, Lejos: dist === null || dist > radio, FotoId: m.FotoId || '', FotoUrl: m.FotoUrl || '',
    Nota: m.Nota || '', Estado: m.Estado || 'Pendiente', RevisadoPor: m.RevisadoPor || ''
  };
}

/** d = { desde, hasta, empleadoId, estado } */
function marcasList_(d) {
  const radio = num_(cfg_('RADIO_MARCA_M', 100)) || 100;
  const items = leerTabla_('Marcas').filter(function (m) {
    const dia = String(m.Fecha).slice(0, 10);
    if (d.desde && dia < d.desde) return false;
    if (d.hasta && dia > d.hasta) return false;
    if (d.empleadoId && m.EmpleadoId !== d.empleadoId) return false;
    if (d.estado && (m.Estado || 'Pendiente') !== d.estado) return false;
    return true;
  }).sort(function (a, b) { return String(b.Fecha).localeCompare(String(a.Fecha)); })
    .slice(0, Number(d.limite) || 300).map(function (m) { return marcaPublica_(m, radio); });
  const pendientes = leerTabla_('Marcas').filter(function (m) { return (m.Estado || 'Pendiente') === 'Pendiente'; }).length;
  return { items: items, radioM: radio, pendientes: pendientes };
}

/** d = { id, estado: 'Aprobada' | 'Rechazada' } */
function marcaRevisar_(d, u) {
  if (['Aprobada', 'Rechazada', 'Pendiente'].indexOf(d.estado) === -1) throw new Error('Estado no válido.');
  return conLock_(function () {
    const m = leerTabla_('Marcas').filter(function (x) { return x.Id === d.id; })[0];
    if (!m) throw new Error('Marca no encontrada.');
    actualizarFila_('Marcas', m._row, { Estado: d.estado, RevisadoPor: d.estado === 'Pendiente' ? '' : u.nombre });
    return marcaPublica_(Object.assign({}, m, { Estado: d.estado, RevisadoPor: u.nombre }), num_(cfg_('RADIO_MARCA_M', 100)) || 100);
  });
}

/* ---------------- Tabla semanal y pago ---------------- */

/**
 * Semana de un empleado: horas, extra, atrasos (con tolerancia), faltas, permisos y descuentos.
 * - Atraso: si entra después de la hora de entrada + tolerancia (TOLERANCIA_MIN, 5 min),
 *   se descuenta el tiempo pasado de la tolerancia al valor de su hora normal.
 * - Excepciones aprobadas (hoja Excepciones): Justificado (sin descuento), Horario (otra hora
 *   de entrada ese día) y Permiso (pagado o no). EmpleadoId '*' = para todos.
 * - Falta: día laborable ya pasado sin marca ni permiso → se descuenta el valor del día.
 */
function semanaEmpleado_(e, inicio, marcasTodas, excepciones) {
  const emp = empleadoPublico_(e);
  const he = minutos_(emp.HoraEntrada), hs = minutos_(emp.HoraSalida);
  const tol = Math.max(0, num_(cfg_('TOLERANCIA_MIN', 5)));
  const vh = emp.ValorHoraNormal, valorDia = emp.DiasLaborables ? redondear_(emp.SueldoSemanal / emp.DiasLaborables, 4) : 0;
  const hoy = Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd');
  const exs = (excepciones || leerTabla_('Excepciones')).filter(function (x) {
    return x.Estado === 'Aprobada' && (x.EmpleadoId === e.Id || x.EmpleadoId === '*');
  });
  const propias = marcasTodas.filter(function (m) { return m.EmpleadoId === e.Id && m.Estado !== 'Rechazada'; });
  const primera = propias.reduce(function (min, m) { const f = String(m.Fecha).slice(0, 10); return !min || f < min ? f : min; }, '');
  const dias = [];
  let minTrab = 0, minExtra = 0, atrasos = 0, minAtraso = 0, minDesc = 0, sinSalida = 0, faltas = 0, permisos = 0, descFaltas = 0;
  for (let i = 0; i < 7; i++) {
    const dia = sumarDias_(inicio, i);
    const ms = propias.filter(function (m) { return String(m.Fecha).slice(0, 10) === dia; })
      .sort(function (a, b) { return String(a.Fecha).localeCompare(String(b.Fecha)); });
    const ent = ms.filter(function (m) { return m.Tipo === 'Entrada'; })[0];
    const sal = ent ? ms.filter(function (m) { return m.Tipo === 'Salida' && String(m.Fecha) > String(ent.Fecha); }).pop() : null;
    const mEnt = ent ? minutos_(String(ent.Fecha).slice(11, 16)) : null;
    const mSal = sal ? minutos_(String(sal.Fecha).slice(11, 16)) : null;
    // Excepción del día: la del empleado manda sobre la general ('*')
    const delDia = exs.filter(function (x) { return fechaCelda_(x.Fecha) === dia; })
      .sort(function (a, b) { return (a.EmpleadoId === '*') - (b.EmpleadoId === '*'); });
    const ex = delDia[0] || null;
    const entradaDia = ex && ex.Tipo === 'Horario' && minutos_(ex.Hora) !== null ? minutos_(ex.Hora) : he;
    const laborable = i < emp.DiasLaborables;
    const r = { dia: dia, nombre: DIAS_SEMANA[i], laborable: laborable, entrada: ent ? hhmm_(mEnt) : '', salida: sal ? hhmm_(mSal) : '',
      horaEntrada: hhmm_(entradaDia), horas: 0, extra: 0, atrasoMin: 0, atrasoDesc: 0, falta: false, descuento: 0,
      sinSalida: !!ent && !sal, pendientes: ms.filter(function (m) { return (m.Estado || 'Pendiente') === 'Pendiente'; }).length,
      excepcion: ex ? { id: ex.Id, tipo: ex.Tipo, motivo: ex.Motivo || '', hora: ex.Tipo === 'Horario' ? hhmm_(entradaDia) : '',
        pagado: bool_(ex.Pagado, false), todos: ex.EmpleadoId === '*' } : null };
    if (ent && mEnt > entradaDia) {
      r.atrasoMin = mEnt - entradaDia;
      if (r.atrasoMin > tol) {
        atrasos++; minAtraso += r.atrasoMin;
        if (!(ex && (ex.Tipo === 'Justificado' || ex.Tipo === 'Permiso'))) {
          r.atrasoDesc = r.atrasoMin - tol; minDesc += r.atrasoDesc;
          r.descuento = redondear_(r.atrasoDesc / 60 * vh, 2);
        }
      } else r.atrasoMin = 0; // dentro de la tolerancia: no es atraso
    }
    if (!ent) {
      if (ex && ex.Tipo === 'Permiso') {
        permisos++;
        if (!bool_(ex.Pagado, false)) { r.descuento = redondear_(valorDia, 2); descFaltas += valorDia; }
      } else if (laborable && dia < hoy && primera && dia >= primera) {
        r.falta = true; faltas++; r.descuento = redondear_(valorDia, 2); descFaltas += valorDia;
      }
    }
    if (ent && sal) {
      const trab = Math.max(0, mSal - mEnt);
      const ext = Math.max(0, mSal - hs);
      r.horas = redondear_(trab / 60, 2); r.extra = redondear_(ext / 60, 2);
      minTrab += trab; minExtra += ext;
    }
    if (r.sinSalida) sinSalida++;
    dias.push(r);
  }
  const horasExtra = redondear_(minExtra / 60, 2);
  const valorExtra = redondear_(horasExtra * emp.ValorHoraExtra, 2);
  const descAtrasos = redondear_(minDesc / 60 * vh, 2);
  descFaltas = redondear_(descFaltas, 2);
  const descuentos = redondear_(descAtrasos + descFaltas, 2);
  return {
    empleado: emp, inicio: inicio, fin: sumarDias_(inicio, 6), dias: dias, tolerancia: tol,
    horasTrabajadas: redondear_(minTrab / 60, 2), horasExtra: horasExtra, atrasos: atrasos, minAtraso: minAtraso,
    minDescontados: minDesc, sinSalida: sinSalida, faltas: faltas, permisos: permisos,
    sueldo: emp.SueldoSemanal, valorHora: emp.ValorHoraExtra, valorExtra: valorExtra, valorHoraNormal: vh, valorDia: redondear_(valorDia, 2),
    descAtrasos: descAtrasos, descFaltas: descFaltas, descuentos: descuentos,
    total: Math.max(0, redondear_(emp.SueldoSemanal + valorExtra - descuentos, 2))
  };
}

/** d = { inicio: 'yyyy-MM-dd' (cualquier día de la semana) } → todos los empleados activos. */
function empleadosSemana_(d) {
  const inicio = lunes_(d.inicio);
  const marcas = leerTabla_('Marcas');
  const roles = leerTabla_('RolesPago');
  const excepciones = leerTabla_('Excepciones');
  const lista = leerTabla_('Empleados').filter(function (e) { return bool_(e.Activo, true); })
    .sort(function (a, b) { return String(a.Nombre).localeCompare(String(b.Nombre), 'es'); })
    .map(function (e) {
      const s = semanaEmpleado_(e, inicio, marcas, excepciones);
      const rol = roles.filter(function (r) { return r.EmpleadoId === e.Id && String(r.SemanaInicio).slice(0, 10) === inicio; })[0];
      s.rol = rol ? { Id: rol.Id, Total: num_(rol.Total), PdfUrl: rol.PdfUrl || '', Fecha: rol.Fecha } : null;
      return s;
    });
  return { inicio: inicio, fin: sumarDias_(inicio, 6), empleados: lista,
    totalPagar: redondear_(lista.reduce(function (t, s) { return t + s.total; }, 0), 2),
    tolerancia: Math.max(0, num_(cfg_('TOLERANCIA_MIN', 5))),
    pendientesAvisos: excepciones.filter(function (x) { return x.Estado === 'Pendiente'; }).length };
}

/**
 * Genera (o vuelve a generar) el rol de pago de la semana: PDF en Drive, fila en RolesPago
 * y el pago entra solo como gasto (categoría Empleados).
 * d = { empleadoId, inicio }
 */
function rolGenerar_(d, u) {
  const inicio = lunes_(d.inicio);
  const e = leerTabla_('Empleados').filter(function (x) { return x.Id === d.empleadoId; })[0];
  if (!e) throw new Error('Empleado no encontrado.');
  const s = semanaEmpleado_(e, inicio, leerTabla_('Marcas'));
  const rango = fechaTxt_(s.inicio) + ' al ' + fechaTxt_(s.fin);

  const html = rolPagoHtml_(s, u);
  const f = pdfCrear_(html, rutaPorFecha_('Roles de pago', new Date()), 'Rol de pago ' + e.Nombre + ' ' + s.inicio);

  return conLock_(function () {
    const ahora = new Date();
    const previo = leerTabla_('RolesPago').filter(function (r) { return r.EmpleadoId === e.Id && String(r.SemanaInicio).slice(0, 10) === inicio; })[0];
    const fila = {
      EmpleadoId: e.Id, Empleado: e.Nombre, SemanaInicio: s.inicio, SemanaFin: s.fin, Sueldo: s.sueldo,
      HorasExtra: s.horasExtra, ValorHora: s.valorHora, Descuentos: s.descuentos, Total: s.total, PdfId: f.id, PdfUrl: f.url, Fecha: ahora
    };
    let id;
    if (previo) { id = previo.Id; actualizarFila_('RolesPago', previo._row, fila); }
    else { id = id_('RP'); fila.Id = id; agregarFila_('RolesPago', fila); }

    // Gasto del local (uno por rol; si se regenera, se actualiza)
    const gasto = {
      Fecha: ahora, Categoria: 'Empleados', Monto: s.total,
      Descripcion: 'Rol de pago ' + e.Nombre + ' · semana ' + rango, Recurrente: false,
      Origen: 'RolPago', Referencia: id, Usuario: u.nombre
    };
    const g = leerTabla_('Gastos').filter(function (x) { return x.Origen === 'RolPago' && x.Referencia === id; })[0];
    if (g) actualizarFila_('Gastos', g._row, gasto);
    else { gasto.Id = id_('G'); agregarFila_('Gastos', gasto); }

    const emp = empleadoPublico_(e);
    return { rol: { Id: id, Total: s.total, PdfUrl: f.url, Fecha: fechaIso_(ahora) }, semana: s,
      whatsapp: emp.WhatsApp, mensaje: 'Hola ' + e.Nombre.split(' ')[0] + ' 👋\nTu rol de pago de la semana ' + rango +
        ':\n💵 Total: ' + dinero_(s.total) + '\n\nPuedes verlo aquí:\n' + f.url };
  });
}

function rolPagoHtml_(s, u) {
  const e = s.empleado, C = PDF_COL;
  const filas = s.dias.map(function (r) {
    const amarillo = r.atrasoMin > 0 ? { bg: '#fff4c2', html: r.entrada, estilo: 'font-weight:bold' } : r.entrada || (r.falta ? { html: 'FALTA', estilo: 'color:' + C.ROJO + ';font-weight:bold' } : '—');
    let nota = '—';
    if (r.excepcion) nota = { html: esc_(r.excepcion.tipo === 'Horario' ? 'Entrada ' + r.excepcion.hora : r.excepcion.tipo === 'Permiso' ? 'Permiso' + (r.excepcion.pagado ? ' pagado' : '') : 'Justificado') + ': ' + esc_(r.excepcion.motivo), estilo: 'font-size:9px' };
    else if (r.atrasoMin) nota = { html: r.atrasoMin + ' min tarde', estilo: 'color:#a16207;font-weight:bold' };
    return [r.nombre + ' ' + fechaTxt_(r.dia).slice(0, 5), amarillo, r.salida || (r.sinSalida ? { html: 'Sin salida', estilo: 'color:' + C.ROJO } : '—'),
      r.horas ? horasHM_(r.horas) : '—', r.extra ? horasHM_(r.extra) : '—', nota,
      r.descuento ? { html: '-' + dinero_(r.descuento), estilo: 'color:' + C.ROJO } : '—'];
  });
  const cuerpo =
    pdfFranja_('DATOS DEL EMPLEADO') +
    pdfDatos_(pdfFila_('Nombre', '<b>' + esc_(e.Nombre) + '</b>') + pdfFila_('Cargo', esc_(e.Cargo || '—')) +
      pdfFila_('Horario', esc_(e.HoraEntrada + ' a ' + e.HoraSalida)) + pdfFila_('WhatsApp', esc_(e.WhatsApp || '—'))) +
    pdfFranja_('ASISTENCIA · SEMANA DEL ' + fechaTxt_(s.inicio) + ' AL ' + fechaTxt_(s.fin)) +
    pdfTabla_([{ t: 'DÍA' }, { t: 'ENTRADA', a: 'center', w: '70px' }, { t: 'SALIDA', a: 'center', w: '70px' },
      { t: 'HORAS', a: 'right', w: '55px' }, { t: 'EXTRA', a: 'right', w: '55px' }, { t: 'NOVEDAD' }, { t: 'DESC.', a: 'right', w: '55px' }], filas) +
    '<div style="font-size:9.5px;color:' + C.GRIS + ';margin-top:4px">En amarillo: llegadas después de las ' + esc_(e.HoraEntrada) + ' + ' + s.tolerancia + ' min de tolerancia (se descuenta el tiempo pasado de la tolerancia a ' + dinero_(s.valorHoraNormal) + ' la hora). Horas extra = tiempo después de las ' + esc_(e.HoraSalida) + '.</div>' +
    pdfFranja_('CÁLCULO DEL PAGO') +
    pdfDatos_(pdfFila_('Horas trabajadas', horasHM_(s.horasTrabajadas)) +
      pdfFila_('Sueldo semanal', dinero_(s.sueldo)) +
      pdfFila_('Horas extra', '+ ' + cantidad_(s.horasExtra) + ' h × ' + dinero_(s.valorHora) + ' = <b>' + dinero_(s.valorExtra) + '</b>') +
      pdfFila_('Atrasos', s.minDescontados ? '- ' + s.minDescontados + ' min × ' + dinero_(s.valorHoraNormal) + '/h = <b>' + dinero_(s.descAtrasos) + '</b>' : (s.atrasos ? 'Justificados' : 'Ninguno')) +
      pdfFila_('Faltas / permisos sin pago', s.descFaltas ? '- <b>' + dinero_(s.descFaltas) + '</b> (' + dinero_(s.valorDia) + ' por día)' : 'Ninguna')) +
    pdfTotal_('TOTAL A PAGAR', dinero_(s.total)) +
    '<table width="100%" style="width:100%;margin-top:48px"><tr>' +
      '<td style="width:45%;text-align:center;border-top:1px solid #444;font-size:10px;padding-top:4px">Recibí conforme<br>' + esc_(e.Nombre) + '</td>' +
      '<td style="width:10%"></td>' +
      '<td style="width:45%;text-align:center;border-top:1px solid #444;font-size:10px;padding-top:4px">Entregado por<br>' + esc_(u ? u.nombre : '') + '</td>' +
    '</tr></table>';
  return pdfDocumento_('ROL DE PAGO', 'Semana ' + fechaTxt_(s.inicio).slice(0, 5), 'Emitido ' + fechaTxt_(ahoraIso_(), true), cuerpo);
}

/* ---------------- Excepciones: justificar atrasos, horario especial, permisos ---------------- */

const TIPOS_EXCEPCION = ['Justificado', 'Horario', 'Permiso'];

function excepcionPublica_(x) {
  return { Id: x.Id, Fecha: fechaCelda_(x.Fecha), EmpleadoId: x.EmpleadoId, Empleado: x.EmpleadoId === '*' ? 'Todos' : x.Empleado,
    Tipo: x.Tipo, Hora: horaTexto_(x.Hora), Pagado: bool_(x.Pagado, false), Motivo: x.Motivo || '', Estado: x.Estado,
    Origen: x.Origen || 'Admin', Aviso: x.Aviso || '', FotoId: x.FotoId || '', FotoUrl: x.FotoUrl || '',
    Creado: x.Creado instanceof Date ? fechaIso_(x.Creado) : String(x.Creado || ''), RevisadoPor: x.RevisadoPor || '' };
}

function fechaValida_(f) {
  const s = String(f || '').slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) throw new Error('Elige la fecha.');
  return s;
}

/** d = { estado?: 'Pendiente'|'Aprobada'|'Rechazada', desde? } */
function excepcionesList_(d) {
  const desde = d && d.desde ? String(d.desde).slice(0, 10) : '';
  const todas = leerTabla_('Excepciones');
  const items = todas.filter(function (x) {
    return (!d || !d.estado || x.Estado === d.estado) && (!desde || fechaCelda_(x.Fecha) >= desde);
  }).map(excepcionPublica_).sort(function (a, b) { return b.Fecha.localeCompare(a.Fecha) || b.Creado.localeCompare(a.Creado); });
  return { items: items.slice(0, 200), pendientes: todas.filter(function (x) { return x.Estado === 'Pendiente'; }).length };
}

/**
 * El dueño crea o cambia una excepción (queda aprobada).
 * d = { Id?, fecha, empleadoId ('*' = todos), tipo, hora (Horario), pagado (Permiso), motivo }
 */
function excepcionSave_(d, u) {
  const fecha = fechaValida_(d.fecha);
  const tipo = TIPOS_EXCEPCION.indexOf(d.tipo) >= 0 ? d.tipo : null;
  if (!tipo) throw new Error('Elige el tipo de excepción.');
  const motivo = String(d.motivo || '').trim().slice(0, 200);
  if (motivo.length < 2) throw new Error('Escribe el motivo (ej. "Lluvia fuerte").');
  let hora = '';
  if (tipo === 'Horario') {
    const m = minutos_(d.hora);
    if (m === null) throw new Error('Escribe la hora de entrada de ese día.');
    hora = "'" + hhmm_(m);
  }
  return conLock_(function () {
    let emp = null;
    if (d.empleadoId !== '*') {
      emp = leerTabla_('Empleados').filter(function (e) { return e.Id === d.empleadoId; })[0];
      if (!emp) throw new Error('Empleado no encontrado.');
    }
    const empId = emp ? emp.Id : '*';
    const datos = { Fecha: "'" + fecha, EmpleadoId: empId, Empleado: emp ? emp.Nombre : 'Todos', Tipo: tipo, Hora: hora,
      Pagado: tipo === 'Permiso' && !!d.pagado, Motivo: motivo, Estado: 'Aprobada', RevisadoPor: u.nombre };
    const todas = leerTabla_('Excepciones');
    // Una sola excepción aprobada por empleado y día: si ya hay una, se reemplaza
    const previa = d.Id ? todas.filter(function (x) { return x.Id === d.Id; })[0]
      : todas.filter(function (x) { return x.EmpleadoId === empId && fechaCelda_(x.Fecha) === fecha && x.Estado === 'Aprobada'; })[0];
    if (d.Id && !previa) throw new Error('Excepción no encontrada.');
    if (previa) { actualizarFila_('Excepciones', previa._row, datos); return excepcionPublica_(Object.assign({}, previa, datos)); }
    datos.Id = id_('EX'); datos.Origen = 'Admin'; datos.Creado = new Date();
    agregarFila_('Excepciones', datos);
    return excepcionPublica_(datos);
  });
}

/** Aprobar o rechazar un aviso del empleado. d = { id, estado, tipo?, pagado?, hora? } */
function excepcionRevisar_(d, u) {
  const estado = ['Aprobada', 'Rechazada', 'Pendiente'].indexOf(d.estado) >= 0 ? d.estado : null;
  if (!estado) throw new Error('Estado no válido.');
  return conLock_(function () {
    const x = leerTabla_('Excepciones').filter(function (k) { return k.Id === d.id; })[0];
    if (!x) throw new Error('Aviso no encontrado.');
    const cambios = { Estado: estado, RevisadoPor: u.nombre };
    if (TIPOS_EXCEPCION.indexOf(d.tipo) >= 0) cambios.Tipo = d.tipo;
    const tipo = cambios.Tipo || x.Tipo;
    if (tipo === 'Permiso') cambios.Pagado = !!d.pagado;
    if (tipo === 'Horario') {
      const m = minutos_(d.hora || x.Hora);
      if (m === null) throw new Error('Escribe la hora de entrada de ese día.');
      cambios.Hora = "'" + hhmm_(m);
    }
    if (estado === 'Aprobada') {
      // Si ya había otra aprobada para ese empleado y día, esta la reemplaza
      leerTabla_('Excepciones').filter(function (k) {
        return k.Id !== x.Id && k.EmpleadoId === x.EmpleadoId && fechaCelda_(k.Fecha) === fechaCelda_(x.Fecha) && k.Estado === 'Aprobada';
      }).forEach(function (k) { actualizarFila_('Excepciones', k._row, { Estado: 'Rechazada', RevisadoPor: u.nombre + ' (reemplazada)' }); });
    }
    actualizarFila_('Excepciones', x._row, cambios);
    return excepcionPublica_(Object.assign({}, x, cambios));
  });
}

function excepcionBorrar_(d) {
  return conLock_(function () {
    const x = leerTabla_('Excepciones').filter(function (k) { return k.Id === d.id; })[0];
    if (!x) throw new Error('Excepción no encontrada.');
    hoja_('Excepciones').deleteRow(x._row);
    return { ok: true };
  });
}

/**
 * Página de marcar: el empleado avisa que llegará tarde o que no puede ir (queda Pendiente).
 * d = { empleadoId, pin, tipo: 'tarde'|'falta', fecha, motivo, foto? }
 */
function marcaAviso_(d) {
  const e = empleadoConPin_(d.empleadoId, d.pin);
  const tarde = d.tipo === 'tarde';
  if (!tarde && d.tipo !== 'falta') throw new Error('Elige si llegarás tarde o si no puedes ir.');
  const hoy = Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd');
  const fecha = fechaValida_(d.fecha || hoy);
  if (fecha < sumarDias_(hoy, -1) || fecha > sumarDias_(hoy, 14)) throw new Error('La fecha del aviso debe ser de ayer a 2 semanas adelante.');
  const motivo = String(d.motivo || '').trim().slice(0, 300);
  if (motivo.length < 3) throw new Error('Escribe el motivo (ej. "Está lloviendo fuerte").');
  let foto = null;
  if (d.foto) {
    if (!/^data:image\/(jpeg|png|webp);base64,/.test(String(d.foto))) throw new Error('Foto no válida.');
    foto = guardarBase64_(d.foto, ['Avisos de empleados'], e.Nombre + '_' + fecha + '_' + Date.now() + '.jpg');
  }
  return conLock_(function () {
    const datos = { Fecha: "'" + fecha, EmpleadoId: e.Id, Empleado: e.Nombre, Tipo: tarde ? 'Justificado' : 'Permiso', Hora: '',
      Pagado: false, Motivo: motivo, Estado: 'Pendiente', Origen: 'Empleado', Aviso: tarde ? 'Llegaré tarde' : 'No puedo ir',
      FotoId: foto ? foto.id : '', FotoUrl: foto ? foto.url : '', RevisadoPor: '' };
    const previa = leerTabla_('Excepciones').filter(function (x) {
      return x.EmpleadoId === e.Id && fechaCelda_(x.Fecha) === fecha && x.Estado === 'Pendiente' && x.Origen === 'Empleado';
    })[0];
    if (previa) actualizarFila_('Excepciones', previa._row, datos);
    else { datos.Id = id_('EX'); datos.Creado = new Date(); agregarFila_('Excepciones', datos); }
    return { ok: true, empleado: e.Nombre, fecha: fecha, aviso: datos.Aviso };
  });
}
