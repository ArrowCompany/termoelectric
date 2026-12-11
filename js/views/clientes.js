/**
 * Clientes — lista, ficha con historial de compras y total gastado, y ranking.
 * El descuento por cliente queda preparado pero desactivado (próxima etapa).
 */
(function () {
  const st = { clientes: [], q: '', orden: 'total' };
  let root = null;

  async function render(el, params) {
    root = el;
    const tab = params && params.tab === 'ranking' ? 'ranking' : 'lista';
    el.innerHTML = `
      <div class="tabs">
        <a href="#/clientes" class="${tab === 'lista' ? 'on' : ''}">${U.icon('users')} Clientes</a>
        <a href="#/clientes?tab=ranking" class="${tab === 'ranking' ? 'on' : ''}">${U.icon('chart')} Ranking</a>
      </div>
      <div id="c-body"><div class="skel" style="height:300px"></div></div>`;
    st.clientes = await API.call('clientes.list');
    const body = U.$('#c-body', el);
    if (tab === 'ranking') return renderRanking(body);
    renderLista(body);
  }

  /* ---------------- Lista ---------------- */

  function renderLista(el) {
    const total = st.clientes.reduce((s, c) => s + c.Total, 0);
    const conCompras = st.clientes.filter((c) => c.Compras > 0).length;
    el.innerHTML = `
      <div class="page-head">
        <div style="flex:1"><h1>Clientes</h1><p>${st.clientes.length} clientes · ${conCompras} con compras · ${U.money(total)} vendidos</p></div>
        ${App.esAdmin() ? `<button class="btn btn-ghost" id="c-sel" title="Elegir varios clientes para borrarlos">${U.icon('trash')} Borrar varios</button>` : ''}
        <button class="btn btn-gold" id="c-new">${U.icon('plus')} Nuevo cliente</button>
      </div>
      <div class="search">${U.icon('search')}
        <input id="c-q" type="text" placeholder="Buscar por nombre, WhatsApp o cédula…" autocomplete="off" value="${U.esc(st.q)}"></div>
      <div class="chips">
        <button class="chip ${st.orden === 'total' ? 'on' : ''}" data-o="total">Más compran</button>
        <button class="chip ${st.orden === 'reciente' ? 'on' : ''}" data-o="reciente">Compra reciente</button>
        <button class="chip ${st.orden === 'nombre' ? 'on' : ''}" data-o="nombre">A–Z</button>
      </div>
      <div class="plist" id="c-list"></div>`;
    const q = U.$('#c-q', el);
    q.addEventListener('input', U.debounce(() => { st.q = q.value; pintarLista(el); }, 60));
    U.$$('[data-o]', el).forEach((b) => b.onclick = () => {
      st.orden = b.dataset.o;
      U.$$('[data-o]', el).forEach((x) => x.classList.toggle('on', x === b));
      pintarLista(el);
    });
    U.$('#c-new', el).onclick = () => abrirForm(null);
    const sb = U.$('#c-sel', el); if (sb) sb.onclick = () => sel.iniciar();
    listaEl = el;
    pintarLista(el);
  }

  let listaEl = null;
  const visiblesIds = () => filtrar().map((c) => c.Id);
  const sel = Seleccion({
    singular: 'cliente', plural: 'clientes', papelera: 'Clientes borrados',
    repintar: () => { if (listaEl) pintarLista(listaEl); },
    visibles: visiblesIds,
    async borrar(ids) {
      await API.call('clientes.borrar', { ids });
      const fuera = new Set(ids);
      st.clientes = st.clientes.filter((c) => !fuera.has(c.Id));
      if (listaEl) renderLista(listaEl);
    }
  });

  function filtrar() {
    const toks = U.norm(st.q).split(/\s+/).filter(Boolean);
    return st.clientes.filter((c) => {
      if (!toks.length) return true;
      const h = U.norm([c.Nombre, c.WhatsApp, c.CedulaRuc, c.Email].join(' '));
      return toks.every((t) => h.includes(t));
    });
  }

  function pintarLista(el) {
    const lista = filtrar().sort((a, b) => st.orden === 'nombre' ? a.Nombre.localeCompare(b.Nombre, 'es')
      : st.orden === 'reciente' ? String(b.Ultima).localeCompare(String(a.Ultima))
      : b.Total - a.Total);
    const box = U.$('#c-list', el);
    if (!lista.length) {
      box.innerHTML = `<div class="card empty">${U.icon('users')}<b>Sin clientes</b>${st.q ? 'No hay coincidencias.' : 'Los clientes se registran solos al guardar una venta.'}</div>`;
      return;
    }
    box.innerHTML = lista.map((c) => `
      <button class="crow" data-id="${U.esc(c.Id)}" data-sel="${U.esc(c.Id)}">
        <span class="avatar">${U.esc(U.iniciales(c.Nombre))}</span>
        <span class="ninfo"><b>${U.esc(c.Nombre)}</b>
          <small>${U.esc(c.WhatsApp || 'sin WhatsApp')}${c.CedulaRuc ? ' · ' + U.esc(c.CedulaRuc) : ''}</small></span>
        <span class="cstat"><b>${U.money(c.Total)}</b><small>${c.Compras} ${c.Compras === 1 ? 'compra' : 'compras'}${c.Ultima ? ' · ' + U.fecha(c.Ultima) : ''}</small></span>
      </button>`).join('');
    U.$$('.crow', box).forEach((b) => b.onclick = () => sel.activo ? sel.toggle(b.dataset.sel, b) : abrirFicha(st.clientes.find((c) => c.Id === b.dataset.id)));
    sel.decorar(box);
  }

  /* ---------------- Ranking ---------------- */

  function renderRanking(el) {
    const top = st.clientes.filter((c) => c.Compras > 0).sort((a, b) => b.Total - a.Total).slice(0, 20);
    const max = top.length ? top[0].Total : 1;
    const medalla = ['🥇', '🥈', '🥉'];
    el.innerHTML = `
      <div class="page-head"><div style="flex:1"><h1>Ranking de clientes</h1><p>Los que más compran (total histórico)</p></div></div>
      <div class="card">${top.length ? top.map((c, i) => `
        <button class="rk" data-id="${U.esc(c.Id)}">
          <span class="rk-pos">${medalla[i] || i + 1}</span>
          <span class="rk-main"><span class="rk-top"><b>${U.esc(c.Nombre)}</b><b class="num">${U.money(c.Total)}</b></span>
            <span class="rk-bar"><i style="width:${Math.max(4, c.Total / max * 100)}%"></i></span>
            <small>${c.Compras} ${c.Compras === 1 ? 'compra' : 'compras'} · ticket promedio ${U.money(c.Total / c.Compras)}</small></span>
        </button>`).join('') : `<div class="empty">${U.icon('chart')}<b>Aún no hay ventas</b>El ranking aparece cuando haya notas de venta con cliente.</div>`}
      </div>`;
    U.$$('.rk', el).forEach((b) => b.onclick = () => abrirFicha(st.clientes.find((c) => c.Id === b.dataset.id)));
  }

  /* ---------------- Ficha ---------------- */

  async function abrirFicha(c) {
    if (!c) return;
    const m = U.modal({
      title: 'Cliente',
      size: 'lg',
      body: `
        <div class="det-top"><span class="avatar lg">${U.esc(U.iniciales(c.Nombre))}</span>
          <div style="min-width:0"><h4>${U.esc(c.Nombre)}</h4>
          <div class="muted" style="font-size:13px">Cliente desde ${U.fecha(c.Creado) || '—'}</div></div></div>
        <div class="kpis" style="margin-bottom:12px">
          <div class="kpi"><span class="lbl">Total gastado</span><span class="val">${U.money(c.Total)}</span></div>
          <div class="kpi"><span class="lbl">Compras</span><span class="val">${c.Compras}</span></div>
          <div class="kpi"><span class="lbl">Ticket promedio</span><span class="val">${U.money(c.Compras ? c.Total / c.Compras : 0)}</span></div>
          <div class="kpi"><span class="lbl">Última compra</span><span class="val" style="font-size:17px">${c.Ultima ? U.fecha(c.Ultima) : '—'}</span></div>
        </div>
        <div class="dgrid">
          <div><small>WhatsApp</small><b>${U.esc(c.WhatsApp || '—')}</b></div>
          <div><small>Cédula / RUC</small><b>${U.esc(c.CedulaRuc || '—')}</b></div>
          <div><small>Dirección</small><b>${U.esc(c.Direccion || '—')}</b></div>
          <div><small>Correo</small><b>${U.esc(c.Email || '—')}</b></div>
        </div>
        <div class="soon-field">${U.icon('dollar')}<span><b>Descuento por cliente:</b> ${c.Descuento ? U.pct(c.Descuento) : 'sin descuento'}<br>
          <small>Disponible en una próxima etapa.</small></span></div>
        <h4 class="card-title" style="margin-top:14px">${U.icon('history')} Historial de compras</h4>
        <div id="f-hist"><div class="skel" style="height:120px"></div></div>`,
      footer: `${c.WhatsApp ? `<a class="btn btn-wa" style="flex:0 0 auto" href="${U.waLink(c.WhatsApp, `Hola ${c.Nombre.split(' ')[0]} 👋, le saludamos de TERMOELECTRIC.`)}" target="_blank" rel="noopener">${U.icon('whatsapp')}</a>` : ''}
        ${App.esAdmin() ? `<button class="btn btn-danger" data-del style="flex:0 0 auto" title="Borrar cliente" aria-label="Borrar cliente">${U.icon('trash')}</button>` : ''}
        <button class="btn btn-ghost" data-edit>${U.icon('edit')} Editar</button>
        <a class="btn btn-primary" href="#/ventas" data-close>${U.icon('cart')} Nueva venta</a>`,
      onMount(el, mm) {
        U.$('[data-edit]', el).onclick = () => { mm.close(); abrirForm(c); };
        const bd = U.$('[data-del]', el); if (bd) bd.onclick = async () => {
          if (!await U.confirm(`¿Borrar a "${c.Nombre}"? Sus notas de venta se conservan y queda en Ajustes → Clientes borrados, desde donde puedes restaurarlo.`, { titulo: 'Borrar cliente', ok: 'Borrar', peligro: true })) return;
          try {
            await API.call('clientes.borrar', { ids: [c.Id] });
            st.clientes = st.clientes.filter((x) => x.Id !== c.Id);
            mm.close(); if (listaEl && document.body.contains(listaEl)) renderLista(listaEl);
            U.toast('Cliente en Ajustes → Clientes borrados.');
          } catch (ex) { U.toast(ex.message, 'err'); }
        };
      }
    });
    try {
      const r = await API.call('ventas.list', { clienteId: c.Id, limite: 100 });
      const box = U.$('#f-hist', m.el);
      if (!box) return;
      box.innerHTML = r.items.length ? r.items.map((v) => `
        <button class="nrow flat" data-n="${U.esc(v.Numero)}">
          <span class="nnum">N° ${U.esc(v.Numero)}</span>
          <span class="ninfo"><small>${U.fechaHora(v.Fecha)} · ${U.esc(v.Metodo)}</small></span>
          <b class="ntot">${U.money(v.Total)}</b></button>`).join('')
        : '<p class="muted">Todavía no tiene compras.</p>';
      U.$$('[data-n]', box).forEach((b) => b.onclick = () => window.Ventas.abrirNota(b.dataset.n));
    } catch (ex) { U.$('#f-hist', m.el).innerHTML = `<p class="muted">${U.esc(ex.message)}</p>`; }
  }

  /* ---------------- Crear / editar ---------------- */

  function abrirForm(c) {
    const nuevo = !c;
    const d = c || { Nombre: '', WhatsApp: '', CedulaRuc: '', Direccion: '', Email: '', Descuento: 0 };
    U.modal({
      title: nuevo ? 'Nuevo cliente' : 'Editar cliente',
      body: `<form id="cf" autocomplete="off">
        <label class="field"><span>Nombre *</span><input name="Nombre" value="${U.esc(d.Nombre)}" autofocus></label>
        <div class="grid2">
          <label class="field"><span>WhatsApp</span><input name="WhatsApp" inputmode="tel" value="${U.esc(d.WhatsApp)}" placeholder="0991234567"></label>
          <label class="field"><span>Cédula / RUC</span><input name="CedulaRuc" inputmode="numeric" value="${U.esc(d.CedulaRuc)}"></label>
        </div>
        <label class="field"><span>Dirección</span><input name="Direccion" value="${U.esc(d.Direccion)}"></label>
        <label class="field"><span>Correo</span><input name="Email" type="email" inputmode="email" value="${U.esc(d.Email)}"></label>
        <label class="field"><span>Descuento <em>(próxima etapa)</em></span>
          <div class="suffix"><input value="${U.esc(d.Descuento || 0)}" disabled><i>%</i></div></label>
        <p class="form-error" id="cf-err" style="color:var(--bad)"></p></form>`,
      footer: `<button class="btn btn-ghost" data-close>Cancelar</button><button class="btn btn-primary" id="cf-ok">Guardar</button>`,
      onMount(el, m) {
        const f = U.$('#cf', el);
        U.$('#cf-ok', el).onclick = async () => {
          const data = { Id: c ? c.Id : '' };
          ['Nombre', 'WhatsApp', 'CedulaRuc', 'Direccion', 'Email'].forEach((k) => { data[k] = f.elements[k].value.trim(); });
          const err = U.$('#cf-err', el);
          if (!data.Nombre) { err.textContent = 'El nombre es obligatorio.'; return; }
          if (data.WhatsApp && !U.waValido(data.WhatsApp)) { err.textContent = 'WhatsApp no válido. Ej.: 0991234567'; return; }
          const restore = U.busy(U.$('#cf-ok', el));
          try {
            await API.call('clientes.save', data);
            m.close(); U.toast('Cliente guardado.');
            App.route();
          } catch (ex) { err.textContent = ex.message; restore(); }
        };
      }
    });
  }

  App.register('clientes', { render });
})();
