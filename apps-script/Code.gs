/**
 * ============================================================
 *  TERMOELECTRIC — Sistema de gestión
 *  API Web App (Google Apps Script)
 *  Desarrollado por Arrow Company
 * ------------------------------------------------------------
 *  Code.gs — Punto de entrada (doGet / doPost) y enrutador.
 *
 *  El frontend envía POST con cuerpo JSON (Content-Type text/plain
 *  para evitar CORS preflight):
 *     { "action": "productos.list", "token": "...", "data": {...} }
 *  Respuesta:
 *     { "ok": true,  "data": ... }
 *     { "ok": false, "error": "mensaje", "code": "AUTH" | "PERM" }
 * ============================================================
 */

const APP_VERSION = '6.7.0-diezmo-ganancia';
const TZ = 'America/Guayaquil';

function doGet(e) {
  return json_({ ok: true, app: 'TERMOELECTRIC API', version: APP_VERSION, hora: ahoraIso_() });
}

function doPost(e) {
  let req = {};
  try {
    req = JSON.parse((e && e.postData && e.postData.contents) || '{}');
  } catch (err) {
    return json_({ ok: false, error: 'Solicitud inválida (JSON).' });
  }
  try { asegurarEsquema_(); } catch (err) { console.warn('Esquema: ' + err); }
  return json_(enrutar_(req));
}

/**
 * Tabla de rutas. Se construye dentro de una función para que todas las
 * funciones de los demás archivos .gs ya estén definidas.
 * roles: quién puede llamarla (el admin siempre puede).
 */
