/**
 * Setup.gs — Crea las hojas, encabezados, configuración, usuarios y datos de prueba.
 *
 *  ▶ Ejecuta setup() UNA vez desde el editor (menú Ejecutar).
 *    Es seguro volver a ejecutarla: solo crea lo que falte
 *    (hojas o columnas nuevas de fases siguientes) y no borra datos.
 *
 *  ▶ cargarDatosDePrueba() agrega productos de ejemplo (solo si Productos está vacía).
 */

const SCHEMA = {
  // ---- Fase 1 ----
  Config:          ['Clave', 'Valor', 'Descripcion'],
  Usuarios:        ['Usuario', 'Nombre', 'Rol', 'PinHash', 'Activo', 'Creado'],
  Productos:       ['Codigo', 'Nombre', 'Categoria', 'Marca', 'Unidad', 'Stock', 'StockMin', 'Costo', 'Precio',
                    'Ubicacion', 'FotoId', 'FotoUrl', 'AlertaEnviada', 'Activo', 'Creado', 'Actualizado', 'Borrado', 'BorradoPor'],
  Movimientos:     ['Id', 'Fecha', 'Codigo', 'Producto', 'Tipo', 'Cantidad', 'StockAntes', 'StockDespues',
                    'Referencia', 'Usuario', 'Nota'],
  Alertas:         ['Id', 'Fecha', 'Tipo', 'Codigo', 'Mensaje', 'Leida', 'CorreoEnviado'],

  // ---- Fase 2: Ventas y Clientes ----
  Clientes:        ['Id', 'Nombre', 'WhatsApp', 'CedulaRuc', 'Direccion', 'Email', 'Descuento', 'Creado', 'Activo', 'Borrado', 'BorradoPor'],
  Ventas:          ['Numero', 'Fecha', 'ClienteId', 'Cliente', 'WhatsApp', 'CedulaRuc', 'Total', 'Recibido',
                    'Vuelto', 'Metodo', 'PdfId', 'PdfUrl', 'Usuario', 'Estado',
                    'Subtotal', 'Descuento', 'Pagado', 'Saldo', 'EstadoPago', 'Entrega', 'FechaEntrega',
                    'Banco', 'NumTransferencia', 'ComprobanteId', 'ComprobanteUrl'],
  Abonos:          ['Id', 'Fecha', 'Numero', 'Monto', 'Metodo', 'Banco', 'NumTransferencia',
                    'ComprobanteId', 'ComprobanteUrl', 'Usuario'],
  VentaDetalle:    ['Numero', 'Codigo', 'Producto', 'Unidad', 'Cantidad', 'Precio', 'Costo', 'Total'],

  // ---- Fase 3: Compras y Gastos ----
  Proveedores:     ['Id', 'Nombre', 'Contacto', 'WhatsApp', 'Notas', 'Activo'],
  ProveedorPrecios:['ProveedorId', 'Codigo', 'Precio', 'Actualizado'],
  Compras:         ['Id', 'Fecha', 'ProveedorId', 'Proveedor', 'Codigo', 'Producto', 'Cantidad', 'CostoUnit',
                    'Total', 'PrecioVenta', 'FacturaId', 'FacturaUrl', 'Usuario'],
  Gastos:          ['Id', 'Fecha', 'Categoria', 'Monto', 'Descripcion', 'FotoId', 'FotoUrl', 'Recurrente',
                    'Origen', 'Referencia', 'Usuario'],
  Diezmos:         ['Id', 'Mes', 'Fecha', 'Monto', 'Nota', 'Usuario', 'Creado'],
  Pedidos:         ['Id', 'Numero', 'Fecha', 'Cliente', 'WhatsApp', 'Metodo', 'Nota', 'Items', 'Total', 'Estado',
                    'Venta', 'Atendido', 'Actualizado'],

  // ---- Fase 4: Empleados y marcas ----
  Empleados:       ['Id', 'Nombre', 'Cargo', 'WhatsApp', 'HoraEntrada', 'HoraSalida', 'SueldoSemanal',
                    'ValorHoraExtra', 'PinHash', 'Activo', 'DiasLaborables', 'ValorHora'],
  Excepciones:     ['Id', 'Fecha', 'EmpleadoId', 'Empleado', 'Tipo', 'Hora', 'Pagado', 'Motivo', 'Estado', 'Origen',
                    'Aviso', 'FotoId', 'FotoUrl', 'Creado', 'RevisadoPor'],
  Marcas:          ['Id', 'Fecha', 'EmpleadoId', 'Empleado', 'Tipo', 'Lat', 'Lng', 'PrecisionM', 'DistanciaM',
                    'FotoId', 'FotoUrl', 'Nota', 'Estado', 'RevisadoPor'],
  RolesPago:       ['Id', 'EmpleadoId', 'Empleado', 'SemanaInicio', 'SemanaFin', 'Sueldo', 'HorasExtra',
                    'ValorHora', 'Total', 'PdfId', 'PdfUrl', 'Fecha', 'Descuentos'],

  // ---- Fase 5: Técnico ----
  ClientesTec:     ['Id', 'Nombre', 'WhatsApp', 'Direccion', 'Referencia', 'Lat', 'Lng', 'Notas', 'Creado'],
  Equipos:         ['Id', 'ClienteId', 'Tipo', 'BTU', 'Marca', 'Ubicacion', 'Notas'],
  Visitas:         ['Id', 'Fecha', 'Tecnico', 'TecnicoNombre', 'ClienteId', 'Cliente', 'WhatsApp', 'EquipoId', 'Equipo',
                    'TipoServicio', 'Observaciones', 'ManoObra', 'Repuestos', 'Monto', 'Metodo', 'FotosIds', 'FotosUrls',
                    'FirmaId', 'FirmaUrl', 'PdfId', 'PdfUrl', 'ProximaVisita', 'IntervaloMeses', 'Estado'],
  VisitaRepuestos: ['VisitaId', 'Codigo', 'Producto', 'Cantidad', 'Precio'],
  TecnicoMovs:     ['Id', 'Fecha', 'Tecnico', 'TecnicoNombre', 'Tipo', 'Categoria', 'Descripcion', 'Monto', 'FotoId', 'FotoUrl',
                    'Origen', 'Referencia'],
  AgendaTec:       ['Id', 'Fecha', 'Hora', 'Tecnico', 'TecnicoNombre', 'ClienteId', 'Cliente', 'EquipoId', 'Equipo',
                    'TipoServicio', 'Nota', 'Estado', 'VisitaId', 'Creado', 'CreadoPor']
};

