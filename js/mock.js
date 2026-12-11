/**
 * mock.js — MODO DEMO.
 * Imita la API de Apps Script usando localStorage, con los mismos nombres de
 * acciones y las mismas reglas (stock, movimientos, alertas una sola vez).
 * Solo se usa cuando CONFIG.API_URL está vacía.
 * Para reiniciar los datos de prueba: en la consola escribe  Mock.reset()
 */
(function () {
  const KEY = 'te_demo_db_v1';
  const CATS = ['Aires', 'Refrigeradoras', 'Lavadoras', 'Cocinas', 'Microondas', 'Gases', 'Otros'];
  const PREF = { Aires: 'AIR', Refrigeradoras: 'REF', Lavadoras: 'LAV', Cocinas: 'COC', Microondas: 'MIC', Gases: 'GAS', Otros: 'OTR' };
  const ENTRAN = ['Entrada', 'Compra', 'Devolución'];

  const pad = (n) => String(n).padStart(2, '0');
  const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
  const diasAtras = (n, h = 10) => { const d = new Date(); d.setDate(d.getDate() - n); d.setHours(h, Math.floor(Math.random() * 59), 0); return d; };
  const id = (p) => p + Date.now().toString(36) + Math.floor(Math.random() * 1e4);
  const r3 = (n) => Math.round(n * 1000) / 1000;

  const SEED = [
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

  function seed() {
    const db = {
      config: {
        NEGOCIO_NOMBRE: 'TERMOELECTRIC', NEGOCIO_DESCRIPCION: 'Servicios y repuestos de línea blanca',
        NEGOCIO_WHATSAPP: '0968461807', NEGOCIO_INSTAGRAM: '@termoelectric', NEGOCIO_DIRECCION: '',
        NEGOCIO_CIUDAD: 'Guayaquil, Ecuador', NEGOCIO_RUC: '', EMAIL_DUENO: '', URL_SISTEMA: '',
        STOCK_MIN_DEFECTO: 3, LOCAL_LAT: -2.170998, LOCAL_LNG: -79.922359, RADIO_MARCA_M: 100,
        NOTA_PIE: 'Gracias por su preferencia. Revise su producto antes de salir del local.'
      },
      usuarios: [
        { Usuario: 'admin', Nombre: 'Administrador', Rol: 'admin', Pin: '1234', Activo: true, Creado: iso(diasAtras(30)) },
        { Usuario: 'vendedor', Nombre: 'María Vendedora', Rol: 'vendedor', Pin: '1111', Activo: true, Creado: iso(diasAtras(30)) },
        { Usuario: 'tecnico', Nombre: 'Jhon Técnico', Rol: 'tecnico', Pin: '2222', Activo: true, Creado: iso(diasAtras(30)) }
      ],
      sesiones: {}, productos: [], movimientos: [], alertas: []
    };
    SEED.forEach((s, i) => {
      const [Codigo, Nombre, Categoria, Marca, Unidad, Stock, StockMin, Costo, Precio, Ubicacion] = s;
      const vendido = Math.max(0, Math.round((StockMin + 3) * ((i % 4) + 1) / 2));
      const inicial = Stock + vendido;
      db.productos.push({ Codigo, Nombre, Categoria, Marca, Unidad, Stock, StockMin, Costo, Precio, Ubicacion,
        FotoId: '', FotoUrl: '', AlertaEnviada: Stock <= StockMin, Activo: true, Actualizado: iso(diasAtras(2)) });
      db.movimientos.push({ Id: id('M'), Fecha: iso(diasAtras(20 + (i % 5), 9)), Codigo, Producto: Nombre, Tipo: 'Entrada',
        Cantidad: inicial, StockAntes: 0, StockDespues: inicial, Referencia: '', Usuario: 'Administrador', Nota: 'Stock inicial' });
      if (vendido) {
        const a = Math.ceil(vendido / 2);
        db.movimientos.push({ Id: id('M'), Fecha: iso(diasAtras(8 + (i % 3), 11)), Codigo, Producto: Nombre, Tipo: 'Salida',
          Cantidad: -a, StockAntes: inicial, StockDespues: inicial - a, Referencia: '', Usuario: 'María Vendedora', Nota: 'Venta mostrador' });
        db.movimientos.push({ Id: id('M'), Fecha: iso(diasAtras(1 + (i % 4), 16)), Codigo, Producto: Nombre, Tipo: 'Salida',
          Cantidad: -(vendido - a), StockAntes: inicial - a, StockDespues: Stock, Referencia: '', Usuario: 'María Vendedora', Nota: 'Venta mostrador' });
      }
      if (Stock <= StockMin) {
        db.alertas.push({ Id: id('A'), Fecha: iso(diasAtras(1 + (i % 4), 16)), Tipo: Stock <= 0 ? 'Agotado' : 'Stock bajo', Codigo,
          Mensaje: Stock <= 0 ? `${Nombre} está AGOTADO.` : `${Nombre} llegó a su stock mínimo: quedan ${Stock} ${U.uni(Unidad)} (mínimo ${StockMin}).`,
          Leida: false, CorreoEnviado: true });
      }
    });
    seedVentas(db);
    return db;
  }

  /* ---- Fase 2: clientes y ventas de ejemplo ---- */
  function seedVentas(db) {
    let semilla = 7;
    const rnd = () => { semilla = (semilla * 9301 + 49297) % 233280; return semilla / 233280; };
    const CLI = [
      ['Carlos Mendoza', '0991234567', '0912345678'], ['Refrigeración del Pacífico', '0987654321', '0992345678001'],
      ['Ana Torres', '0961122334', ''], ['Luis Vera', '0975566778', '0923456789'], ['Hotel Malecón', '0943322110', '0990011223001'],
      ['María Quiñónez', '0958877665', ''], ['Técnicos Unidos S.A.', '0939988776', '0991122334001'], ['Jorge Castro', '0984433221', '0934567890']
    ];
    db.config.NOTA_PIE = db.config.NOTA_PIE || 'Gracias por su preferencia. Revise su producto antes de salir del local.';
    db.clientes = CLI.map((c, i) => ({ Id: 'C' + (1000 + i), Nombre: c[0], WhatsApp: c[1], CedulaRuc: c[2], Direccion: '', Email: '',
      Descuento: 0, Creado: iso(diasAtras(40 - i)) }));
    db.ventas = []; db.ventaDetalle = []; db.correlativo = 0;
    const peso = [5, 4, 1, 2, 3, 1, 4, 2]; // los primeros compran más
    const vendibles = db.productos.filter((p) => p.Precio > 0);
    for (let k = 0; k < 30; k++) {
      const dias = k < 3 ? 0 : Math.floor(rnd() * 32);
      // Ventas de "hoy": unos minutos/horas antes de ahora, para que nunca queden en el futuro
      const fecha = k < 3 ? new Date(Date.now() - (k + 1) * 47 * 60000) : diasAtras(dias, 9 + Math.floor(rnd() * 9));
      let cli = null;
      if (rnd() > 0.2) { let t = rnd() * 22, i = 0; while (t > peso[i]) { t -= peso[i]; i++; } cli = db.clientes[Math.min(i, 7)]; }
      const n = 1 + Math.floor(rnd() * 3);
      const items = [];
      for (let j = 0; j < n; j++) {
        const p = vendibles[Math.floor(rnd() * vendibles.length)];
        if (items.some((x) => x.Codigo === p.Codigo)) continue;
        const cant = p.Unidad === 'unidad' ? 1 + Math.floor(rnd() * 2) : 1 + Math.floor(rnd() * 5);
        items.push({ Codigo: p.Codigo, Producto: p.Nombre, Unidad: p.Unidad, Cantidad: cant, Precio: p.Precio, Costo: p.Costo, Total: U.round(cant * p.Precio, 2) });
      }
      const total = U.round(items.reduce((s, x) => s + x.Total, 0), 2);
      const ef = rnd() > 0.35;
      const rec = ef ? ([5, 10, 20, 50, 100].find((b) => b >= total) || Math.ceil(total)) : total;
      db.ventas.push({ Numero: '', Fecha: iso(fecha), ClienteId: cli ? cli.Id : '', Cliente: cli ? cli.Nombre : 'Consumidor final',
        WhatsApp: cli ? cli.WhatsApp : '', CedulaRuc: cli ? cli.CedulaRuc : '', Total: total, Recibido: rec, Vuelto: U.round(rec - total, 2),
        Metodo: ef ? 'Efectivo' : 'Transferencia', PdfId: '', PdfUrl: '', Usuario: 'María Vendedora', Estado: 'Emitida', _items: items });
    }
    db.ventas.sort((a, b) => a.Fecha.localeCompare(b.Fecha)).forEach((v) => {
      v.Numero = String(++db.correlativo).padStart(6, '0');
      v._items.forEach((it) => db.ventaDetalle.push(Object.assign({ Numero: v.Numero }, it)));
      delete v._items;
    });
    seedPendientes(db);
  }

  /** Dos notas de ejemplo con saldo y entrega pendientes (para ver la función de abonos). */
  function seedPendientes(db) {
    db.abonos = [];
    const conCliente = db.ventas.filter((v) => v.ClienteId && v.Total >= 20).slice(-2);
    conCliente.forEach((v, i) => {
      const pagado = U.round(Math.floor(v.Total / 2), 2);
      Object.assign(v, { Subtotal: v.Total, Descuento: 0, Pagado: pagado, Saldo: U.round(v.Total - pagado, 2),
        EstadoPago: 'Pendiente', Entrega: i === 0 ? 'Pendiente' : 'Entregado', Recibido: v.Metodo === 'Efectivo' ? pagado : 0, Vuelto: 0,
        Banco: v.Metodo === 'Transferencia' ? 'Pichincha' : '', NumTransferencia: v.Metodo === 'Transferencia' ? String(48213570 + i) : '' });
      db.abonos.push({ Id: 'AB-demo' + i, Fecha: v.Fecha, Numero: v.Numero, Monto: pagado, Metodo: v.Metodo, Banco: v.Banco,
        NumTransferencia: v.NumTransferencia, ComprobanteUrl: '', Usuario: v.Usuario });
    });
  }

  /** Venta con los campos nuevos (las notas viejas del demo se consideran pagadas y entregadas). */
  function pubVenta(v) {
    const o = clone(v);
    if (o.Subtotal === undefined) o.Subtotal = o.Total;
    if (o.Descuento === undefined) o.Descuento = 0;
    if (o.Pagado === undefined) o.Pagado = o.Total;
    if (o.Saldo === undefined) o.Saldo = U.round(o.Total - o.Pagado, 2);
    if (!o.Entrega) o.Entrega = 'Entregado';
    o.Banco = o.Banco || ''; o.NumTransferencia = o.NumTransferencia || ''; o.ComprobanteUrl = o.ComprobanteUrl || '';
    return o;
  }
  function detalleVentaDemo(v) {
    return { venta: pubVenta(v), detalle: clone(db.ventaDetalle.filter((x) => x.Numero === v.Numero)),
      abonos: clone((db.abonos || []).filter((a) => a.Numero === v.Numero)), aviso: '' };
  }
  function datosTr(d) {
    if (d.metodo !== 'Transferencia') return { banco: '', num: '' };
    const num = String(d.numTransferencia || '').replace(/\s+/g, '');
    if (num) {
      const usado = db.ventas.find((v) => String(v.NumTransferencia || '') === num) || db.abonos.find((a) => String(a.NumTransferencia || '') === num);
      if (usado) throw new Error('El N° de transferencia ' + num + ' ya se registró en la nota ' + usado.Numero + '.');
    }
    return { banco: String(d.banco || '').trim(), num };
  }

  let db = null;
  function load() {
    if (db) return db;
    try { db = JSON.parse(localStorage.getItem(KEY)); } catch (e) { db = null; }
    if (!db) { db = seed(); save(); }
    if (!db.clientes) { seedVentas(db); save(); } // datos demo creados antes de la fase 2
    if (!db.abonos) { seedPendientes(db); save(); } // antes de descuentos y abonos
    return db;
  }
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(db)); }
    catch (e) { throw new Error('El almacenamiento del navegador está lleno (fotos demasiado grandes en modo demo).'); }
  }
  const clone = (o) => JSON.parse(JSON.stringify(o));
  const buscar = (cod) => db.productos.find((p) => p.Codigo.toUpperCase() === String(cod || '').trim().toUpperCase());
  const pub = (p) => { const o = clone(p); delete o.AlertaEnviada; delete o.Activo; return o; };

  function revisarAlerta(p) {
    const stock = +p.Stock, min = +p.StockMin;
    if (stock <= min && !p.AlertaEnviada) {
      const tipo = stock <= 0 ? 'Agotado' : 'Stock bajo';
      const mensaje = tipo === 'Agotado' ? `${p.Nombre} está AGOTADO.`
        : `${p.Nombre} llegó a su stock mínimo: quedan ${U.qty(stock)} ${U.uni(p.Unidad)} (mínimo ${U.qty(min)}).`;
      db.alertas.push({ Id: id('A'), Fecha: iso(new Date()), Tipo: tipo, Codigo: p.Codigo, Mensaje: mensaje, Leida: false, CorreoEnviado: true });
      p.AlertaEnviada = true;
      console.info('[DEMO] Correo de alerta simulado →', mensaje);
      return { tipo, mensaje, correo: true, codigo: p.Codigo };
    }
    if (stock > min && p.AlertaEnviada) p.AlertaEnviada = false;
    return null;
  }

  function mover(o) {
    const p = buscar(o.codigo);
    if (!p || !p.Activo) throw new Error('Producto no encontrado: ' + o.codigo);
    const cant = r3(U.num(o.cantidad)), antes = +p.Stock;
    let despues, movCant;
    if (o.tipo === 'Ajuste') {
      if (cant < 0) throw new Error('El stock contado no puede ser negativo.');
      despues = cant; movCant = r3(despues - antes);
    } else {
      if (!(cant > 0)) throw new Error('La cantidad debe ser mayor a 0.');
      const entra = ENTRAN.includes(o.tipo);
      despues = entra ? antes + cant : antes - cant; movCant = entra ? cant : -cant;
      if (despues < 0) throw new Error(`Stock insuficiente de "${p.Nombre}". Disponible: ${U.qty(antes)} ${U.uni(p.Unidad)}.`);
    }
    p.Stock = r3(despues); p.Actualizado = iso(new Date());
    const mov = { Id: id('M'), Fecha: o.fecha && o.fecha < iso(new Date()).slice(0, 10) ? o.fecha + 'T12:00:00' : iso(new Date()), Codigo: p.Codigo, Producto: p.Nombre, Tipo: o.tipo, Cantidad: movCant,
      StockAntes: antes, StockDespues: p.Stock, Referencia: o.referencia || '', Usuario: o.usuario || '', Nota: o.nota || '' };
    db.movimientos.push(mov);
    const alerta = revisarAlerta(p);
    return { producto: pub(p), movimiento: mov, alerta };
  }

  const H = {
    'auth.login'(d) {
      const u = db.usuarios.find((x) => x.Usuario === String(d.usuario || '').trim().toLowerCase() && x.Activo);
      if (!u || u.Pin !== String(d.pin || '').trim()) throw new Error('Usuario o PIN incorrecto.');
      const token = id('T');
      const s = { usuario: u.Usuario, nombre: u.Nombre, rol: u.Rol };
      db.sesiones[token] = s;
      return { token, usuario: s };
    },
    'auth.logout'(d, u, token) { delete db.sesiones[token]; return true; },
    'config.get'() { return clone(db.config); },
    'config.save'(d) {
      if (d.EMAIL_DUENO && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(d.EMAIL_DUENO)) throw new Error('Correo del dueño no válido.');
      Object.keys(db.config).forEach((k) => { if (k in d) db.config[k] = d[k]; });
      return clone(db.config);
    },
    'usuarios.list'() { return db.usuarios.map(({ Pin, ...r }) => r); },
    'usuarios.save'(d, yo) {
      const usuario = String(d.Usuario || '').trim().toLowerCase();
      if (!/^[a-z0-9._-]{3,20}$/.test(usuario)) throw new Error('Usuario: 3 a 20 letras/números, sin espacios.');
      if (!String(d.Nombre || '').trim()) throw new Error('El nombre es obligatorio.');
      if (d.Pin && !/^\d{4,6}$/.test(d.Pin)) throw new Error('El PIN debe tener de 4 a 6 números.');
      let u = db.usuarios.find((x) => x.Usuario === usuario);
      if (u && d.nuevo) throw new Error('Ese usuario ya existe.');
      if (u && usuario === yo.usuario && (d.Rol !== 'admin' || !d.Activo)) throw new Error('No puedes quitarte el rol de admin ni desactivarte a ti mismo.');
      if (!u) { if (!d.Pin) throw new Error('Asigna un PIN al nuevo usuario.'); u = { Usuario: usuario, Creado: iso(new Date()) }; db.usuarios.push(u); }
      Object.assign(u, { Nombre: d.Nombre.trim(), Rol: d.Rol, Activo: d.Activo !== false });
      if (d.Pin) u.Pin = d.Pin;
      return true;
    },
    'productos.list'() { return db.productos.filter((p) => p.Activo).map(pub); },
    'productos.save'(d, u) {
      const nombre = String(d.Nombre || '').trim();
      if (!nombre) throw new Error('El nombre es obligatorio.');
      const cat = CATS.includes(d.Categoria) ? d.Categoria : 'Otros';
      const datos = {
        Nombre: nombre, Categoria: cat, Marca: d.Marca || '', Unidad: d.Unidad || 'unidad',
        StockMin: d.StockMin === '' || d.StockMin == null ? +db.config.STOCK_MIN_DEFECTO : U.num(d.StockMin),
        Costo: U.num(d.Costo), Precio: U.num(d.Precio), Ubicacion: d.Ubicacion || '', Actualizado: iso(new Date())
      };
      if (d.FotoBase64) datos.FotoUrl = d.FotoBase64;
      if (d.QuitarFoto) datos.FotoUrl = '';
      let p, alerta = null;
      if (d.editar) {
        p = buscar(d.Codigo); if (!p) throw new Error('Producto no encontrado.');
        Object.assign(p, datos);
        alerta = revisarAlerta(p);
      } else {
        let cod = String(d.Codigo || '').trim().toUpperCase();
        if (!cod) {
          const pre = PREF[cat];
          const max = db.productos.reduce((m, x) => { const r = x.Codigo.match(new RegExp('^' + pre + '-(\\d+)$')); return r ? Math.max(m, +r[1]) : m; }, 0);
          cod = pre + '-' + String(max + 1).padStart(4, '0');
        }
        if (!/^[A-Z0-9._-]{2,30}$/.test(cod)) throw new Error('Código no válido (solo letras, números y guiones).');
        if (buscar(cod)) throw new Error('Ya existe un producto con el código ' + cod + '.');
        p = Object.assign({ Codigo: cod, Stock: 0, FotoId: '', FotoUrl: '', AlertaEnviada: false, Activo: true }, datos);
        db.productos.push(p);
        alerta = U.num(d.Stock) > 0
          ? mover({ codigo: cod, tipo: 'Entrada', cantidad: d.Stock, nota: 'Stock inicial', usuario: u.nombre }).alerta
          : revisarAlerta(p);
      }
      return { producto: pub(p), alerta };
    },
    'productos.delete'(d) { const p = buscar(d.Codigo); if (!p) throw new Error('Producto no encontrado.'); p.Activo = false; return true; },
    'stock.mover'(d, u) {
      if (!['Entrada', 'Salida', 'Ajuste'].includes(d.tipo)) throw new Error('Tipo de movimiento no válido.');
      return mover({ codigo: d.codigo, tipo: d.tipo, cantidad: d.cantidad, fecha: d.tipo === 'Ajuste' ? '' : d.fecha, nota: d.nota, usuario: u.nombre });
    },
    'movimientos.list'(d) {
      const c = String(d.codigo || '').toUpperCase();
      return db.movimientos.filter((m) => !c || m.Codigo.toUpperCase() === c)
        .sort((a, b) => b.Fecha.localeCompare(a.Fecha)).slice(0, d.limite || 200).map(clone);
    },
    /* ---- Fase 2: ventas ---- */
    'ventas.crear'(d, u) {
      const lineas = [];
      (d.items || []).forEach((it) => {
        const cod = String(it.codigo || '').toUpperCase(), cant = r3(U.num(it.cantidad)), precio = U.round(it.precio, 2);
        if (!(cant > 0)) throw new Error('Cantidad no válida para ' + cod + '.');
        const ex = lineas.find((l) => l.codigo === cod && l.precio === precio);
        if (ex) ex.cantidad = r3(ex.cantidad + cant); else lineas.push({ codigo: cod, cantidad: cant, precio });
      });
      if (!lineas.length) throw new Error('Agrega al menos un producto.');
      if (!['Efectivo', 'Transferencia'].includes(d.metodo)) throw new Error('Elige el método de pago.');
      const usado = {};
      const det = lineas.map((l) => {
        const p = buscar(l.codigo);
        if (!p || !p.Activo) throw new Error('Producto no encontrado: ' + l.codigo);
        usado[l.codigo] = r3((usado[l.codigo] || 0) + l.cantidad);
        if (p.Stock < usado[l.codigo]) throw new Error(`Stock insuficiente de "${p.Nombre}". Disponible: ${U.qty(p.Stock)} ${U.uni(p.Unidad)}.`);
        return { p, cantidad: l.cantidad, precio: l.precio, total: U.round(l.cantidad * l.precio, 2) };
      });
      const subtotal = U.round(det.reduce((s, x) => s + x.total, 0), 2);
      const descuento = U.round(U.num(d.descuento), 2);
      if (descuento < 0) throw new Error('El descuento no puede ser negativo.');
      if (descuento > subtotal) throw new Error(`El descuento (${U.money(descuento)}) es mayor que el subtotal (${U.money(subtotal)}).`);
      const total = U.round(subtotal - descuento, 2);
      const esAbono = d.abono === true;
      let pagado, recibido, vuelto;
      if (esAbono) {
        pagado = U.round(U.num(d.monto), 2);
        if (pagado < 0) throw new Error('El abono no puede ser negativo.');
        if (pagado >= total) throw new Error('El abono cubre todo el total: elige "Pago completo".');
        recibido = d.metodo === 'Efectivo' ? pagado : 0; vuelto = 0;
      } else {
        pagado = total;
        recibido = d.metodo === 'Efectivo' ? U.round(d.recibido, 2) : total;
        if (d.metodo === 'Efectivo' && !recibido) recibido = total;
        if (recibido < total) throw new Error(`El monto recibido (${U.money(recibido)}) es menor al total (${U.money(total)}).`);
        vuelto = U.round(recibido - total, 2);
      }
      const saldo = U.round(total - pagado, 2);
      const entrega = d.entrega === 'Pendiente' ? 'Pendiente' : 'Entregado';
      if ((saldo > 0 || entrega === 'Pendiente') && !String((d.cliente || {}).nombre || '').trim()) {
        throw new Error('Para dejar saldo o entrega pendiente escribe el nombre del cliente.');
      }
      const tr = datosTr(d);

      // Cliente
      const c = d.cliente || {};
      const nombre = String(c.nombre || '').trim(), wa = String(c.whatsapp || '').replace(/\D/g, ''), ced = String(c.cedulaRuc || '').replace(/\D/g, '');
      let cli = { Id: '', Nombre: 'Consumidor final', WhatsApp: '', CedulaRuc: '' };
      if (nombre || wa || ced) {
        if (!nombre) throw new Error('Escribe el nombre del cliente.');
        if (wa && !U.waValido(wa)) throw new Error('El WhatsApp no es válido. Ej.: 0991234567');
        if (ced && ced.length !== 10 && ced.length !== 13) throw new Error('La cédula debe tener 10 dígitos y el RUC 13.');
        let ex = (c.id && db.clientes.find((x) => x.Id === c.id)) ||
          (wa && db.clientes.find((x) => U.waNorm(x.WhatsApp) === U.waNorm(wa))) ||
          (ced && db.clientes.find((x) => x.CedulaRuc === ced));
        if (ex) { ex.Nombre = nombre; if (wa) ex.WhatsApp = wa; if (ced) ex.CedulaRuc = ced; }
        else { ex = { Id: id('C'), Nombre: nombre, WhatsApp: wa, CedulaRuc: ced, Direccion: '', Email: '', Descuento: 0, Creado: iso(new Date()) }; db.clientes.push(ex); }
        cli = ex;
      }
      const numero = String(++db.correlativo).padStart(6, '0');
      const alertas = [], productos = [], detalle = [];
      det.forEach((x) => {
        const r = mover({ codigo: x.p.Codigo, tipo: 'Venta', cantidad: x.cantidad, referencia: 'Nota ' + numero, usuario: u.nombre });
        productos.push(r.producto); if (r.alerta) alertas.push(r.alerta);
        const fila = { Numero: numero, Codigo: x.p.Codigo, Producto: x.p.Nombre, Unidad: x.p.Unidad, Cantidad: x.cantidad, Precio: x.precio, Costo: x.p.Costo, Total: x.total };
        db.ventaDetalle.push(fila); detalle.push(fila);
      });
      const ahora = iso(new Date());
      const comp = d.metodo === 'Transferencia' && d.comprobante ? d.comprobante : '';
      const venta = { Numero: numero, Fecha: ahora, ClienteId: cli.Id, Cliente: cli.Nombre, WhatsApp: cli.WhatsApp, CedulaRuc: cli.CedulaRuc,
        Subtotal: subtotal, Descuento: descuento, Total: total, Recibido: recibido, Vuelto: vuelto, Metodo: d.metodo,
        Pagado: pagado, Saldo: saldo, EstadoPago: saldo > 0 ? 'Pendiente' : 'Pagado', Entrega: entrega, FechaEntrega: entrega === 'Entregado' ? ahora : '',
        Banco: tr.banco, NumTransferencia: tr.num, ComprobanteUrl: comp,
        PdfId: '', PdfUrl: '', Usuario: u.nombre, Estado: 'Emitida' };
      db.ventas.push(venta);
      if (esAbono && pagado > 0) db.abonos.push({ Id: id('AB'), Fecha: ahora, Numero: numero, Monto: pagado, Metodo: d.metodo, Banco: tr.banco, NumTransferencia: tr.num, ComprobanteUrl: comp, Usuario: u.nombre });
      return { venta: pubVenta(venta), detalle: clone(detalle), productos, alertas, pdfError: '' };
    },
    'ventas.abonar'(d, u) {
      const v = db.ventas.find((x) => x.Numero === String(d.numero));
      if (!v) throw new Error('No existe la nota ' + d.numero + '.');
      if (!['Efectivo', 'Transferencia'].includes(d.metodo)) throw new Error('Elige el método de pago.');
      const p = pubVenta(v), monto = U.round(U.num(d.monto), 2);
      if (!(monto > 0)) throw new Error('Escribe el monto del abono.');
      if (p.Saldo <= 0) throw new Error('La nota ' + p.Numero + ' ya está pagada.');
      if (monto > p.Saldo) throw new Error(`El abono (${U.money(monto)}) es mayor que el saldo (${U.money(p.Saldo)}).`);
      const tr = datosTr(d);
      v.Pagado = U.round(p.Pagado + monto, 2); v.Saldo = U.round(p.Total - v.Pagado, 2); v.EstadoPago = v.Saldo > 0 ? 'Pendiente' : 'Pagado';
      db.abonos.push({ Id: id('AB'), Fecha: iso(new Date()), Numero: v.Numero, Monto: monto, Metodo: d.metodo, Banco: tr.banco, NumTransferencia: tr.num,
        ComprobanteUrl: d.metodo === 'Transferencia' && d.comprobante ? d.comprobante : '', Usuario: u.nombre });
      return detalleVentaDemo(v);
    },
    'ventas.entregar'(d) {
      const v = db.ventas.find((x) => x.Numero === String(d.numero));
      if (!v) throw new Error('No existe la nota ' + d.numero + '.');
      v.Entrega = 'Entregado'; v.FechaEntrega = iso(new Date());
      return detalleVentaDemo(v);
    },
    'ventas.list'(d) {
      const q = U.norm(d.q || '').split(/\s+/).filter(Boolean);
      const lista = db.ventas.map(pubVenta).filter((v) => {
        const dia = v.Fecha.slice(0, 10);
        if (d.desde && dia < d.desde) return false;
        if (d.hasta && dia > d.hasta) return false;
        if (d.clienteId && v.ClienteId !== d.clienteId) return false;
        if (d.pendientes && !(v.Saldo > 0 || v.Entrega === 'Pendiente')) return false;
        const h = U.norm([v.Numero, v.Cliente, v.WhatsApp, v.CedulaRuc].join(' '));
        return q.every((t) => h.includes(t));
      }).sort((a, b) => b.Fecha.localeCompare(a.Fecha));
      return { cantidad: lista.length, total: U.round(lista.reduce((s, v) => s + v.Total, 0), 2),
        saldo: U.round(lista.reduce((s, v) => s + v.Saldo, 0), 2), items: lista.slice(0, d.limite || 300) };
    },
    'ventas.get'(d) {
      const v = db.ventas.find((x) => x.Numero === String(d.numero));
      if (!v) throw new Error('No existe la nota ' + d.numero + '.');
      return detalleVentaDemo(v);
    },
    'ventas.pdf'() { throw new Error('En modo demo el PDF se ve como vista previa.'); },
    'ventas.resumen'() {
      const hoy = iso(new Date()).slice(0, 10), mes = hoy.slice(0, 7);
      const r = { hoy: { total: 0, cantidad: 0 }, mes: { total: 0, cantidad: 0 }, porCobrar: 0, notasSaldo: 0, porEntregar: 0 };
      db.ventas.map(pubVenta).forEach((v) => {
        if (v.Saldo > 0) { r.porCobrar += v.Saldo; r.notasSaldo++; }
        if (v.Entrega === 'Pendiente') r.porEntregar++;
        if (v.Fecha.slice(0, 7) === mes) { r.mes.total += v.Total; r.mes.cantidad++; }
        if (v.Fecha.slice(0, 10) === hoy) { r.hoy.total += v.Total; r.hoy.cantidad++; }
      });
      r.hoy.total = U.round(r.hoy.total, 2); r.mes.total = U.round(r.mes.total, 2); r.porCobrar = U.round(r.porCobrar, 2);
      return r;
    },
    /* ---- Fase 2: clientes ---- */
    'clientes.list'() {
      return db.clientes.map((c) => {
        const vs = db.ventas.filter((v) => v.ClienteId === c.Id);
        return Object.assign(clone(c), { Compras: vs.length, Total: U.round(vs.reduce((s, v) => s + v.Total, 0), 2),
          Ultima: vs.reduce((m, v) => (v.Fecha > m ? v.Fecha : m), '') });
      });
    },
    'clientes.save'(d) {
      const nombre = String(d.Nombre || '').trim();
      if (!nombre) throw new Error('El nombre es obligatorio.');
      const wa = String(d.WhatsApp || '').replace(/\D/g, ''), ced = String(d.CedulaRuc || '').replace(/\D/g, '');
      if (wa && !U.waValido(wa)) throw new Error('El WhatsApp no es válido. Ej.: 0991234567');
      if (ced && ced.length !== 10 && ced.length !== 13) throw new Error('La cédula debe tener 10 dígitos y el RUC 13.');
      let c = d.Id ? db.clientes.find((x) => x.Id === d.Id) : null;
      const dup = db.clientes.find((x) => x !== c && ((wa && U.waNorm(x.WhatsApp) === U.waNorm(wa)) || (ced && x.CedulaRuc === ced)));
      if (dup) throw new Error('Ya existe un cliente con ese WhatsApp o cédula: ' + dup.Nombre + '.');
      if (!c) { c = { Id: id('C'), Descuento: 0, Creado: iso(new Date()) }; db.clientes.push(c); }
      Object.assign(c, { Nombre: nombre, WhatsApp: wa, CedulaRuc: ced, Direccion: d.Direccion || '', Email: d.Email || '' });
      return clone(c);
    },
    'alertas.list'() {
      const items = db.alertas.slice().sort((a, b) => b.Fecha.localeCompare(a.Fecha));
      return { noLeidas: items.filter((a) => !a.Leida).length, items: clone(items.slice(0, 40)) };
    },
    'alertas.leer'(d) {
      const ids = d.ids && d.ids.length ? d.ids : null;
      db.alertas.forEach((a) => { if (!ids || ids.includes(a.Id)) a.Leida = true; });
      return true;
    }
  };

  const PERMISOS = {
    'config.save': ['admin'], 'usuarios.list': ['admin'], 'usuarios.save': ['admin'],
    'productos.save': ['admin', 'vendedor'], 'productos.delete': ['admin'],
    'stock.mover': ['admin', 'vendedor'], 'movimientos.list': ['admin', 'vendedor'],
    'ventas.crear': ['admin', 'vendedor'], 'ventas.list': ['admin', 'vendedor'], 'ventas.get': ['admin', 'vendedor'],
    'ventas.pdf': ['admin', 'vendedor'], 'ventas.resumen': ['admin', 'vendedor'], 'ventas.abonar': ['admin', 'vendedor'], 'ventas.entregar': ['admin', 'vendedor'],
    'clientes.list': ['admin', 'vendedor'], 'clientes.save': ['admin', 'vendedor']
  };

  window.Mock = {
    handle({ action, data, token }) {
      load();
      try {
        const fn = H[action];
        if (!fn) throw new Error('Acción no reconocida: ' + action);
        let user = null;
        if (action !== 'auth.login') {
          user = db.sesiones[token];
          if (!user) return { ok: false, code: 'AUTH', error: 'Tu sesión expiró. Ingresa de nuevo.' };
          const roles = PERMISOS[action];
          if (roles && user.rol !== 'admin' && !roles.includes(user.rol)) return { ok: false, code: 'PERM', error: 'No tienes permiso para esta acción.' };
        }
        const res = fn(clone(data || {}), user, token);
        save();
        return { ok: true, data: res };
      } catch (e) {
        db = null; // descarta cambios a medias
        return { ok: false, error: e.message };
      }
    },
    reset() { localStorage.removeItem(KEY); db = null; location.reload(); }
  };
})();