function rutas_() {
  const TODOS = ['admin', 'vendedor', 'tecnico'];
  return {
    // Autenticación
    'auth.login':       { fn: authLogin_, publico: true },
    'auth.logout':      { fn: authLogout_, roles: TODOS.concat('empleado') },

    // Ajustes
    'config.get':       { fn: configGet_, roles: TODOS },
    'config.save':      { fn: configSave_, roles: ['admin'] },
    'config.logo':      { fn: configLogo_, roles: ['admin'] },
    'usuarios.list':    { fn: usuariosList_, roles: ['admin'] },
    'usuarios.save':    { fn: usuarioSave_, roles: ['admin'] },

    // Inventario
    'productos.list':   { fn: productosList_, roles: TODOS },
    'productos.save':   { fn: productoSave_, roles: ['admin', 'vendedor'] },
    'ia.estado':        { fn: iaEstado_, roles: ['admin', 'vendedor'] },
    'ia.clave.save':    { fn: iaClaveSave_, roles: ['admin'] },
    'inv.foto.leer':    { fn: invFotoLeer_, roles: ['admin', 'vendedor'] },
    'ventas.foto.buscar': { fn: ventaFotoBuscar_, roles: ['admin', 'vendedor'] },
    'inv.importar':     { fn: invImportar_, roles: ['admin', 'vendedor'] },
    'productos.delete': { fn: productoDelete_, roles: ['admin'] },
    'productos.borrar': { fn: productosBorrar_, roles: ['admin'] },
    'clientes.borrar':  { fn: clientesBorrar_, roles: ['admin'] },
    'papelera.list':    { fn: papeleraList_, roles: ['admin'] },
    'papelera.restaurar': { fn: papeleraRestaurar_, roles: ['admin'] },
    'papelera.eliminar': { fn: papeleraEliminar_, roles: ['admin'] },
    'reinicio.resumen': { fn: reinicioResumen_, roles: ['admin'] },
    'reinicio.ejecutar': { fn: reinicioEjecutar_, roles: ['admin'] },
    'stock.mover':      { fn: stockMover_, roles: ['admin', 'vendedor'] },
    'movimientos.list': { fn: movimientosList_, roles: ['admin', 'vendedor'] },

    // Ventas (fase 2)
    'ventas.crear':     { fn: ventaCrear_, roles: ['admin', 'vendedor'] },
    'ventas.list':      { fn: ventasList_, roles: ['admin', 'vendedor'] },
    'ventas.get':       { fn: ventaGet_, roles: ['admin', 'vendedor'] },
    'ventas.pdf':       { fn: ventaPdf_, roles: ['admin', 'vendedor'] },
    'ventas.resumen':   { fn: ventasResumen_, roles: ['admin', 'vendedor'] },
    'ventas.abonar':    { fn: ventaAbonar_, roles: ['admin', 'vendedor'] },
    'ventas.entregar':  { fn: ventaEntregar_, roles: ['admin', 'vendedor'] },

    // Clientes (fase 2)
    'clientes.list':    { fn: clientesList_, roles: ['admin', 'vendedor'] },
    'clientes.save':    { fn: clienteSave_, roles: ['admin', 'vendedor'] },

    // Empleados (fase 4) — vista del dueño
    'empleados.list':   { fn: empleadosList_, roles: ['admin'] },
    'empleados.save':   { fn: empleadoSave_, roles: ['admin'] },
    'empleados.semana': { fn: empleadosSemana_, roles: ['admin'] },
    'marcas.list':      { fn: marcasList_, roles: ['admin'] },
    'marcas.revisar':   { fn: marcaRevisar_, roles: ['admin'] },
    'roles.generar':    { fn: rolGenerar_, roles: ['admin'] },
    // Fase 3: compras, gastos y ganancia
    'proveedores.list': { fn: proveedoresList_, roles: ['admin'] },
    'proveedores.save': { fn: proveedorSave_, roles: ['admin'] },
    'proveedor.precio': { fn: proveedorPrecio_, roles: ['admin'] },
    'comparativa':      { fn: comparativa_, roles: ['admin'] },
    'compras.list':     { fn: comprasList_, roles: ['admin'] },
    'compras.get':      { fn: compraGet_, roles: ['admin'] },
    'compras.registrar':{ fn: compraRegistrar_, roles: ['admin'] },
    'gastos.list':      { fn: gastosList_, roles: ['admin'] },
    'gastos.save':      { fn: gastoSave_, roles: ['admin'] },
    'gastos.borrar':    { fn: gastoBorrar_, roles: ['admin'] },
    'resumen.mes':      { fn: resumenMes_, roles: ['admin'] },
    'diezmo.registrar': { fn: diezmoRegistrar_, roles: ['admin'] },
    'diezmo.borrar':    { fn: diezmoBorrar_, roles: ['admin'] },
    'excepciones.list': { fn: excepcionesList_, roles: ['admin'] },
    'excepcion.save':   { fn: excepcionSave_, roles: ['admin'] },
    'excepcion.revisar':{ fn: excepcionRevisar_, roles: ['admin'] },
    'excepcion.borrar': { fn: excepcionBorrar_, roles: ['admin'] },

    // Pedidos: link público /pedido/ (retiro en el local) y su lista en el sistema
    'pedido.catalogo':  { fn: pedidoCatalogo_, publico: true },
    'pedido.crear':     { fn: pedidoCrear_, publico: true },
    'pedidos.list':     { fn: pedidosList_, roles: ['admin', 'vendedor'] },
    'pedidos.estado':   { fn: pedidoEstado_, roles: ['admin', 'vendedor'] },

    // Página /empleados/ (pública: valida el PIN del empleado en cada llamada)
    'marca.empleados':  { fn: marcaEmpleados_, publico: true },
    'marca.estado':     { fn: marcaEstado_, publico: true },
    'marca.registrar':  { fn: marcaRegistrar_, publico: true },
    'marca.aviso':      { fn: marcaAviso_, publico: true },

    // App del técnico (fase 5)
    'tec.catalogos':    { fn: tecCatalogos_, roles: ['admin', 'tecnico'] },
    'tec.clientes':     { fn: tecClientesList_, roles: ['admin', 'tecnico'] },
    'tec.cliente.save': { fn: tecClienteSave_, roles: ['admin', 'tecnico'] },
    'tec.equipo.save':  { fn: tecEquipoSave_, roles: ['admin', 'tecnico'] },
    'tec.agenda':       { fn: tecAgenda_, roles: ['admin', 'tecnico'] },
    'tec.evento.save':  { fn: tecEventoSave_, roles: ['admin', 'tecnico'] },
    'tec.evento.estado':{ fn: tecEventoEstado_, roles: ['admin', 'tecnico'] },
    'tec.visitas':      { fn: tecVisitasList_, roles: ['admin', 'tecnico'] },
    'tec.visita.get':   { fn: tecVisitaGet_, roles: ['admin', 'tecnico'] },
    'tec.visita.crear': { fn: tecVisitaCrear_, roles: ['admin', 'tecnico'] },
    'tec.visita.pdf':   { fn: tecVisitaPdf_, roles: ['admin', 'tecnico'] },
    'tec.tecnicos':     { fn: tecTecnicos_, roles: ['admin'] },
    'tec.resumen':      { fn: tecResumen_, roles: ['admin', 'tecnico'] },
    'caja.list':        { fn: cajaList_, roles: ['admin', 'tecnico'] },
    'caja.agregar':     { fn: cajaAgregar_, roles: ['admin', 'tecnico'] },
    'caja.borrar':      { fn: cajaBorrar_, roles: ['admin', 'tecnico'] },

    // Campanita
    'alertas.list':     { fn: alertasList_, roles: TODOS },
    'alertas.leer':     { fn: alertasLeer_, roles: TODOS }
  };
}

function enrutar_(req) {
  try {
    const ruta = rutas_()[req.action];
    if (!ruta) throw new Error('Acción no reconocida: ' + req.action);

    let usuario = null;
    if (!ruta.publico) {
      usuario = sesion_(req.token);
      if (!usuario) return { ok: false, code: 'AUTH', error: 'Tu sesión expiró. Ingresa de nuevo.' };
      if (usuario.rol !== 'admin' && ruta.roles && ruta.roles.indexOf(usuario.rol) === -1) {
        return { ok: false, code: 'PERM', error: 'No tienes permiso para esta acción.' };
      }
      usuario.token = req.token;
    }
    return { ok: true, data: ruta.fn(req.data || {}, usuario) };
  } catch (err) {
    console.error(req && req.action, err);
    return { ok: false, error: String((err && err.message) || err) };
  }
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}
