/**
 * Inicio — resumen rápido: indicadores del inventario, productos por reponer
 * y accesos a los módulos.
 */
(function () {
  async function render(el) {
    const u = App.user;
    const hora = new Date().getHours();
    const saludo = hora < 12 ? 'Buenos días' : hora < 19 ? 'Buenas tardes' : 'Buenas noches';
    const verInv = App.puede('inventario');

    const mods = App.NAV.filter((n) => n.id && n.id !== 'inicio' && App.puede(n.id));
    el.innerHTML = `
      <div class="hero"><span class="bolt">${U.icon('bolt')}</span>
        <h1>${saludo}, ${U.esc(u.nombre.split(' ')[0])}</h1>
        <p>${new Date().toLocaleDateString('es-EC', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })} · ${U.esc(App.ROL[u.rol])}</p>
      </div>
      ${App.puede('ventas') ? `<div class="kpis" id="ini-ventas">${'<div class="kpi skel" style="height:96px"></div>'.repeat(4)}</div>` : ''}
      ${verInv ? `<div class="kpis" id="ini-kpis">${'<div class="kpi skel" style="height:108px"></div>'.repeat(4)}</div>` : ''}
      <div class="two-col">
        ${verInv ? `<div class="card"><h3 class="card-title">${U.icon('alert')} Por reponer<span class="sp"></span>
          <a class="btn btn-sm btn-ghost" href="#/inventario">Ver inventario</a></h3><div id="ini-bajo"><div class="skel" style="height:120px"></div></div></div>` : ''}
        <div class="card"><h3 class="card-title">${U.icon('grid')} Módulos</h3>
          <div class="mods">${mods.map((n) => `<a class="mod" href="#/${n.id}"><span class="ic ${n.fase ? 'dark' : 'blue'}">${U.icon(n.icon)}</span>
            <span>${U.esc(n.label)}<small>${n.fase ? 'Fase ' + n.fase : 'Disponible'}</small></span></a>`).join('')}</div>
        </div>
      </div>`;

    if (App.puede('ventas')) {
      API.call('ventas.resumen').then((r) => {
        const box = U.$('#ini-ventas', el);
        if (!box) return;
        box.innerHTML = `
          <a class="kpi" href="#/ventas?tab=notas" style="text-decoration:none;color:inherit"><span class="ic ok">${U.icon('cart')}</span><span class="lbl">Ventas de hoy · ${r.hoy.cantidad} ${r.hoy.cantidad === 1 ? 'nota' : 'notas'}</span><span class="val">${U.money(r.hoy.total)}</span></a>
          <div class="kpi"><span class="ic dark">${U.icon('chart')}</span><span class="lbl">Ventas del mes · ${r.mes.cantidad} ${r.mes.cantidad === 1 ? 'nota' : 'notas'}</span><span class="val">${U.money(r.mes.total)}</span></div>
          <a class="kpi" href="#/ventas?tab=notas&per=pend" style="text-decoration:none;color:inherit"><span class="ic bad">${U.icon('dollar')}</span><span class="lbl">Por cobrar · ${r.notasSaldo || 0} ${r.notasSaldo === 1 ? 'nota' : 'notas'}</span><span class="val">${U.money(r.porCobrar || 0)}</span></a>
          <a class="kpi" href="#/ventas?tab=notas&per=pend" style="text-decoration:none;color:inherit"><span class="ic warn">${U.icon('truck')}</span><span class="lbl">Por entregar</span><span class="val">${r.porEntregar || 0}</span></a>`;
      }).catch(() => {});
    }
    if (!verInv) return;
    const ps = await API.call('productos.list');
    const valor = ps.reduce((s, p) => s + Math.max(0, p.Stock) * p.Costo, 0);
    const bajos = ps.filter((p) => U.estadoStock(p).k !== 'ok')
      .sort((a, b) => (a.Stock - a.StockMin) - (b.Stock - b.StockMin));
    const nBajo = bajos.filter((p) => U.estadoStock(p).k === 'bajo').length;
    U.$('#ini-kpis', el).innerHTML = `
      <a class="kpi" href="#/inventario"><span class="ic blue">${U.icon('box')}</span><span class="lbl">Productos</span><span class="val">${ps.length}</span></a>
      <div class="kpi"><span class="ic gold">${U.icon('dollar')}</span><span class="lbl">Valor del stock</span><span class="val">${U.money(valor)}</span></div>
      <div class="kpi"><span class="ic warn">${U.icon('alert')}</span><span class="lbl">Stock bajo</span><span class="val">${nBajo}</span></div>
      <div class="kpi"><span class="ic bad">${U.icon('close')}</span><span class="lbl">Agotados</span><span class="val">${bajos.length - nBajo}</span></div>`;
    U.$$('#ini-kpis a.kpi', el).forEach((a) => { a.style.textDecoration = 'none'; a.style.color = 'inherit'; });

    U.$('#ini-bajo', el).innerHTML = bajos.length ? bajos.slice(0, 8).map((p) => {
      const e = U.estadoStock(p);
      return `<a class="lrow" href="#/inventario?p=${encodeURIComponent(p.Codigo)}">
        <span class="ic ${e.k === 'agotado' ? 'bad' : 'warn'}" style="width:34px;height:34px;border-radius:10px;display:grid;place-items:center">${U.icon(U.CAT_ICON[p.Categoria] || 'box')}</span>
        <span class="grow"><b>${U.esc(p.Nombre)}</b><small>${U.esc(p.Codigo)} · mínimo ${U.qtyU(p.StockMin, p.Unidad)}</small></span>
        <span class="badge ${e.k}">${U.qtyU(p.Stock, p.Unidad)}</span></a>`;
    }).join('') + (bajos.length > 8 ? `<p class="muted" style="margin:10px 0 0;font-size:13px">y ${bajos.length - 8} más…</p>` : '')
      : `<div class="empty">${U.icon('check')}<b>Todo abastecido</b>Ningún producto está en su stock mínimo.</div>`;
  }

  App.register('inicio', { render });
})();
