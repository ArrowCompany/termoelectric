/**
 * Pedidos — lo que piden los clientes desde el link público /pedido/ (retiro en el local).
 * Flujo: Nuevo → Listo (se avisa por WhatsApp) → Pasar a venta (carga el carrito de Ventas)
 *        → al guardar la nota de venta el pedido queda "Entregado". También se puede cancelar.
 */
(function () {
  const st = { filtro: 'abiertos' };
  const linkPublico = () => new URL('pedido/', location.href.split('#')[0].split('?')[0]).href;
  const fmtQ = (q) => String(U.round(q, 3)).replace('.', ',');

  async function render(el) {
    el.innerHTML = `
      <div class="page-head"><div style="flex:1"><h1>Pedidos</h1><p>Clientes que piden por el link y retiran en el local</p></div></div>
      <div class="card pe-link">
        <div>${U.icon('cart')}<span><b>Link para tus clientes</b><small id="pe-url">${U.esc(linkPublico())}</small></span></div>
        <div class="pe-link-btns">
          <button class="btn btn-sm btn-ghost" id="pe-copy">Copiar</button>
          <a class="btn btn-sm btn-ghost" href="${U.esc(linkPublico())}" target="_blank" rel="noopener">Abrir</a>
          <button class="btn btn-sm btn-primary" id="pe-share">Compartir</button></div>
      </div>
      <nav class="pe-tabs" id="pe-tabs"></nav>
      <div id="pe-list"><div class="skel" style="height:140px"></div></div>`;
    U.$('#pe-copy', el).onclick = async () => {
      try { await navigator.clipboard.writeText(linkPublico()); U.toast('Link copiado.'); }
      catch (e) { U.toast('No se pudo copiar. Mantén presionado el link para copiarlo.', 'warn'); }
    };
    U.$('#pe-share', el).onclick = () => {
      const texto = '¡Haz tu pedido aquí y retíralo en el local! ' + linkPublico();
      if (navigator.share) navigator.share({ title: 'Haz tu pedido', text: '¡Haz tu pedido aquí y retíralo en el local!', url: linkPublico() }).catch(() => {});
      else window.open(U.waLink('', texto), '_blank');
    };
    cargar(el);
  }

  async function cargar(el) {
    const box = U.$('#pe-list', el);
    let r;
    try { r = await API.call('pedidos.list', { filtro: st.filtro }); }
    catch (ex) { box.innerHTML = `<p class="muted">${U.esc(ex.message)}</p>`; return; }
    const tabs = [['abiertos', 'Por atender', r.cuenta.abiertos], ['entregados', 'Entregados', r.cuenta.entregados], ['cancelados', 'Cancelados', r.cuenta.cancelados]];
    U.$('#pe-tabs', el).innerHTML = tabs.map(([k, t, n]) => `<button class="chip ${st.filtro === k ? 'on' : ''}" data-f="${k}">${t}<span class="c">${n}</span></button>`).join('');
    U.$$('#pe-tabs .chip', el).forEach((b) => b.onclick = () => { st.filtro = b.dataset.f; cargar(el); });
    if (!r.pedidos.length) {
      box.innerHTML = `<div class="card empty">${U.icon('cart')}<b>${st.filtro === 'abiertos' ? 'No hay pedidos por atender' : 'Nada por aquí'}</b>
        ${st.filtro === 'abiertos' ? 'Comparte el link de arriba con tus clientes por WhatsApp, Instagram o en el local.' : ''}</div>`;
      return;
    }
    box.innerHTML = `<div class="pe-list">${r.pedidos.map(tarjeta).join('')}</div>`;
    U.$$('[data-act]', box).forEach((b) => b.onclick = () => {
      const p = r.pedidos.find((x) => x.Id === b.closest('[data-id]').dataset.id);
      acciones[b.dataset.act](p, b, el);
    });
  }

  const badge = (e) => ({ Nuevo: 'bajo', Listo: 'ok', Entregado: 'ok', Cancelado: 'agotado' }[e] || 'bajo');

  function tarjeta(p) {
    const abierto = p.Estado === 'Nuevo' || p.Estado === 'Listo';
    return `<div class="card pe-card ${p.Estado === 'Nuevo' ? 'nuevo' : ''}" data-id="${U.esc(p.Id)}">
      <div class="pe-head">
        <span><b>N° ${U.esc(p.Numero)}</b> · ${U.esc(p.Cliente)}<small>${U.hace(p.Fecha)} · ${U.esc(p.Metodo)}</small></span>
        <span class="badge ${badge(p.Estado)}">${U.esc(p.Estado === 'Listo' ? 'Listo para retirar' : p.Estado)}</span></div>
      <div class="pe-items">${p.Items.map((i) => `<div><span>${fmtQ(i.cantidad)} × ${U.esc(i.nombre)}</span><b>${U.money(i.total)}</b></div>`).join('')}</div>
      ${p.Nota ? `<p class="pe-nota">${U.icon('info')} ${U.esc(p.Nota)}</p>` : ''}
      <div class="pe-foot">
        <b class="pe-total">${U.money(p.Total)}</b>
        <a class="btn btn-sm btn-ghost" href="${U.esc(U.waLink(p.WhatsApp, `Hola ${p.Cliente}, te escribimos de TERMOELECTRIC por tu pedido N° ${p.Numero}.`))}" target="_blank" rel="noopener">WhatsApp</a>
        ${p.Estado === 'Nuevo' ? `<button class="btn btn-sm btn-ghost" data-act="listo">${U.icon('check')} Listo</button>` : ''}
        ${abierto ? `<button class="btn btn-sm btn-gold" data-act="vender">${U.icon('cart')} Pasar a venta</button>
          <button class="icon-btn pe-x" data-act="cancelar" title="Cancelar pedido" aria-label="Cancelar pedido">${U.icon('close')}</button>` : ''}
        ${p.Estado === 'Cancelado' ? `<button class="btn btn-sm btn-ghost" data-act="reabrir">${U.icon('refresh')} Reabrir</button>` : ''}
        ${p.Estado === 'Entregado' ? `<span class="muted" style="font-size:13px">Nota ${U.esc(p.Venta)}${p.Atendido ? ' · ' + U.esc(p.Atendido) : ''}</span>` : ''}
      </div></div>`;
  }

  async function cambiarEstado(p, estado, btn, el) {
    const stop = U.busy(btn, '…');
    try { await API.call('pedidos.estado', { id: p.Id, estado }); cargar(el); App.loadBell(); }
    catch (ex) { stop(); U.toast(ex.message, 'err'); }
  }

  const acciones = {
    async listo(p, btn, el) {
      await cambiarEstado(p, 'Listo', btn, el);
      if (await U.confirm(`¿Avisar a ${p.Cliente} por WhatsApp que su pedido está listo?`, { titulo: 'Pedido listo', ok: 'Abrir WhatsApp' })) {
        window.open(U.waLink(p.WhatsApp, `Hola ${p.Cliente}, tu pedido N° ${p.Numero} de TERMOELECTRIC ya está listo para retirar. Total: ${U.money(p.Total)}.`), '_blank');
      }
    },
    async cancelar(p, btn, el) {
      if (!(await U.confirm(`¿Cancelar el pedido N° ${p.Numero} de ${p.Cliente}?`, { titulo: 'Cancelar pedido', ok: 'Cancelar pedido', peligro: true }))) return;
      cambiarEstado(p, 'Cancelado', btn, el);
    },
    reabrir(p, btn, el) { cambiarEstado(p, 'Nuevo', btn, el); },
    async vender(p) {
      let carrito = [];
      try { carrito = JSON.parse(localStorage.getItem('te_carrito')) || []; } catch (e) { carrito = []; }
      if (carrito.length && !(await U.confirm('El carrito de Ventas tiene productos. Se van a reemplazar por los de este pedido.', { titulo: 'Pasar a venta', ok: 'Reemplazar' }))) return;
      localStorage.setItem('te_carrito', JSON.stringify(p.Items.map((i) => ({ codigo: i.codigo, cantidad: i.cantidad, precio: i.precio }))));
      sessionStorage.setItem('te_pedido_venta', JSON.stringify({ nuevo: true, id: p.Id, numero: p.Numero, cliente: p.Cliente, whatsapp: p.WhatsApp, metodo: p.Metodo }));
      App.go('ventas');
    }
  };

  App.register('pedidos', { render });
})();
