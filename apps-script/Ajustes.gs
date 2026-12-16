/**
 * Ajustes.gs — Configuración del negocio (hoja Config).
 */

// Claves que el admin puede editar desde la pantalla de Ajustes.
const CONFIG_EDITABLE = [
  'NEGOCIO_NOMBRE', 'NEGOCIO_DESCRIPCION', 'NEGOCIO_WHATSAPP', 'NEGOCIO_INSTAGRAM',
  'NEGOCIO_DIRECCION', 'NEGOCIO_CIUDAD', 'NEGOCIO_RUC', 'EMAIL_DUENO', 'URL_SISTEMA',
  'STOCK_MIN_DEFECTO', 'LOCAL_LAT', 'LOCAL_LNG', 'RADIO_MARCA_M', 'NOTA_PIE', 'TOLERANCIA_MIN', 'ALMUERZO_MIN', 'DIEZMO_PCT', 'PEDIDO_CUENTA'
];

function configGet_() {
  const c = cfgTodo_();
  const out = {};
  CONFIG_EDITABLE.forEach(function (k) { out[k] = c[k] === undefined ? '' : c[k]; });
  out.LOGO_ID = c.LOGO_ID || '';
  return out;
}

function configSave_(d) {
  return conLock_(function () {
    if (d.EMAIL_DUENO && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(String(d.EMAIL_DUENO))) {
      throw new Error('Correo del dueño no válido.');
    }
    if (Object.prototype.hasOwnProperty.call(d, 'DIEZMO_PCT') && String(d.DIEZMO_PCT).trim() !== '') {
      const pct = Number(String(d.DIEZMO_PCT).replace(',', '.'));
      if (!isFinite(pct) || pct < 0 || pct > 100) throw new Error('El porcentaje del diezmo debe estar entre 0 y 100.');
    }
    CONFIG_EDITABLE.forEach(function (k) {
      if (Object.prototype.hasOwnProperty.call(d, k)) cfgSet_(k, String(d[k] == null ? '' : d[k]).trim());
    });
    __cfg = null;
    return configGet_();
  });
}