// Columnas que deben guardarse como TEXTO (para no perder ceros a la izquierda).
const COLUMNAS_TEXTO = {
  Productos: ['Codigo'], Movimientos: ['Codigo'], Alertas: ['Codigo'], VentaDetalle: ['Numero', 'Codigo'],
  Ventas: ['Numero', 'WhatsApp', 'CedulaRuc', 'NumTransferencia'], Abonos: ['Numero', 'NumTransferencia'], Clientes: ['WhatsApp', 'CedulaRuc'], Proveedores: ['WhatsApp'],
  ProveedorPrecios: ['Codigo'], Compras: ['Codigo'], Empleados: ['WhatsApp', 'HoraEntrada', 'HoraSalida'],
  ClientesTec: ['WhatsApp'], VisitaRepuestos: ['Codigo'], Visitas: ['WhatsApp'], Equipos: ['BTU'], Usuarios: ['Usuario'], Excepciones: ['Fecha', 'Hora'], Diezmos: ['Mes'], Pedidos: ['Numero', 'WhatsApp', 'Venta']
};

const CONFIG_INICIAL = [
  ['NEGOCIO_NOMBRE', 'TERMOELECTRIC', 'Nombre del negocio'],
  ['NEGOCIO_DESCRIPCION', 'Servicios y repuestos de línea blanca', 'Texto bajo el nombre en PDFs'],
  ['NEGOCIO_WHATSAPP', '0968461807', 'WhatsApp del negocio'],
  ['NEGOCIO_INSTAGRAM', '@termoelectric', 'Instagram'],
  ['NEGOCIO_DIRECCION', '', 'Dirección del local'],
  ['NEGOCIO_CIUDAD', 'Guayaquil, Ecuador', 'Ciudad'],
  ['NEGOCIO_RUC', '', 'RUC (opcional, sale en la nota de venta)'],
  ['EMAIL_DUENO', '', 'Correo que recibe las alertas. Vacío = la cuenta dueña del script'],
  ['URL_SISTEMA', '', 'Link de GitHub Pages (para el botón del correo)'],
  ['STOCK_MIN_DEFECTO', 3, 'Stock mínimo por defecto'],
  ['LOCAL_LAT', -2.170998, 'Latitud del local (fase 4)'],
  ['LOCAL_LNG', -79.922359, 'Longitud del local (fase 4)'],
  ['RADIO_MARCA_M', 100, 'Distancia máxima permitida para marcar (m)'],
  ['TOLERANCIA_MIN', 5, 'Minutos de tolerancia para la entrada (después se descuenta el tiempo tarde)'],
  ['DIEZMO_PCT', 10, 'Porcentaje del diezmo sobre la ganancia del mes (lo vendido menos su costo, local + técnico)'],
  ['ALMUERZO_MIN', 60, 'Minutos de almuerzo (para calcular el valor de la hora normal)'],
  ['CORRELATIVO_VENTA', 0, 'Último número de nota de venta (no editar a mano)'],
  ['CORRELATIVO_COMPRA', 0, 'Último número de compra (no editar a mano)'],
  ['CORRELATIVO_PEDIDO', 0, 'Último número de pedido del link público (no editar a mano)'],
  ['PEDIDO_CUENTA', '', 'Datos de la cuenta para pagos por transferencia (se muestran al cliente en el link de pedidos)'],
  ['CORRELATIVO_SERVICIO', 0, 'Último número de servicio técnico (no editar a mano)'],
  ['NOTA_PIE', 'Gracias por su preferencia. Revise su producto antes de salir del local.', 'Texto al pie de la nota de venta'],
  ['LOGO_ID', '', 'Logo de los PDF en Drive (se carga solo al entrar como admin)']
];

