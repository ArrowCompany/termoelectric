/**
 * pedido.js — Página pública /pedido/: el cliente arma su pedido y lo retira en el local.
 * Muestra solo productos con stock. Los precios y el stock los revisa el servidor al enviar.
 * Al enviar: el pedido queda en "Pedidos" del sistema y se abre WhatsApp hacia el negocio.
 */
(function () {
  const root = document.getElementById('pd');
  const bar = document.getElementById('pd-bar');
  const KEY_CART = 'te_pedido_carrito', KEY_YO = 'te_pedido_cliente';
  const s = { negocio: {}, productos: [], q: '', cat: 'Todos', carrito: leer(KEY_CART, {}), yo: leer(KEY_YO, {}) };

  function leer(k, def) { try { return JSON.parse(localStorage.getItem(k)) || def; } catch (e) { return def; } }
  const guardarCarrito = () => localStorage.setItem(KEY_CART, JSON.stringify(s.carrito));
  const prod = (c) => s.productos.find((p) => p.Codigo === c);
  const lineas = () => Object.keys(s.carrito).map((c) => ({ p: prod(c), q: s.carrito[c] })).filter((l) => l.p && l.q > 0);
  const total = () => U.round(lineas().reduce((t, l) => t + U.round(l.p.Precio * l.q, 2), 0), 2);
  const unidades = () => lineas().reduce((t, l) => t + l.q, 0);
  const fmtQ = (q) => String(U.round(q, 3)).replace('.', ',');

  /* ---------- Cargar catálogo ---------- */
  async function cargar() {
    root.innerHTML = `<div class="pd-tools"><div class="skel" style="height:44px"></div></div>
      <div class="pd-grid">${'<div class="skel" style="height:190px"></div>'.repeat(6)}</div>`;
    try {
      const r = await API.call('pedido.catalogo', {}, { timeout: 60000 });
      s.negocio = r.negocio || {}; s.productos = r.productos || [];
    } catch (e) {
      root.innerHTML = `<div class="card empty">${U.icon('alert')}<b>No se pudo cargar la tienda</b>${U.esc(e.message)}
        <p><button class="btn btn-primary" id="pd-retry">${U.icon('refresh')} Reintentar</button></p></div>`;
      document.getElementById('pd-retry').onclick = cargar;
      return;
    }
    // Ajusta el carrito guardado a lo que hay hoy
    Object.keys(s.carrito).forEach((c) => {
      const p = prod(c);
      if (!p) delete s.carrito[c]; else s.carrito[c] = Math.min(s.carrito[c], p.Max);
    });
    guardarCarrito();
    if (s.negocio.nombre) { document.getElementById('pd-nombre').textContent = s.negocio.nombre; document.title = 'Haz tu pedido · ' + s.negocio.nombre; }
    const dir = [s.negocio.direccion, s.negocio.ciudad].filter(Boolean).join(', ');
    document.getElementById('pd-sub').textContent = 'Retiro en el local' + (dir ? ' · ' + dir : '');
    pintar();
  }

  /* ---------- Catálogo ---------- */
  function pintar() {
    const cats = ['Todos'].concat([...new Set(s.productos.map((p) => p.Categoria))].sort());
    if (!cats.includes(s.cat)) s.cat = 'Todos';
    root.innerHTML = `
      <div class="pd-hero">${U.icon('pin')}<span><b>Pide aquí y retira en el local.</b> Pagas al retirar en efectivo o por transferencia.</span></div>
      <div class="pd-tools">
        <div class="search">${U.icon('search')}
          <input id="pd-q" type="search" enterkeyhint="search" placeholder="Buscar: capacitor, gas, banda…" autocomplete="off" value="${U.esc(s.q)}" aria-label="Buscar producto"></div>
        <nav class="pd-cats" id="pd-cats">${cats.map((c) => `<button class="chip ${c === s.cat ? 'on' : ''}" data-c="${U.esc(c)}">${U.esc(c)}</button>`).join('')}</nav>
      </div>
      <div class="pd-grid" id="pd-grid"></div>`;
    const q = document.getElementById('pd-q');
    const repintar = U.debounce(pintarGrid, 80);
    q.addEventListener('input', () => { s.q = q.value; repintar(); });
    root.querySelectorAll('#pd-cats .chip').forEach((b) => b.onclick = () => {
      s.cat = b.dataset.c;
      root.querySelectorAll('#pd-cats .chip').forEach((x) => x.classList.toggle('on', x === b));
      pintarGrid();
    });
    pintarGrid();
    pintarBarra();
  }

  function filtrados() {
    const t = U.norm(s.q).split(/\s+/).filter(Boolean);
    return s.productos.filter((p) => (s.cat === 'Todos' || p.Categoria === s.cat) &&
      t.every((w) => U.norm(`${p.Nombre} ${p.Marca} ${p.Categoria} ${p.Codigo}`).includes(w)));
  }

  function tarjeta(p) {
    const src = U.fotoProducto(p, 300);
    const q = s.carrito[p.Codigo] || 0;
    return `<div class="pd-card ${q ? 'en' : ''}" data-c="${U.esc(p.Codigo)}">
      <div class="pd-img">${src ? `<img src="${U.esc(src)}" alt="" loading="lazy" onerror="this.remove()">` : ''}${U.icon(U.CAT_ICON[p.Categoria] || 'box')}</div>
      <b class="pd-name">${U.esc(p.Nombre)}</b>
      <small class="pd-meta">${U.esc([p.Marca, p.Unidad].filter(Boolean).join(' · '))}</small>
      <div class="pd-price">${U.money(p.Precio)}</div>
      ${q ? `<div class="pd-step"><button data-a="-" aria-label="Quitar uno">−</button><span>${fmtQ(q)}</span>
          <button data-a="+" aria-label="Agregar uno" ${q >= p.Max ? 'disabled' : ''}>+</button></div>`
        : `<button class="btn btn-sm btn-primary pd-add" data-a="+">${U.icon('plus')} Agregar</button>`}
    </div>`;
  }

  function pintarGrid() {
    const g = document.getElementById('pd-grid');
    if (!g) return;
    const lista = filtrados();
    g.innerHTML = lista.length ? lista.map(tarjeta).join('')
      : `<div class="card empty" style="grid-column:1/-1">${U.icon('search')}<b>${s.productos.length ? 'No encontramos ese producto' : 'Por ahora no hay productos disponibles'}</b>
          ${s.negocio.whatsapp ? `Pregúntanos por <a href="${U.waLink(s.negocio.whatsapp, 'Hola, quiero consultar por un producto: ' + s.q)}" target="_blank" rel="noopener">WhatsApp</a>.` : ''}</div>`;
    g.querySelectorAll('[data-a]').forEach((b) => b.onclick = () => {
      const c = b.closest('[data-c]').dataset.c;
      cambiar(c, b.dataset.a === '+' ? 1 : -1);
      pintarGrid();
    });
  }

  function cambiar(c, d) {
    const p = prod(c); if (!p) return;
    const q = U.round((s.carrito[c] || 0) + d, 3);
    if (q > p.Max) { U.toast(`Solo tenemos ${fmtQ(p.Max)} disponibles.`, 'warn'); return; }
    if (q <= 0) delete s.carrito[c]; else s.carrito[c] = q;
    guardarCarrito(); pintarBarra();
  }

  function pintarBarra() {
    const n = unidades();
    bar.classList.toggle('hidden', !n);
    if (!n) return;
    bar.innerHTML = `<button class="cb-info" id="pd-ver">${U.icon('cart')}<span><b>${fmtQ(n)} ${n === 1 ? 'producto' : 'productos'}</b><small>Ver mi pedido</small></span></button>
      <button class="btn btn-gold" id="pd-ir">${U.money(total())} · Continuar</button>`;
    document.getElementById('pd-ver').onclick = abrirPedido;
    document.getElementById('pd-ir').onclick = abrirPedido;
  }

  /* ---------- Mi pedido + datos + enviar ---------- */
  function abrirPedido() {
    const c = { nombre: s.yo.nombre || '', whatsapp: s.yo.whatsapp || '', metodo: s.yo.metodo || '', nota: '', acepto: !!s.yo.nombre };
    const m = U.modal({ title: 'Mi pedido', body: '<div id="pd-body"></div>', footer: '<div id="pd-foot" style="display:contents"></div>' });
    const body = m.el.querySelector('#pd-body'), foot = m.el.querySelector('#pd-foot');

    function render() {
      const ls = lineas();
      if (!ls.length) { m.close(); pintarGrid(); return; }
      body.innerHTML = `
        <div class="pd-lines">${ls.map((l) => `<div class="pd-line" data-c="${U.esc(l.p.Codigo)}">
            <span class="pd-ln"><b>${U.esc(l.p.Nombre)}</b><small>${U.money(l.p.Precio)} c/u</small></span>
            <div class="pd-step sm"><button data-a="-" aria-label="Quitar uno">−</button><span>${fmtQ(l.q)}</span><button data-a="+" aria-label="Agregar uno" ${l.q >= l.p.Max ? 'disabled' : ''}>+</button></div>
            <b class="pd-lt">${U.money(U.round(l.p.Precio * l.q, 2))}</b></div>`).join('')}</div>
        <div class="pd-total"><span>Total</span><b>${U.money(total())}</b></div>
        <div class="pd-pick">${U.icon('pin')}<span><b>Retiro en el local</b>${U.esc([s.negocio.direccion, s.negocio.ciudad].filter(Boolean).join(', ') || 'Te avisamos por WhatsApp cuando esté listo.')}</span></div>
        <label class="field"><span>Tu nombre</span><input id="pd-n" value="${U.esc(c.nombre)}" autocomplete="name" placeholder="Nombre y apellido"></label>
        <label class="field"><span>Tu WhatsApp</span><input id="pd-w" value="${U.esc(c.whatsapp)}" inputmode="tel" autocomplete="tel" placeholder="0991234567"></label>
        <div class="field"><span>¿Cómo vas a pagar?</span>
          <div class="seg" id="pd-m" style="margin:0">
            <button type="button" data-m="Efectivo" class="${c.metodo === 'Efectivo' ? 'on' : ''}">${U.icon('dollar')}Efectivo</button>
            <button type="button" data-m="Transferencia" class="${c.metodo === 'Transferencia' ? 'on' : ''}">${U.icon('refresh')}Transferencia</button></div></div>
        ${c.metodo === 'Transferencia' && s.negocio.cuenta ? `<div class="pd-cuenta"><small>Datos para la transferencia</small><pre>${U.esc(s.negocio.cuenta)}</pre></div>` : ''}
        ${c.metodo === 'Transferencia' && !s.negocio.cuenta ? `<p class="muted" style="font-size:13px;margin:-4px 0 12px">Te enviamos los datos de la cuenta por WhatsApp.</p>` : ''}
        <label class="field"><span>Nota <em>(opcional)</em></span><input id="pd-o" value="${U.esc(c.nota)}" maxlength="300" placeholder="Ej.: paso a las 4 pm, modelo de mi equipo…"></label>
        <input id="pd-web" class="pd-trap" tabindex="-1" autocomplete="off" aria-hidden="true">
        <label class="pd-ok"><input type="checkbox" id="pd-a" ${c.acepto ? 'checked' : ''}><span>Autorizo usar mi nombre y WhatsApp solo para atender este pedido.</span></label>
        <p class="form-error" id="pd-err" style="color:var(--bad)"></p>`;
      foot.innerHTML = `<button class="btn btn-ghost" data-close>Seguir comprando</button>
        <button class="btn btn-gold btn-lg" id="pd-send">${U.icon('check')} Enviar pedido</button>`;

      body.querySelectorAll('.pd-line [data-a]').forEach((b) => b.onclick = () => {
        guardarDatos(); cambiar(b.closest('[data-c]').dataset.c, b.dataset.a === '+' ? 1 : -1); render();
      });
      body.querySelectorAll('#pd-m button').forEach((b) => b.onclick = () => { guardarDatos(); c.metodo = b.dataset.m; render(); });
      foot.querySelector('#pd-send').onclick = enviar;
    }

    function guardarDatos() {
      const v = (id) => (body.querySelector(id) || {}).value || '';
      c.nombre = v('#pd-n'); c.whatsapp = v('#pd-w'); c.nota = v('#pd-o');
      const a = body.querySelector('#pd-a'); if (a) c.acepto = a.checked;
    }

    async function enviar() {
      guardarDatos();
      const err = body.querySelector('#pd-err');
      err.textContent = '';
      if (c.nombre.trim().length < 2) { err.textContent = 'Escribe tu nombre.'; body.querySelector('#pd-n').focus(); return; }
      if (!U.waValido(c.whatsapp)) { err.textContent = 'Escribe un WhatsApp válido. Ej.: 0991234567'; body.querySelector('#pd-w').focus(); return; }
      if (!c.metodo) { err.textContent = 'Elige cómo vas a pagar.'; return; }
      if (!c.acepto) { err.textContent = 'Marca la casilla de autorización para enviar.'; return; }
      const btn = foot.querySelector('#pd-send');
      const stop = U.busy(btn, 'Enviando…');
      try {
        const r = await API.call('pedido.crear', {
          nombre: c.nombre.trim(), whatsapp: c.whatsapp.trim(), metodo: c.metodo, nota: c.nota.trim(),
          web: body.querySelector('#pd-web').value,
          items: lineas().map((l) => ({ codigo: l.p.Codigo, cantidad: l.q }))
        }, { timeout: 60000 });
        s.yo = { nombre: c.nombre.trim(), whatsapp: c.whatsapp.trim(), metodo: c.metodo };
        localStorage.setItem(KEY_YO, JSON.stringify(s.yo));
        s.carrito = {}; guardarCarrito();
        m.close();
        exito(r);
      } catch (ex) {
        stop();
        err.textContent = ex.message;
        if (/no está disponible|se agotó|solo quedan/.test(ex.message)) cargar();
      }
    }
    render();
  }

  function mensajeWa(r) {
    return [`Hola, acabo de hacer el pedido N° ${r.numero} para retirar en el local:`, '']
      .concat(r.items.map((i) => `• ${fmtQ(i.cantidad)} × ${i.nombre} — ${U.money(i.total)}`))
      .concat(['', `Total: ${U.money(r.total)}`, `Pago: ${r.metodo}`, `Nombre: ${r.nombre}`]).join('\n');
  }

  function exito(r) {
    bar.classList.add('hidden');
    const wa = (r.negocio && r.negocio.whatsapp) || s.negocio.whatsapp;
    const cuenta = (r.negocio && r.negocio.cuenta) || '';
    root.innerHTML = `<div class="card pd-done">
      <span class="pd-okicon">${U.icon('check')}</span>
      <h2>¡Pedido N° ${U.esc(r.numero)} recibido!</h2>
      <p class="muted">Lo preparamos y te avisamos por WhatsApp cuando esté listo para retirar.</p>
      <div class="pd-lines">${r.items.map((i) => `<div class="pd-line"><span class="pd-ln"><b>${U.esc(i.nombre)}</b><small>${fmtQ(i.cantidad)} × ${U.money(i.precio)}</small></span><b class="pd-lt">${U.money(i.total)}</b></div>`).join('')}</div>
      <div class="pd-total"><span>Total · ${U.esc(r.metodo)}</span><b>${U.money(r.total)}</b></div>
      ${r.metodo === 'Transferencia' && cuenta ? `<div class="pd-cuenta"><small>Datos para la transferencia</small><pre>${U.esc(cuenta)}</pre></div>` : ''}
      ${wa ? `<a class="btn btn-lg btn-block pd-wa" href="${U.esc(U.waLink(wa, mensajeWa(r)))}" target="_blank" rel="noopener">Avisar por WhatsApp</a>
        <p class="muted" style="font-size:12px;margin:6px 0 0">Toca el botón para mandarnos tu pedido por WhatsApp${r.metodo === 'Transferencia' ? ' y luego envía la foto del comprobante' : ''}.</p>` : ''}
      <button class="btn btn-ghost btn-block" id="pd-otro" style="margin-top:12px">Hacer otro pedido</button>
    </div>`;
    document.getElementById('pd-otro').onclick = () => { s.q = ''; cargar(); };
    window.scrollTo(0, 0);
  }

  cargar();
})();
