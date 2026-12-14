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

    async call(action, data = {}, opts = {}) {
      let r;
      const limite = opts.timeout || 120000; // nadie espera más de 2 min; el servidor corta a los 6
      const ctrl = window.AbortController ? new AbortController() : null;
      const reloj = ctrl ? setTimeout(() => ctrl.abort(), limite) : null;
      try {
        if (API.demo) {
          await new Promise((res) => setTimeout(res, 120));
          r = window.Mock.handle({ action, data, token: API.token });
        } else {
          const resp = await fetch(window.CONFIG.API_URL, {
            method: 'POST',
            body: JSON.stringify({ action, data, token: API.token }),
            redirect: 'follow',
            signal: ctrl ? ctrl.signal : undefined
          });
          if (!resp.ok) throw new Error('HTTP ' + resp.status);
          r = await resp.json();
        }
      } catch (err) {
        console.error(action, err);
        if (err && err.name === 'AbortError') {
          const e = new Error('El servidor tardó demasiado en responder. Revisa tu internet e intenta de nuevo.');
          e.code = 'TIMEOUT';
          throw e;
        }
        throw new Error(navigator.onLine === false
          ? 'Sin conexión a internet.'
          : 'No se pudo conectar con el servidor. Intenta de nuevo.');
      }
      finally { if (reloj) clearTimeout(reloj); }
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