const USUARIOS_INICIALES = [
  ['admin', 'Administrador', 'admin', '1234'],
  ['vendedor', 'Vendedor', 'vendedor', '1111'],
  ['tecnico', 'Técnico', 'tecnico', '2222']
];

function setup() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) throw new Error('Abre Apps Script desde la hoja de cálculo (Extensiones → Apps Script).');
  ss.setSpreadsheetTimeZone(TZ);
  PropertiesService.getScriptProperties().setProperty('SS_ID', ss.getId());
  sal_();

  sincronizarEsquema_(ss);
  PropertiesService.getScriptProperties().setProperty('ESQUEMA_V', String(ESQUEMA_VERSION));

  // Quita la "Hoja 1" vacía si existe

  ['Hoja 1', 'Sheet1', 'Hoja1'].forEach(function (n) {
    const sh = ss.getSheetByName(n);
    if (sh && ss.getSheets().length > 1 && sh.getLastRow() === 0) ss.deleteSheet(sh);
  });

  // Config
  const cfgSh = ss.getSheetByName('Config');
  const claves = cfgSh.getLastRow() > 1
    ? cfgSh.getRange(2, 1, cfgSh.getLastRow() - 1, 1).getValues().map(function (r) { return String(r[0]); })
    : [];
  CONFIG_INICIAL.forEach(function (r) { if (claves.indexOf(r[0]) === -1) cfgSh.appendRow(r); });

  // Usuarios iniciales (solo si la hoja está vacía)
  const usSh = ss.getSheetByName('Usuarios');
  if (usSh.getLastRow() < 2) {
    USUARIOS_INICIALES.forEach(function (u) {
      agregarFila_('Usuarios', { Usuario: u[0], Nombre: u[1], Rol: u[2], PinHash: hashPin_(u[3]), Activo: true, Creado: new Date() });
    });
  }

  carpetaRaiz_();
  MailApp.getRemainingDailyQuota(); // fuerza el permiso de correo

  if (ss.getSheetByName('Productos').getLastRow() < 2) cargarDatosDePrueba();
  if (ss.getSheetByName('Clientes').getLastRow() < 2) cargarClientesDePrueba();
  cargarDemoFase45();
  cargarDemoFase3();

  Logger.log('✅ Setup listo. Usuarios: admin/1234, vendedor/1111, tecnico/2222 (cámbialos en Ajustes).');
  Logger.log('📁 Carpeta de Drive: ' + carpetaRaiz_().getUrl());
}

/**
 * RECUPERAR ACCESO: si el dueño olvidó su PIN, ejecuta esta función desde el editor.
 * Deja al usuario "admin" activo, con rol admin y PIN 1234, y quita el bloqueo por intentos.
 * Luego entra y cambia el PIN en Ajustes.
 */
