/**
 * Configuración del frontend.
 *
 * API_URL: pega aquí la URL del Web App de Apps Script (termina en /exec).
 * Si se deja vacía, el sistema funciona en MODO DEMO con datos de prueba
 * guardados solo en este navegador (sirve para ver y probar el diseño).
 */
window.CONFIG = {
  API_URL: 'https://script.google.com/macros/s/AKfycbwxLa7zte9vS2NIaUPWU3FmhAuqIjS7e3jv1zr_80kXNJ4xH9fFGGlX9HosSKhyh3Jj-g/exec',

  NEGOCIO: {
    nombre: 'TERMOELECTRIC',
    descripcion: 'Servicios y repuestos de línea blanca',
    whatsapp: '0968461807',
    instagram: '@termoelectric',
    ciudad: 'Guayaquil, Ecuador'
  },

  // Cada cuánto se revisa la campanita (milisegundos)
  ALERTAS_CADA_MS: 60000
};
