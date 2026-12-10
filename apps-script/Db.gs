/**
 * Db.gs — Acceso a Google Sheets (una hoja = una tabla) y utilidades.
 * Todas las escrituras pasan por conLock_() (LockService).
 */

/* ---------------- Libro y hojas ---------------- */

function ss_() {
  const id = PropertiesService.getScriptProperties().getProperty('SS_ID');
  return id ? SpreadsheetApp.openById(id) : SpreadsheetApp.getActiveSpreadsheet();
}

const __hojas = {};
function hoja_(nombre) {
  if (__hojas[nombre]) return __hojas[nombre];
  const sh = ss_().getSheetByName(nombre);
  if (!sh) throw new Error('Falta la hoja "' + nombre + '". Ejecuta la función setup() en Apps Script.');
  __hojas[nombre] = sh;
  return sh;
}

function encabezados_(nombre) {
  const sh = hoja_(nombre);
  return sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].map(String);
}

/** Lee la tabla completa como arreglo de objetos. Cada objeto trae _row (fila real). */
function leerTabla_(nombre) {
  const sh = hoja_(nombre);
  const lastRow = sh.getLastRow();
  const lastCol = sh.getLastColumn();
  if (lastRow < 2) return [];
  const valores = sh.getRange(1, 1, lastRow, lastCol).getValues();
  const h = valores.shift().map(String);
  const out = [];
  for (let i = 0; i < valores.length; i++) {
    const fila = valores[i];
    if (fila.join('') === '') continue;
    const o = { _row: i + 2 };
    for (let j = 0; j < h.length; j++) {
      const v = fila[j];
      o[h[j]] = v instanceof Date ? fechaIso_(v) : v;
    }
    out.push(o);
  }
  return out;
}

/** Agrega una fila a partir de un objeto (las claves = encabezados). */
function agregarFila_(nombre, obj) {
  const h = encabezados_(nombre);
  hoja_(nombre).appendRow(h.map(function (k) { return obj[k] === undefined || obj[k] === null ? '' : obj[k]; }));
}

/** Actualiza solo las columnas indicadas de una fila. */
function actualizarFila_(nombre, fila, cambios) {
  const h = encabezados_(nombre);
  const sh = hoja_(nombre);
  const rango = sh.getRange(fila, 1, 1, h.length);
  const actual = rango.getValues()[0];
  h.forEach(function (k, j) {
    if (Object.prototype.hasOwnProperty.call(cambios, k)) actual[j] = cambios[k];
  });
  rango.setValues([actual]);
}

/** Quita _row y otros campos internos antes de responder. */
function limpio_(o) {
  const r = {};
  Object.keys(o).forEach(function (k) { if (k.charAt(0) !== '_') r[k] = o[k]; });
  return r;
}

/* ---------------- Bloqueo (LockService) ---------------- */

let __lockDepth = 0;
/** Ejecuta fn con el bloqueo del script. Permite anidar llamadas. */
function conLock_(fn) {
  if (__lockDepth > 0) {
    __lockDepth++;
    try { return fn(); } finally { __lockDepth--; }
  }
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(25000)) throw new Error('El sistema está ocupado, intenta de nuevo en unos segundos.');
  __lockDepth = 1;
  try {
    const r = fn();
    SpreadsheetApp.flush();
    return r;
  } finally {
    __lockDepth = 0;
    lock.releaseLock();
  }
}

/* ---------------- Configuración (hoja Config) ---------------- */

let __cfg = null;
function cfgTodo_() {
  if (__cfg) return __cfg;
  __cfg = {};
  leerTabla_('Config').forEach(function (r) { __cfg[String(r.Clave)] = r.Valor; });
  return __cfg;
}
function cfg_(clave, porDefecto) {
  const v = cfgTodo_()[clave];
  return v === undefined || v === '' ? porDefecto : v;
}
function cfgSet_(clave, valor) {
  conLock_(function () {
    const fila = leerTabla_('Config').filter(function (r) { return r.Clave === clave; })[0];
    if (fila) actualizarFila_('Config', fila._row, { Valor: valor });
    else agregarFila_('Config', { Clave: clave, Valor: valor, Descripcion: '' });
    if (__cfg) __cfg[clave] = valor;
  });
}

/** Correlativo atómico guardado en Config (ej. CORRELATIVO_VENTA). */
function siguienteCorrelativo_(clave, digitos) {
  return conLock_(function () {
    __cfg = null;
    const n = Number(cfg_(clave, 0)) + 1;
    cfgSet_(clave, n);
    return ('000000000' + n).slice(-(digitos || 6));
  });
}

/* ---------------- Utilidades ---------------- */

function num_(v) {
  if (typeof v === 'number') return isFinite(v) ? v : 0;
  let s = String(v == null ? '' : v).trim().replace(/[$\s]/g, '');
  if (!s) return 0;
  if (s.indexOf(',') >= 0 && s.indexOf('.') >= 0) s = s.replace(/\./g, '').replace(',', '.');
  else s = s.replace(',', '.');
  const n = parseFloat(s);
  return isFinite(n) ? n : 0;
}

function redondear_(n, dec) {
  const f = Math.pow(10, dec == null ? 2 : dec);
  return Math.round(num_(n) * f) / f;
}

function bool_(v, porDefecto) {
  if (v === true || v === false) return v;
  const s = String(v == null ? '' : v).trim().toUpperCase();
  if (s === '') return !!porDefecto;
  return s === 'TRUE' || s === 'SI' || s === 'SÍ' || s === '1' || s === 'VERDADERO';
}

function fechaIso_(d) {
  return Utilities.formatDate(d, TZ, "yyyy-MM-dd'T'HH:mm:ss");
}
function ahoraIso_() { return fechaIso_(new Date()); }

function id_(prefijo) {
  return (prefijo || '') + Utilities.formatDate(new Date(), TZ, 'yyMMddHHmmss') +
    Math.floor(Math.random() * 900 + 100);
}

/** $8,50 — formato usado en correos y PDFs. */
function dinero_(n) {
  const v = redondear_(n, 2);
  const partes = Math.abs(v).toFixed(2).split('.');
  return (v < 0 ? '-' : '') + '$' + partes[0].replace(/\B(?=(\d{3})+(?!\d))/g, '.') + ',' + partes[1];
}

function cantidad_(n) {
  return String(redondear_(n, 3)).replace('.', ',');
}

function abrevUnidad_(u) {
  return ({ unidad: 'u', libra: 'lb', metro: 'm' })[u] || u || '';
}

function esc_(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
    return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
  });
}