function resetearPinAdmin() {
  conLock_(function () {
    const u = leerTabla_('Usuarios').filter(function (r) { return String(r.Usuario).trim().toLowerCase() === 'admin'; })[0];
    const datos = { Usuario: 'admin', Nombre: 'Administrador', Rol: 'admin', PinHash: hashPin_('1234'), Activo: true };
    if (u) actualizarFila_('Usuarios', u._row, datos);
    else agregarFila_('Usuarios', Object.assign(datos, { Creado: new Date() }));
  });
  desbloquearUsuarios();
  Logger.log('✅ Usuario admin restablecido con PIN 1234. Cámbialo en Ajustes.');
}

/** Quita el bloqueo de "Demasiados intentos" a TODOS los usuarios (sin esperar los 10 minutos). */
function desbloquearUsuarios() {
  const nombres = leerTabla_('Usuarios').map(function (r) { return 'fail_' + String(r.Usuario).trim().toLowerCase(); });
  nombres.push('fail_admin', 'fail_administrador', 'fail_vendedor', 'fail_tecnico');
  CacheService.getScriptCache().removeAll(nombres);
  Logger.log('✅ Usuarios desbloqueados: ' + nombres.map(function (n) { return n.slice(5); }).join(', '));
}

/**
 * Versión del esquema de hojas. Al subirla, la próxima petición a la API crea
 * solas las hojas/columnas nuevas (no hace falta volver a ejecutar setup).
 */
const ESQUEMA_VERSION = 10;

function asegurarEsquema_() {
  const props = PropertiesService.getScriptProperties();
  if (Number(props.getProperty('ESQUEMA_V') || 0) >= ESQUEMA_VERSION) return;
  conLock_(function () {
    if (Number(props.getProperty('ESQUEMA_V') || 0) >= ESQUEMA_VERSION) return;
    sincronizarEsquema_(ss_());
    props.setProperty('ESQUEMA_V', String(ESQUEMA_VERSION));
    try { cargarDemoFase45(); } catch (e) { console.error('demo fase 4/5', e); }
    try { cargarDemoFase3(); } catch (e) { console.error('demo fase 3', e); }
  });
}

/** Crea las hojas que falten y agrega las columnas nuevas al final (nunca borra). */
function sincronizarEsquema_(ss) {
  Object.keys(SCHEMA).forEach(function (nombre) {
    let sh = ss.getSheetByName(nombre);
    const cols = SCHEMA[nombre];
    if (!sh) {
      sh = ss.insertSheet(nombre);
      sh.getRange(1, 1, 1, cols.length).setValues([cols]);
    } else {
      // Agrega columnas que falten (actualizaciones de fases siguientes)
      const lastCol = Math.max(sh.getLastColumn(), 1);
      const actuales = sh.getRange(1, 1, 1, lastCol).getValues()[0].map(String);
      const faltan = cols.filter(function (c) { return actuales.indexOf(c) === -1; });
      if (faltan.length) {
        const inicio = actuales.join('') === '' ? 1 : lastCol + 1;
        sh.getRange(1, inicio, 1, faltan.length).setValues([faltan]);
      }
    }
    const total = sh.getLastColumn();
    sh.getRange(1, 1, 1, total).setFontWeight('bold').setBackground('#0b0d12').setFontColor('#f5b301');
    sh.setFrozenRows(1);
    (COLUMNAS_TEXTO[nombre] || []).forEach(function (c) {
      const idx = sh.getRange(1, 1, 1, total).getValues()[0].indexOf(c);
      if (idx >= 0) sh.getRange(2, idx + 1, sh.getMaxRows() - 1, 1).setNumberFormat('@');
    });
  });
}

