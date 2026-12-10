/**
 * tecnico-app.js — App del técnico (enlace aparte: /tecnico/).
 * Solo para el técnico: Agenda · Clientes · + Nuevo servicio · Servicios · Monedero.
 * No tiene inventario, ventas ni nada más del sistema. Todo lo que registra lo ve el dueño
 * en el sistema central (Servicio técnico / Ingresos y gastos).
 */
(function () {
  const PESTANAS = [
    { id: 'agenda', label: 'Agenda', icon: 'clock', vista: 'tecnico', params: { tab: 'agenda' } },
    { id: 'clientes', label: 'Clientes', icon: 'users', vista: 'tecnico', params: { tab: 'clientes' } },
    { id: 'nuevo', label: 'Servicio', icon: 'plus', accion: true },
    { id: 'servicios', label: 'Servicios', icon: 'receipt', vista: 'tecnico', params: { tab: 'visitas' } },
    { id: 'monedero', label: 'Monedero', icon: 'wallet', vista: 'caja-tecnico' }
  ];
  const ROLES_OK = ['tecnico', 'admin'];

  const App = {
    standalone: true,
    user: null,
    views: {},
    current: '',
    ROL: { admin: 'Dueño / Admin', tecnico: 'Técnico' },
    register(id, view) { App.views[id] = view; },
    esAdmin() { return App.user && App.user.rol === 'admin'; },
    puede() { return true; },
    loadBell() {},
    go(id) { location.hash = '#/' + id; },

    init() {
      U.$('#tq-out').innerHTML = U.icon('logout');
      U.$('#tq-form').addEventListener('submit', App.login);
      U.$('#tq-out').onclick = async () => { if (await U.confirm('¿Cerrar sesión?', { ok: 'Salir' })) App.logout(); };
      window.addEventListener('hashchange', App.route);
      let saved = null;
      try { saved = JSON.parse(localStorage.getItem('te_user') || 'null'); } catch (e) { saved = null; }
      if (API.token && saved && ROLES_OK.includes(saved.rol)) { App.user = saved; App.start(); }
      else App.showLogin(saved && !ROLES_OK.includes(saved.rol) ? 'Tu usuario no es de técnico.' : '');
    },

    showLogin(msg) {
      U.$('#tq-app').classList.add('hidden');
      U.$('#tq-login').classList.remove('hidden');
      U.$('#tq-err').textContent = msg || '';
      U.$('#tq-pin').value = '';
    },

    async login(e) {
      e.preventDefault();
      const err = U.$('#tq-err');
      err.textContent = '';
      const restore = U.busy(e.submitter || U.$('#tq-form button'), 'Ingresando…');
      try {
        const r = await API.call('auth.login', { usuario: U.$('#tq-user').value.trim(), pin: U.$('#tq-pin').value.trim() });
        if (!ROLES_OK.includes(r.usuario.rol)) {
          API.setToken(r.token); API.call('auth.logout').catch(() => {}); API.setToken('');
          throw new Error('Esta app es solo para técnicos.');
        }
        API.setToken(r.token);
        App.user = r.usuario;
        localStorage.setItem('te_user', JSON.stringify(r.usuario));
        App.start();
      } catch (ex) { err.textContent = ex.message; U.$('#tq-pin').value = ''; }
      finally { restore(); }
    },

    logout(expirada) {
      if (API.token && !expirada) API.call('auth.logout').catch(() => {});
      API.setToken('');
      localStorage.removeItem('te_user');
      App.user = null;
      U.$$('.modal-wrap').forEach((m) => m.remove());
      document.body.classList.remove('noscroll');
      history.replaceState(null, '', location.pathname);
      App.showLogin(expirada ? 'Tu sesión expiró. Ingresa de nuevo.' : '');
    },

    start() {
      U.$('#tq-login').classList.add('hidden');
      U.$('#tq-app').classList.remove('hidden');
      U.$('#tq-name').textContent = App.user.nombre + (App.esAdmin() ? ' · vista del dueño' : '');
      U.$('#tq-nav').innerHTML = PESTANAS.map((p) => p.accion
        ? `<button type="button" class="tq-fab" id="tq-fab" aria-label="Nuevo servicio">${U.icon('plus')}<span>${p.label}</span></button>`
        : `<a href="#/${p.id}" data-id="${p.id}">${U.icon(p.icon)}<span>${p.label}</span></a>`).join('');
      U.$('#tq-fab').onclick = () => App.views.tecnico.nueva({});
      App.route();
    },

    route() {
      if (!App.user) return;
      const h = location.hash.replace(/^#\/?/, '').split('?')[0];
      let p = PESTANAS.find((x) => x.id === h && !x.accion);
      if (!p) { p = PESTANAS[0]; history.replaceState(null, '', '#/' + p.id); }
      App.current = p.vista;
      U.$$('#tq-nav a').forEach((a) => a.classList.toggle('active', a.dataset.id === p.id));
      U.$('#tq-title').textContent = p.label;
      document.title = p.label + ' · Técnico';
      const el = U.$('#view');
      el.innerHTML = '';
      window.scrollTo(0, 0);
      const v = App.views[p.vista];
      Promise.resolve(v.render(el, p.params || {})).catch((e) => {
        el.innerHTML = `<div class="card empty">${U.icon('alert')}<b>No se pudo cargar</b>${U.esc(e.message)}
          <p><button class="btn btn-primary" id="tq-retry">${U.icon('refresh')} Reintentar</button></p></div>`;
        U.$('#tq-retry').onclick = App.route;
      });
    }
  };

  window.App = App;
  window.TecApp = App;
})();
