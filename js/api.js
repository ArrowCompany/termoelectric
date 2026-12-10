/**
 * api.js — Cliente de la API (Apps Script Web App).
 * Envía POST con texto plano (sin cabeceras especiales) para evitar el
 * "preflight" CORS, que Apps Script no soporta.
 * Si CONFIG.API_URL está vacía, usa el modo demo (js/mock.js).
 */
(function () {
  const API = {
    demo: !window.CONFIG.API_URL,
    token: localStorage.getItem('te_token') || '',

    setToken(t) {
      API.token = t || '';
      if (t) localStorage.setItem('te_token', t); else localStorage.removeItem('te_token');
    },

    async call(action, data = {}) {
      let r;
      try {
        if (API.demo) {
          await new Promise((res) => setTimeout(res, 120));
          r = window.Mock.handle({ action, data, token: API.token });
        } else {
          const resp = await fetch(window.CONFIG.API_URL, {
            method: 'POST',
            body: JSON.stringify({ action, data, token: API.token }),
            redirect: 'follow'
          });
          if (!resp.ok) throw new Error('HTTP ' + resp.status);
          r = await resp.json();
        }
      } catch (err) {
        console.error(action, err);
        throw new Error(navigator.onLine === false
          ? 'Sin conexión a internet.'
          : 'No se pudo conectar con el servidor. Intenta de nuevo.');
      }
      if (!r.ok) {
        if (r.code === 'AUTH' && action !== 'auth.login' && window.App) window.App.logout(true);
        const e = new Error(r.error || 'Error desconocido');
        e.code = r.code;
        throw e;
      }
      return r.data;
    }
  };
  window.API = API;
})();