function cargarDatosDePrueba() {
  if (hoja_('Productos').getLastRow() >= 2) { Logger.log('Productos ya tiene datos. No se cargó nada.'); return; }
  const ahora = new Date();
  const P = productosDePrueba_();
  P.forEach(function (p) {
    agregarFila_('Productos', {
      Codigo: p[0], Nombre: p[1], Categoria: p[2], Marca: p[3], Unidad: p[4], Stock: p[5], StockMin: p[6],
      Costo: p[7], Precio: p[8], Ubicacion: p[9], AlertaEnviada: p[5] <= p[6], Activo: true,
      Creado: ahora, Actualizado: ahora
    });
    agregarFila_('Movimientos', {
      Id: id_('M'), Fecha: ahora, Codigo: p[0], Producto: p[1], Tipo: 'Entrada', Cantidad: p[5],
      StockAntes: 0, StockDespues: p[5], Referencia: '', Usuario: 'Sistema', Nota: 'Stock inicial (datos de prueba)'
    });
    if (p[5] <= p[6]) {
      agregarFila_('Alertas', {
        Id: id_('A'), Fecha: ahora, Tipo: p[5] <= 0 ? 'Agotado' : 'Stock bajo', Codigo: p[0],
        Mensaje: p[5] <= 0 ? p[1] + ' está AGOTADO.' : p[1] + ' llegó a su stock mínimo: quedan ' + cantidad_(p[5]) + ' ' + abrevUnidad_(p[4]) + ' (mínimo ' + p[6] + ').',
        Leida: false, CorreoEnviado: false
      });
    }
  });
  Logger.log('Se cargaron ' + P.length + ' productos de prueba.');
}

/** Clientes de ejemplo (fase 2). Bórralos de la hoja cuando empieces a trabajar en serio. */
function cargarClientesDePrueba() {
  if (hoja_('Clientes').getLastRow() >= 2) { Logger.log('Clientes ya tiene datos.'); return; }
  [
    ['Carlos Mendoza', '0991234567', '0912345678'],
    ['Refrigeración del Pacífico', '0987654321', '0992345678001'],
    ['Ana Torres', '0961122334', ''],
    ['Luis Vera', '0975566778', '0923456789'],
    ['Hotel Malecón', '0943322110', '0990011223001']
  ].forEach(function (c) {
    agregarFila_('Clientes', { Id: id_('C'), Nombre: c[0], WhatsApp: c[1], CedulaRuc: c[2], Direccion: '', Email: '',
      Descuento: 0, Creado: new Date() });
    Utilities.sleep(5);
  });
  Logger.log('Se cargaron 5 clientes de prueba.');
}

/**
 * Datos de ejemplo de fases 4 y 5 (solo si las hojas están vacías):
 * 2 empleados (PIN 1234) con marcas de la semana pasada, 3 clientes del técnico con equipos y visitas.
 */
