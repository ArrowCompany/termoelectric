/**
 * Auth.gs — Login con usuario + PIN, sesiones y usuarios.
 * Los PIN se guardan como hash SHA-256 con sal (nunca en texto plano).
 * Las sesiones viven 6 horas en CacheService y se renuevan con el uso.
 */

const ROLES = ['admin', 'vendedor', 'tecnico', 'empleado'];
const SESION_SEG = 21600; // 6 horas (máximo de CacheService)

function sal_() {
  const props = PropertiesService.getScriptProperties();
  let s = props.getProperty('PIN_SALT');
  if (!s) { s = Utilities.getUuid(); props.setProperty('PIN_SALT', s); }
  return s;
}

function hashPin_(pin) {
  const bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, sal_() + ':' + String(pin).trim());
  return bytes.map(function (b) { return ('0' + (b & 0xff).toString(16)).slice(-2); }).join('');
}

function validarPin_(pin) {
  if (!/^\d{4,6}$/.test(String(pin || ''))) throw new Error('El PIN debe tener de 4 a 6 números.');
}

function authLogin_(d) {
  const usuario = String(d.usuario || '').trim().toLowerCase();
  const pin = String(d.pin || '').trim();
  if (!usuario || !pin) throw new Error('Ingresa usuario y PIN.');

  // Bloqueo por intentos fallidos: 5 intentos → 10 minutos
  const cache = CacheService.getScriptCache();
  const claveIntentos = 'fail_' + usuario;
  const intentos = Number(cache.get(claveIntentos) || 0);
  if (intentos >= 5) throw new Error('Demasiados intentos. Espera 10 minutos.');

  const u = leerTabla_('Usuarios').filter(function (r) {
    return String(r.Usuario).trim().toLowerCase() === usuario && bool_(r.Activo, true);
  })[0];

  if (!u || String(u.PinHash) !== hashPin_(pin)) {
    cache.put(claveIntentos, String(intentos + 1), 600);
    throw new Error('Usuario o PIN incorrecto.');
  }
  cache.remove(claveIntentos);

  const sesion = { usuario: String(u.Usuario).toLowerCase(), nombre: u.Nombre, rol: u.Rol };
  const token = Utilities.getUuid() + Utilities.getUuid().slice(0, 8);
  cache.put('ses_' + token, JSON.stringify(sesion), SESION_SEG);
  return { token: token, usuario: sesion };
}

function sesion_(token) {
  if (!token) return null;
  const cache = CacheService.getScriptCache();
  const v = cache.get('ses_' + token);
  if (!v) return null;
  cache.put('ses_' + token, v, SESION_SEG); // renovar
  return JSON.parse(v);
}

function authLogout_(d, u) {
  CacheService.getScriptCache().remove('ses_' + u.token);
  return true;
}

/* ---------------- Usuarios (solo admin) ---------------- */

function usuariosList_() {
  return leerTabla_('Usuarios').map(function (r) {
    return { Usuario: r.Usuario, Nombre: r.Nombre, Rol: r.Rol, Activo: bool_(r.Activo, true), Creado: r.Creado };
  });
}

function usuarioSave_(d, yo) {
  return conLock_(function () {
    const usuario = String(d.Usuario || '').trim().toLowerCase();
    if (!/^[a-z0-9._-]{3,20}$/.test(usuario)) throw new Error('Usuario: 3 a 20 letras/números, sin espacios.');
    const nombre = String(d.Nombre || '').trim();
    if (!nombre) throw new Error('El nombre es obligatorio.');
    if (ROLES.indexOf(d.Rol) === -1) throw new Error('Rol no válido.');
    const activo = d.Activo !== false;

    const existente = leerTabla_('Usuarios').filter(function (r) {
      return String(r.Usuario).toLowerCase() === usuario;
    })[0];

    if (existente && d.nuevo) throw new Error('Ese usuario ya existe.');
    if (existente && usuario === yo.usuario && (d.Rol !== 'admin' || !activo)) {
      throw new Error('No puedes quitarte el rol de admin ni desactivarte a ti mismo.');
    }

    const cambios = { Usuario: usuario, Nombre: nombre, Rol: d.Rol, Activo: activo };
    if (d.Pin) { validarPin_(d.Pin); cambios.PinHash = hashPin_(d.Pin); }

    if (existente) {
      actualizarFila_('Usuarios', existente._row, cambios);
    } else {
      if (!d.Pin) throw new Error('Asigna un PIN al nuevo usuario.');
      cambios.Creado = new Date();
      agregarFila_('Usuarios', cambios);
    }
    return { Usuario: usuario, Nombre: nombre, Rol: d.Rol, Activo: activo };
  });
}
