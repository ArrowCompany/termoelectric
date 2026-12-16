/**
 * app.js — Arranque, login, menú (lateral en PC / inferior en celular),
 * enrutador por hash (#/inventario) y campanita de alertas.
 */
(function () {
  const NAV = [
    { id: 'ventas', label: 'Ventas', icon: 'cart', roles: ['admin', 'vendedor'] },
    { id: 'inicio', label: 'Inicio', icon: 'home', roles: ['admin', 'vendedor', 'tecnico'] },
    { sep: 'Tienda' },
    { id: 'pedidos', label: 'Pedidos', icon: 'receipt', roles: ['admin', 'vendedor'] },
    { id: 'inventario', label: 'Inventario', icon: 'box', roles: ['admin', 'vendedor'] },
    { id: 'clientes', label: 'Clientes', icon: 'users', roles: ['admin', 'vendedor'] },
    { sep: 'Administración' },
    { id: 'compras', label: 'Compras', icon: 'truck', roles: ['admin'],
      desc: 'Proveedores, comparativa de precios, registro de compras con foto de factura y cálculo de ganancia.' },
    { id: 'gastos', label: 'Gastos del local', icon: 'receipt', roles: ['admin'],
      desc: 'Luz, alquiler, empleados, comida… con comprobante y gastos que se repiten cada mes.' },
    { id: 'resumen', label: 'Ganancia real', icon: 'chart', roles: ['admin'],
      desc: 'Ventas − costo de lo vendido − gastos = ganancia real del mes.' },
    { id: 'empleados', label: 'Empleados', icon: 'clock', roles: ['admin'],
      desc: 'Horarios, marcas con foto y GPS, horas extra, atrasos y rol de pago en PDF.' },
    { sep: 'Servicio técnico' },
    { id: 'tecnico', label: 'Servicio técnico', icon: 'wrench', roles: ['admin'],
      desc: 'Clientes con sus equipos, agenda de visitas, firma del cliente y PDF del servicio.' },
    { id: 'caja-tecnico', label: 'Ingresos y gastos', icon: 'wallet', roles: ['admin'],
      desc: 'Registro en vivo de ingresos y gastos del técnico, con balance del día y del mes.' },
    { sep: '' },
    { id: 'ajustes', label: 'Ajustes', icon: 'settings', roles: ['admin'] }
  ];

  const ROL = { admin: 'Dueño / Admin', vendedor: 'Vendedor', tecnico: 'Técnico', empleado: 'Empleado' };

  const App = {
    user: null,
    views: {},
    alertas: { noLeidas: 0, items: [] },
    NAV, ROL,

    register(id, view) { App.views[id] = view; },
    puede(id) { const n = NAV.find((x) => x.id === id); return !!(n && App.user && n.roles.includes(App.user.rol)); },
    esAdmin() { return App.user && App.user.rol === 'admin'; },

    init() {
      if (API.demo) {
        U.$('#demo-hint').classList.remove('hidden');
        U.$('#demo-badge').classList.remove('hidden');
      }
      U.$('#btn-logout').innerHTML = U.icon('logout');
      U.$('#btn-bell').insertAdjacentHTML('afterbegin', U.icon('bell'));
      U.$('#login-form').addEventListener('submit', App.doLogin);
      U.$('#btn-logout').addEventListener('click', async () => {
        if (await U.confirm('¿Cerrar sesión?', { ok: 'Salir' })) App.logout();
      });
      U.$('#btn-bell').addEventListener('click', App.toggleBell);
      U.$('#scrim').addEventListener('click', App.closeDrawer);
      document.addEventListener('click', (e) => {
        const p = U.$('#bell-panel');
        if (!p.classList.contains('hidden') && !p.contains(e.target) && !e.target.closest('#btn-bell')) p.classList.add('hidden');
      });
      window.addEventListener('hashchange', App.route);

      const saved = localStorage.getItem('te_user');
      if (API.token && saved) { App.user = JSON.parse(saved); App.start(); }
      else App.showLogin();
    },

    showLogin() {
      U.$('#app').classList.add('hidden');
      U.$('#login').classList.remove('hidden');
      U.$('#login-pin').value = '';
      setTimeout(() => U.$('#login-user').focus(), 50);
    },

    async doLogin(e) {
      e.preventDefault();
      const err = U.$('#login-error');
      err.textContent = '';
      const usuario = U.$('#login-user').value.trim();
      const pin = U.$('#login-pin').value.trim();
      if (!usuario || !pin) { err.textContent = 'Ingresa usuario y PIN.'; return; }
      const restore = U.busy(e.submitter || U.$('#login-form button'), 'Ingresando…');
      try {
        const r = await API.call('auth.login', { usuario, pin });
        API.setToken(r.token);
        App.user = r.usuario;
        localStorage.setItem('te_user', JSON.stringify(r.usuario));
        App.start();
      } catch (ex) {
        err.textContent = ex.message;
        U.$('#login-pin').value = '';
      } finally { restore(); }
    },

    logout(expirada) {
      if (API.token && !expirada) API.call('auth.logout').catch(() => {});
      API.setToken('');
      localStorage.removeItem('te_user');
      App.user = null;
      clearInterval(App._bellTimer);
      U.$$('.modal-wrap').forEach((m) => m.remove());
      document.body.classList.remove('noscroll');
      history.replaceState(null, '', location.pathname);
      App.showLogin();
      if (expirada) U.toast('Tu sesión expiró. Ingresa de nuevo.', 'warn');
    },

    start() {
      U.$('#login').classList.add('hidden');
      U.$('#app').classList.remove('hidden');
      const u = App.user;
      U.$('#side-avatar').textContent = U.iniciales(u.nombre);
      U.$('#side-name').textContent = u.nombre;
      U.$('#side-role').textContent = ROL[u.rol] || u.rol;

      if (u.rol === 'tecnico') { location.replace('tecnico/'); return; } // el técnico usa su propia app

      if (u.rol === 'empleado') {
        U.$('#nav').innerHTML = ''; U.$('#bottomnav').innerHTML = '';
        U.$('#page-title').textContent = 'Marcar asistencia';
        U.$('#view').innerHTML = `<div class="card soon"><div class="ic ic dark">${U.icon('clock')}</div>
          <h2>Tu acceso es la página de marcar</h2>
          <p>Para registrar tu entrada y salida usa la página de empleados, con foto y GPS.</p>
          <p><a class="btn btn-gold" href="empleados/">Ir a marcar</a></p></div>`;
        return;
      }
      App.buildNav();
      App.route();
      if (u.rol === 'admin' && !API.demo) App.subirLogoSiFalta();
      App.loadBell();
      clearInterval(App._bellTimer);
      App._bellTimer = setInterval(App.loadBell, window.CONFIG.ALERTAS_CADA_MS || 60000);
    },

    /* ---------- Menú ---------- */

    buildNav() {
      const items = NAV.filter((n) => n.sep !== undefined || n.roles.includes(App.user.rol));
      // Quita separadores sin elementos debajo
      const limpio = items.filter((n, i) => n.sep === undefined || (items[i + 1] && items[i + 1].sep === undefined));
      U.$('#nav').innerHTML = limpio.map((n) => n.sep !== undefined
        ? (n.sep ? `<div class="nav-sep">${U.esc(n.sep)}</div>` : '<div class="nav-sep"></div>')
        : `<a href="#/${n.id}" data-id="${n.id}">${U.icon(n.icon)}<span>${U.esc(n.label)}</span>${n.fase ? `<span class="tag">Fase ${n.fase}</span>` : ''}</a>`
      ).join('');

      const mods = NAV.filter((n) => n.id && n.roles.includes(App.user.rol));
      const prioridad = { admin: ['ventas', 'inventario', 'clientes', 'inicio'], vendedor: ['ventas', 'inventario', 'clientes', 'inicio'], tecnico: ['tecnico', 'caja-tecnico', 'inicio'] }[App.user.rol] || [];
      const abajo = prioridad.map((id) => mods.find((m) => m.id === id)).filter(Boolean);
      const corto = { 'caja-tecnico': 'Caja', tecnico: 'Técnico', gastos: 'Gastos' };
      U.$('#bottomnav').innerHTML = abajo.map((n) =>
        `<a href="#/${n.id}" data-id="${n.id}">${U.icon(n.icon)}<span>${U.esc(corto[n.id] || n.label)}</span></a>`
      ).join('') + `<button id="btn-more" type="button">${U.icon('menu')}<span>Más</span></button>`;
      U.$('#btn-more').onclick = App.openDrawer;
    },

    openDrawer() { U.$('#sidebar').classList.add('open'); U.$('#scrim').classList.add('show'); },
    closeDrawer() { U.$('#sidebar').classList.remove('open'); U.$('#scrim').classList.remove('show'); },

    /* ---------- Rutas ---------- */

    parseHash() {
      const h = location.hash.replace(/^#\/?/, '');
      const [id, qs] = h.split('?');
      return { id: id || '', params: Object.fromEntries(new URLSearchParams(qs || '')) };
    },

    go(id, params) {
      const qs = params ? '?' + new URLSearchParams(params).toString() : '';
      const nuevo = '#/' + id + qs;
      if (location.hash === nuevo) App.route(); else location.hash = nuevo;
    },

    route() {
      if (!App.user || App.user.rol === 'empleado') return;
      let { id, params } = App.parseHash();
      let item = NAV.find((n) => n.id === id);
      if (!item || !App.puede(id)) {
        // Pantalla de arranque: Ventas para admin y vendedor; App del técnico para el técnico
        id = App.puede('ventas') ? 'ventas' : App.puede('tecnico') ? 'tecnico' : 'inicio'; item = NAV.find((n) => n.id === id);
        history.replaceState(null, '', '#/' + id);
      }
      U.$$('#nav a, #bottomnav a').forEach((a) => a.classList.toggle('active', a.dataset.id === id));
      U.$('#page-title').textContent = item.label;
      document.title = item.label + ' · TERMOELECTRIC';
      App.closeDrawer();
      U.$('#bell-panel').classList.add('hidden');
      const el = U.$('#view');
      el.innerHTML = '';
      window.scrollTo(0, 0);
      App.current = id;
      if (item.fase) return App.renderProximamente(el, item);
      const v = App.views[id];
      if (v) Promise.resolve(v.render(el, params)).catch((e) => {
        el.innerHTML = `<div class="card empty">${U.icon('alert')}<b>No se pudo cargar</b>${U.esc(e.message)}
          <p><button class="btn btn-primary" onclick="App.route()">${U.icon('refresh')} Reintentar</button></p></div>`;
      });
    },

    renderProximamente(el, item) {
      el.innerHTML = `<div class="card soon">
        <div class="ic dark">${U.icon(item.icon)}</div>
        <h2>${U.esc(item.label)}</h2>
        <p>${U.esc(item.desc || '')}</p>
        <p><span class="badge plain bajo">Llega en la Fase ${item.fase}</span></p>
      </div>`;
    },

    /** Sube assets/logo-web.jpg a Drive una sola vez para usarlo en los PDF. */
    async subirLogoSiFalta(forzar) {
      try {
        if (!forzar) {
          const cfg = await API.call('config.get');
          if (cfg.LOGO_ID) return;
        }
        const blob = await (await fetch('assets/logo-web.jpg', { cache: 'no-store' })).blob();
        const base64 = await new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(blob); });
        await API.call('config.logo', { base64 });
        if (forzar) U.toast('Logo de los PDF actualizado.');
      } catch (e) { if (forzar) U.toast('No se pudo subir el logo: ' + e.message, 'err'); }
    },

    /* ---------- Campanita ---------- */

    async loadBell() {
      try {
        const antes = App.alertas.noLeidas;
        App.alertas = await API.call('alertas.list');
        const n = App.alertas.noLeidas;
        const c = U.$('#bell-count');
        c.textContent = n > 99 ? '99+' : n;
        c.classList.toggle('hidden', !n);
        if (n > antes) {
          const b = U.$('#btn-bell');
          b.classList.remove('ring'); void b.offsetWidth; b.classList.add('ring');
        }
        if (!U.$('#bell-panel').classList.contains('hidden')) App.renderBell();
      } catch (e) { /* silencioso */ }
    },

    toggleBell() {
      const p = U.$('#bell-panel');
      if (p.classList.contains('hidden')) { App.renderBell(); p.classList.remove('hidden'); }
      else p.classList.add('hidden');
    },

    renderBell() {
      const { items, noLeidas } = App.alertas;
      const p = U.$('#bell-panel');
      p.innerHTML = `<div class="bell-head">${U.icon('bell')}<b>Alertas</b>
          ${noLeidas ? `<button class="btn btn-sm btn-ghost" id="bell-read">Marcar leídas</button>` : ''}</div>
        <div class="bell-list">${items.length ? items.map((a) => `
          <button class="bell-item ${a.Leida ? '' : 'unread'}" data-cod="${U.esc(a.Codigo)}" data-id="${U.esc(a.Id)}" data-tipo="${U.esc(a.Tipo)}">
            <span class="dot ${a.Tipo === 'Pedido' ? 'pedido' : a.Tipo === 'Agotado' ? 'agotado' : 'bajo'}">${U.icon(a.Tipo === 'Pedido' ? 'cart' : 'alert')}</span>
            <span><p><b>${U.esc(a.Tipo)}</b> · ${U.esc(a.Mensaje)}</p>
            <small>${U.hace(a.Fecha)}${a.CorreoEnviado ? ' · correo enviado al dueño' : ''}</small></span>
          </button>`).join('') : `<div class="empty">${U.icon('check')}<b>Todo en orden</b>No hay alertas.</div>`}
        </div>`;
      const rb = U.$('#bell-read');
      if (rb) rb.onclick = async () => {
        await API.call('alertas.leer', {});
        App.loadBell();
      };
      U.$$('.bell-item', p).forEach((b) => b.onclick = () => {
        API.call('alertas.leer', { ids: [b.dataset.id] }).then(App.loadBell).catch(() => {});
        p.classList.add('hidden');
        if (b.dataset.tipo === 'Pedido') { if (App.puede('pedidos')) App.go('pedidos'); }
        else if (App.puede('inventario')) App.go('inventario', { p: b.dataset.cod });
      });
    },

    /** Muestra el aviso de alerta que devuelve el servidor tras mover stock. */
    avisarAlerta(alerta) {
      if (!alerta) return;
      U.toast(`${alerta.tipo}: ${alerta.mensaje}${alerta.correo ? ' Se avisó al dueño por correo.' : ''}`, 'warn', 6000);
      App.loadBell();
    }
  };

  window.App = App;
  window.addEventListener('DOMContentLoaded', App.init);
})();