function cargarDemoFase45() {
  const hoy = new Date();
  const dia = function (n, h, m) { const d = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate() + n, h || 12, m || 0); return d; };
  if (hoja_('Empleados').getLastRow() < 2) {
    const emps = [['E-DEMO1', 'Pedro Gómez', 'Ayudante de taller', '0991112233', 180, 5],
                  ['E-DEMO2', 'María Salazar', 'Atención al cliente', '0982223344', 150, 4]];
    emps.forEach(function (e) {
      agregarFila_('Empleados', { Id: e[0], Nombre: e[1], Cargo: e[2], WhatsApp: e[3], HoraEntrada: '08:00', HoraSalida: '18:00',
        SueldoSemanal: e[4], ValorHoraExtra: e[5], PinHash: hashPin_('1234'), Activo: true, DiasLaborables: 5 });
    });
    // Semana pasada: lunes a viernes. Pedro llega tarde el martes y se queda 2 h extra el jueves y viernes.
    const lunesPasado = -((hoy.getDay() + 6) % 7) - 7;
    const lat = num_(cfg_('LOCAL_LAT', -2.170998)), lng = num_(cfg_('LOCAL_LNG', -79.922359));
    const plan = { 'E-DEMO1': [[8, 0, 18, 0], [8, 25, 18, 0], [7, 55, 18, 0], [8, 0, 20, 0], [8, 5, 20, 0]],
                   'E-DEMO2': [[7, 58, 18, 0], [8, 0, 18, 30], [8, 40, 18, 0], [8, 0, 18, 0], [7, 59, 18, 0]] };
    emps.forEach(function (e) {
      plan[e[0]].forEach(function (h, i) {
        [['Entrada', h[0], h[1]], ['Salida', h[2], h[3]]].forEach(function (t, j) {
          const lejos = e[0] === 'E-DEMO2' && i === 2 && j === 0; // una marca lejos del local (para ver el rojo)
          agregarFila_('Marcas', { Id: 'MK-DEMO-' + e[0].slice(-1) + i + j, Fecha: dia(lunesPasado + i, t[1], t[2]), EmpleadoId: e[0], Empleado: e[1],
            Tipo: t[0], Lat: lejos ? lat + 0.004 : lat + 0.0002, Lng: lejos ? lng + 0.003 : lng, PrecisionM: 12, DistanciaM: lejos ? 555 : 22,
            FotoId: '', FotoUrl: '', Nota: lejos ? 'Pasé comprando repuestos' : (t[0] === 'Entrada' ? 'Llegué al local' : 'Salgo'),
            Estado: lejos ? 'Pendiente' : 'Aprobada', RevisadoPor: lejos ? '' : 'Administrador' });
        });
      });
    });
  }
  if (hoja_('ClientesTec').getLastRow() < 2) {
    const cs = [['CT-DEMO1', 'Jorge Andrade', '0995556677', 'Urdesa Central, calle Las Monjas 214', 'Casa blanca, portón negro'],
                ['CT-DEMO2', 'Restaurante El Manglar', '0984443322', 'Malecón del Salado, local 5', 'Junto a la farmacia'],
                ['CT-DEMO3', 'Patricia León', '0967778899', 'Samanes 4, mz 210 villa 8', '']];
    cs.forEach(function (c) { agregarFila_('ClientesTec', { Id: c[0], Nombre: c[1], WhatsApp: c[2], Direccion: c[3], Referencia: c[4], Lat: '', Lng: '', Notas: '', Creado: dia(-120) }); });
    const eqs = [['EQ-DEMO1', 'CT-DEMO1', 'Split', '12.000', 'LG', 'Dormitorio'], ['EQ-DEMO2', 'CT-DEMO1', 'Split', '18.000', 'Samsung', 'Sala'],
                 ['EQ-DEMO3', 'CT-DEMO2', 'Cassette', '36.000', 'Midea', 'Comedor'], ['EQ-DEMO4', 'CT-DEMO3', 'Mini split', '12.000', 'Gree', 'Oficina']];
    eqs.forEach(function (q) { agregarFila_('Equipos', { Id: q[0], ClienteId: q[1], Tipo: q[2], BTU: "'" + q[3], Marca: q[4], Ubicacion: q[5], Notas: '' }); });
    const fmt = function (d) { return Utilities.formatDate(d, TZ, 'yyyy-MM-dd'); };
    const vs = [['S-DEMO1', -95, 'CT-DEMO1', 'Jorge Andrade', 'EQ-DEMO1', 'Split 12.000 BTU LG (Dormitorio)', 'Limpieza', 35, 3, -5],
                ['S-DEMO2', -60, 'CT-DEMO2', 'Restaurante El Manglar', 'EQ-DEMO3', 'Cassette 36.000 BTU Midea (Comedor)', 'Mantenimiento preventivo', 80, 3, 2],
                ['S-DEMO3', -2, 'CT-DEMO3', 'Patricia León', 'EQ-DEMO4', 'Mini split 12.000 BTU Gree (Oficina)', 'Instalación', 120, 4, 120]];
    vs.forEach(function (v) {
      agregarFila_('Visitas', { Id: v[0], Fecha: dia(v[1], 10), Tecnico: 'tecnico', TecnicoNombre: 'Técnico', ClienteId: v[2], Cliente: v[3], WhatsApp: '',
        EquipoId: v[4], Equipo: v[5], TipoServicio: v[6], Observaciones: 'Servicio de ejemplo (datos de prueba).', ManoObra: v[7], Repuestos: 0, Monto: v[7],
        Metodo: 'Efectivo', FotosIds: '', FotosUrls: '', FirmaId: '', FirmaUrl: '', PdfId: '', PdfUrl: '', ProximaVisita: fmt(dia(v[9])), IntervaloMeses: v[8], Estado: 'Realizada' });
      agregarFila_('TecnicoMovs', { Id: 'TM-' + v[0], Fecha: dia(v[1], 10), Tecnico: 'tecnico', TecnicoNombre: 'Técnico', Tipo: 'Ingreso', Categoria: 'Servicio',
        Descripcion: v[6] + ' · ' + v[3], Monto: v[7], FotoId: '', FotoUrl: '', Origen: 'Visita', Referencia: v[0] });
    });
    agregarFila_('TecnicoMovs', { Id: 'TM-DEMO-G1', Fecha: dia(0, 9), Tecnico: 'tecnico', TecnicoNombre: 'Técnico', Tipo: 'Gasto', Categoria: 'Gasolina',
      Descripcion: 'Gasolina de la moto', Monto: 5, FotoId: '', FotoUrl: '', Origen: 'Manual', Referencia: '' });
  }
}

