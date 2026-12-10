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

const APP_VERSION = '2.1.0-fase2';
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
    'productos.delete': { fn: productoDelete_, roles: ['admin'] },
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