/** [Codigo, Nombre, Categoria, Marca, Unidad, Stock, StockMin, Costo, Precio, Ubicacion] */
function productosDePrueba_() {
  return [
    ['GAS-0001', 'Gas refrigerante R410A', 'Gases', 'Genetron', 'libra', 24, 5, 6.00, 8.50, 'A1'],
    ['GAS-0002', 'Gas refrigerante R22', 'Gases', 'Freon', 'libra', 4, 5, 7.00, 10.00, 'A1'],
    ['GAS-0003', 'Gas refrigerante R134a', 'Gases', 'Genetron', 'libra', 12, 5, 5.50, 8.00, 'A1'],
    ['GAS-0004', 'Gas refrigerante R600a', 'Gases', 'Dorgas', 'libra', 0, 3, 9.00, 13.00, 'A2'],
    ['AIR-0001', 'Capacitor 35+5 µF 440V', 'Aires', 'Genteq', 'unidad', 15, 4, 6.50, 12.00, 'B1'],
    ['AIR-0002', 'Capacitor 45+5 µF 440V', 'Aires', 'Genteq', 'unidad', 3, 4, 7.20, 13.50, 'B1'],
    ['AIR-0003', 'Tarjeta universal para split', 'Aires', 'QD-U03C', 'unidad', 6, 2, 18.00, 35.00, 'B2'],
    ['AIR-0004', 'Control remoto universal de aire', 'Aires', 'K-1028E', 'unidad', 20, 5, 3.50, 8.00, 'B2'],
    ['AIR-0005', 'Motor ventilador condensador 1/6 HP', 'Aires', 'Fasco', 'unidad', 2, 2, 38.00, 60.00, 'B3'],
    ['AIR-0006', 'Tubo de cobre 1/4"', 'Aires', 'Mueller', 'metro', 45, 10, 2.10, 3.50, 'C1'],
    ['AIR-0007', 'Tubo de cobre 3/8"', 'Aires', 'Mueller', 'metro', 30, 10, 3.20, 5.00, 'C1'],
    ['AIR-0008', 'Cinta vinil para tubería', 'Aires', '', 'unidad', 40, 10, 0.80, 2.00, 'C2'],
    ['REF-0001', 'Termostato de refrigeradora', 'Refrigeradoras', 'Robertshaw', 'unidad', 8, 3, 9.00, 18.00, 'D1'],
    ['REF-0002', 'Filtro secador 15 g', 'Refrigeradoras', 'Danfoss', 'unidad', 25, 5, 1.80, 4.00, 'D1'],
    ['REF-0003', 'Relay + protector de compresor', 'Refrigeradoras', 'Embraco', 'unidad', 0, 3, 4.50, 9.00, 'D2'],
    ['REF-0004', 'Compresor 1/4 HP R134a', 'Refrigeradoras', 'Embraco EMIS70', 'unidad', 3, 2, 95.00, 140.00, 'D3'],
    ['LAV-0001', 'Bomba de desagüe para lavadora', 'Lavadoras', 'Askoll', 'unidad', 7, 3, 14.00, 25.00, 'E1'],
    ['LAV-0002', 'Timer de lavadora 7 cables', 'Lavadoras', 'Mabe', 'unidad', 4, 3, 16.00, 30.00, 'E1'],
    ['LAV-0003', 'Banda de transmisión 4L', 'Lavadoras', 'Gates', 'unidad', 9, 3, 3.50, 7.00, 'E2'],
    ['COC-0001', 'Quemador de cocina 4"', 'Cocinas', 'Indurama', 'unidad', 12, 4, 3.00, 6.50, 'F1'],
    ['COC-0002', 'Resistencia de horno 1500 W', 'Cocinas', 'Mabe', 'unidad', 3, 3, 11.00, 22.00, 'F1'],
    ['MIC-0001', 'Magnetrón de microondas', 'Microondas', 'LG 2M214', 'unidad', 2, 2, 28.00, 50.00, 'F2'],
    ['MIC-0002', 'Fusible cerámico 20 A', 'Microondas', '', 'unidad', 30, 10, 0.40, 1.50, 'F2']
  ];
}

/** Datos de ejemplo de la Fase 3 (solo si las hojas están vacías). */
function cargarDemoFase3() {
  const hoy = new Date();
  const dia = function (n, h) { return new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate() + n, h || 10); };
  if (hoja_('Proveedores').getLastRow() < 2) {
    [['PR-DEMO1', 'Refrigeración del Pacífico', 'Luis Vera', '0991234001', 'Gases y repuestos de aire. Entrega en 24 h.'],
     ['PR-DEMO2', 'Frío Total Distribuidora', 'Ana Cedeño', '0991234002', 'Mejor precio en cobre y capacitores.'],
     ['PR-DEMO3', 'Repuestos Línea Blanca GYE', 'Carlos Mora', '0991234003', 'Lavadoras y refrigeradoras.']]
      .forEach(function (p) { agregarFila_('Proveedores', { Id: p[0], Nombre: p[1], Contacto: p[2], WhatsApp: p[3], Notas: p[4], Activo: true }); });
    [['PR-DEMO1', 'GAS-0001', 6.00], ['PR-DEMO2', 'GAS-0001', 5.75], ['PR-DEMO3', 'GAS-0001', 6.40],
     ['PR-DEMO1', 'GAS-0002', 7.00], ['PR-DEMO2', 'GAS-0002', 7.30],
     ['PR-DEMO1', 'AIR-0001', 6.80], ['PR-DEMO2', 'AIR-0001', 6.50],
     ['PR-DEMO1', 'AIR-0006', 2.30], ['PR-DEMO2', 'AIR-0006', 2.10],
     ['PR-DEMO3', 'REF-0004', 95.00], ['PR-DEMO1', 'REF-0004', 102.00],
     ['PR-DEMO3', 'LAV-0001', 14.00], ['PR-DEMO3', 'LAV-0002', 16.00]]
      .forEach(function (k) { if (buscarProducto_(k[1])) agregarFila_('ProveedorPrecios', { ProveedorId: k[0], Codigo: k[1], Precio: k[2], Actualizado: dia(-10) }); });
  }
  if (hoja_('Compras').getLastRow() < 2 && buscarProducto_('GAS-0001')) {
    // Historial de ejemplo (el stock de los productos de ejemplo ya lo incluye)
    [['C-DEMO1', -12, 'PR-DEMO2', 'Frío Total Distribuidora', [['GAS-0001', 'Gas refrigerante R410A', 10, 6.00, 8.50], ['AIR-0006', 'Tubo de cobre 1/4"', 20, 2.10, 3.50]]],
     ['C-DEMO2', -4, 'PR-DEMO3', 'Repuestos Línea Blanca GYE', [['LAV-0001', 'Bomba de desagüe para lavadora', 4, 14.00, 25.00]]]]
      .forEach(function (c) {
        c[4].forEach(function (x) {
          agregarFila_('Compras', { Id: c[0], Fecha: dia(c[1]), ProveedorId: c[2], Proveedor: c[3], Codigo: x[0], Producto: x[1], Cantidad: x[2],
            CostoUnit: x[3], Total: redondear_(x[2] * x[3], 2), PrecioVenta: x[4], FacturaId: '', FacturaUrl: '', Usuario: 'Administrador' });
        });
      });
  }
  const manuales = leerTabla_('Gastos').filter(function (g) { return !g.Origen || g.Origen === 'Manual' || g.Origen === 'Recurrente'; });
  if (!manuales.length) {
    const ini = new Date(hoy.getFullYear(), hoy.getMonth(), 1, 10);
    const enMes = function (d) { return new Date(ini.getFullYear(), ini.getMonth(), Math.min(d, hoy.getDate()), 10); };
    [['Alquiler', 300, 'Alquiler del local', true, 1], ['Internet', 25, 'Plan de internet', true, 3],
     ['Luz', 46.80, 'Planilla de luz', false, 5], ['Comida', 12.50, 'Almuerzo del equipo', false, 6]]
      .forEach(function (g) {
        agregarFila_('Gastos', { Id: id_('G'), Fecha: enMes(g[4]), Categoria: g[0], Monto: g[1], Descripcion: g[2], Recurrente: g[3],
          Origen: 'Manual', Referencia: '', Usuario: 'Administrador' });
      });
  }
}
