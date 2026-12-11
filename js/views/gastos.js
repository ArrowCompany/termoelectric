/**
 * Gastos del local (solo admin) — por mes, con categorías, foto del comprobante y
 * "repetir cada mes". Los roles de pago y los gastos del técnico entran solos.
 */
(function () {
  const st = { mes: '' };
  const CAT_IC = { Luz: 'bolt', Alquiler: 'home', Empleados: 'users', Comida: 'cart', Internet: 'grid', Gasolina: 'truck', Otro: 'receipt' };
  const ORIGEN = { RolPago: 'Rol de pago', Tecnico: 'Técnico', Recurrente: 'Cada mes' };
  const mesHoy = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; };
  const mesMover = (m, n) => { const [y, mm] = m.split('-').map(Number); const d = new Date(y, mm - 1 + n, 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; };
  const mesNombre = (m) => { const [y, mm] = m.split('-').map(Number); const t = new Date(y, mm - 1, 1).toLocaleDateString('es-EC', { month: 'long', year: 'numeric' }); return t.charAt(0).toUpperCase() + t.slice(1); };

  async function render(el) {
    if (!st.mes) st.mes = mesHoy();
    el.innerHTML = '<div class="skel" style="height:320px"></div>';
    const r = await API.call('gastos.list', { mes: st.mes });
    const max = Math.max(1, ...r.categorias.map((c) => c.total));
    el.innerHTML = `
      <div class="page-head"><div style="flex:1;min-width:200px"><h1>Gastos del local</h1><p>${mesNombre(r.mes)} · <b>${U.money(r.total)}</b> en ${r.items.length} gastos</p></div>
        <div class="seg mini sem-nav"><button type="button" id="gm-prev" aria-label="Mes anterior">‹</button>
          <button type="button" id="gm-hoy" class="${r.mes === mesHoy() ? 'on' : ''}">Este mes</button>
          <button type="button" id="gm-next" aria-label="Mes siguiente">›</button></div>
        <button class="btn btn-gold" id="g-new">${U.icon('plus')} Gasto</button></div>
      <div class="two-col">
        <div class="card"><h3 class="card-title">${U.icon('chart')} Por categoría</h3>
          ${r.categorias.length ? r.categorias.map((c) => `<div class="gbar"><span>${U.icon(CAT_IC[c.categoria] || 'receipt')} ${U.esc(c.categoria)}</span>
            <div class="gbar-t"><i style="width:${Math.max(3, c.total / max * 100)}%"></i></div><b>${U.money(c.total)}</b></div>`).join('') : '<p class="muted">Sin gastos este mes.</p>'}
          ${r.recurrentes.length ? `<p class="muted" style="font-size:12.5px;margin:12px 0 0">🔁 Se repiten cada mes: ${r.recurrentes.map((g) => `${U.esc(g.Descripcion)} (${U.money(g.Monto)})`).join(', ')}</p>` : ''}</div>
        <div class="card"><h3 class="card-title">${U.icon('receipt')} Gastos del mes</h3>
          <div class="glist">${r.items.length ? r.items.map((g) => `
            <button class="lrow" data-id="${U.esc(g.Id)}" style="width:100%;background:none;border-left:0;border-right:0;border-top:0;text-align:left">
              <span class="ic-cat">${U.icon(CAT_IC[g.Categoria] || 'receipt')}</span>
              <span class="grow"><b>${U.esc(g.Descripcion)}</b><small>${U.fecha(g.Fecha)} · ${U.esc(g.Categoria)}${g.Recurrente ? ' · 🔁 cada mes' : ''}${ORIGEN[g.Origen] ? ` · <span class="badge plain">${ORIGEN[g.Origen]}</span>` : ''}${g.FotoUrl ? ' · 📎' : ''}</small></span>
              <b>${U.money(g.Monto)}</b></button>`).join('') : `<div class="empty">${U.icon('receipt')}<b>Sin gastos</b>Toca “+ Gasto” para registrar luz, alquiler, comida…</div>`}</div></div>
      </div>
      <p class="muted" style="font-size:12.5px">${U.icon('info')} Los roles de pago de empleados y los gastos del técnico entran solos aquí. Mira la ganancia del mes en <a href="#/resumen">Ganancia real</a>.</p>`;
    U.$('#gm-prev', el).onclick = () => { st.mes = mesMover(r.mes, -1); render(el); };
    U.$('#gm-next', el).onclick = () => { st.mes = mesMover(r.mes, 1); render(el); };
    U.$('#gm-hoy', el).onclick = () => { st.mes = mesHoy(); render(el); };
    U.$('#g-new', el).onclick = () => formGasto(null, r.lista, () => render(el));
    U.$$('.lrow[data-id]', el).forEach((b) => b.onclick = () => {
      const g = r.items.find((x) => x.Id === b.dataset.id);
      if (g.Editable) formGasto(g, r.lista, () => render(el)); else verGasto(g);
    });
  }

  function verGasto(g) {
    U.modal({ title: g.Descripcion, body: `<div class="ex-dia"><b>${U.money(g.Monto)} · ${U.esc(g.Categoria)}</b><span>${U.fecha(g.Fecha)} · ${U.esc(ORIGEN[g.Origen] || '')} · ${U.esc(g.Usuario)}</span></div>
      <p class="muted">Este gasto se registró solo. Se cambia desde ${g.Origen === 'RolPago' ? 'Empleados (rol de pago)' : 'Ingresos y gastos del técnico'}.</p>
      ${g.FotoId ? `<a href="${U.esc(g.FotoUrl)}" target="_blank" rel="noopener"><img class="cp-fact" src="https://drive.google.com/thumbnail?id=${encodeURIComponent(g.FotoId)}&sz=w800" alt="Comprobante"></a>` : ''}` });
  }

  function formGasto(g, cats, alGuardar) {
    const hoy = new Date();
    const v = g ? { categoria: g.Categoria, monto: U.moneyInput(g.Monto), descripcion: g.Descripcion, fecha: g.Fecha.slice(0, 10), recurrente: g.Recurrente, foto: '' }
      : { categoria: '', monto: '', descripcion: '', fecha: `${hoy.getFullYear()}-${String(hoy.getMonth() + 1).padStart(2, '0')}-${String(hoy.getDate()).padStart(2, '0')}`, recurrente: false, foto: '' };
    const m = U.modal({ title: g ? 'Editar gasto' : 'Nuevo gasto', body: '<div id="gf"></div>',
      footer: `${g ? `<button class="btn btn-ghost danger-t" id="gf-del" style="margin-right:auto">${U.icon('trash')} Borrar</button>` : ''}
        <button class="btn btn-ghost" data-close>Cancelar</button><button class="btn btn-gold" id="gf-ok">${U.icon('check')} Guardar</button>` });
    const box = U.$('#gf', m.el);
    const leer = () => { v.monto = U.$('#gf-monto', box).value; v.descripcion = U.$('#gf-desc', box).value; v.fecha = U.$('#gf-fecha', box).value; v.recurrente = U.$('#gf-rec', box).checked; };
    const pintar = () => {
      box.innerHTML = `
        <div class="field"><span>Categoría</span><div class="chips wrap" id="gf-cat">${cats.map((c) => `<button type="button" class="chip ${c === v.categoria ? 'on' : ''}" data-c="${c}">${U.icon(CAT_IC[c] || 'receipt')} ${c}</button>`).join('')}</div></div>
        <div class="grid2"><label class="field"><span>Monto</span><div class="prefix"><i>$</i><input id="gf-monto" inputmode="decimal" value="${U.esc(v.monto)}" placeholder="0,00"></div></label>
          <label class="field"><span>Fecha</span><input type="date" id="gf-fecha" value="${U.esc(v.fecha)}"></label></div>
        <label class="field"><span>Descripción</span><input id="gf-desc" value="${U.esc(v.descripcion)}" placeholder="Ej.: Planilla de luz de noviembre"></label>
        <label class="check"><input type="checkbox" id="gf-rec" ${v.recurrente ? 'checked' : ''}> 🔁 Repetir cada mes <small class="muted">(alquiler, internet… se crea solo cada mes)</small></label>
        <label class="btn btn-ghost btn-block" style="cursor:pointer;margin-top:10px">${U.icon('camera')} ${v.foto || (g && g.FotoUrl) ? 'Cambiar foto del comprobante' : 'Foto del comprobante (opcional)'}
          <input type="file" accept="image/*" id="gf-foto" hidden></label>
        ${v.foto ? `<img src="${v.foto}" alt="" style="display:block;max-height:160px;margin:10px auto;border-radius:10px">` : g && g.FotoId ? `<img src="https://drive.google.com/thumbnail?id=${encodeURIComponent(g.FotoId)}&sz=w400" alt="" style="display:block;max-height:160px;margin:10px auto;border-radius:10px">` : ''}
        <p class="form-error" id="gf-err" style="color:var(--bad)"></p>`;
      U.$$('#gf-cat .chip', box).forEach((b) => b.onclick = () => { leer(); v.categoria = b.dataset.c; pintar(); });
      U.$('#gf-foto', box).onchange = async (e) => { const f = e.target.files[0]; if (!f) return; leer(); try { v.foto = await U.comprimirImagen(f, 1400, 0.8); } catch (x) { U.toast('No se pudo abrir la foto.', 'err'); } pintar(); };
    };
    pintar();
    U.$('#gf-ok', m.el).onclick = async (e) => {
      leer();
      const restore = U.busy(e.currentTarget);
      try {
        await API.call('gastos.save', { Id: g ? g.Id : '', categoria: v.categoria, monto: U.num(v.monto), descripcion: v.descripcion, fecha: v.fecha, recurrente: v.recurrente, foto: v.foto });
        m.close(); U.toast('Gasto guardado'); alGuardar && alGuardar();
      } catch (x) { restore(); U.$('#gf-err', box).textContent = x.message; }
    };
    const del = U.$('#gf-del', m.el);
    if (del) del.onclick = async () => {
      if (!(await U.confirm('¿Borrar este gasto?', { ok: 'Borrar', peligro: true }))) return;
      try { await API.call('gastos.borrar', { id: g.Id }); m.close(); U.toast('Gasto borrado'); alGuardar && alGuardar(); } catch (x) { U.toast(x.message, 'err'); }
    };
  }

  /* ================= Ganancia real (resumen mensual) ================= */

  const rs = { mes: '' };
  async function renderResumen(el) {
    if (!rs.mes) rs.mes = mesHoy();
    el.innerHTML = '<div class="skel" style="height:360px"></div>';
    const r = await API.call('resumen.mes', { mes: rs.mes });
    const a = r.anterior;
    const delta = (x, y, inverso) => {
      if (!y) return '';
      const d = (x - y) / Math.abs(y) * 100;
      const bueno = inverso ? d <= 0 : d >= 0;
      return `<small class="${bueno ? 'ok-t' : 'bad-t'}">${d >= 0 ? '▲' : '▼'} ${U.qty(U.round(Math.abs(d), 0))} % vs mes anterior</small>`;
    };
    const maxH = Math.max(1, ...r.historial.map((h) => Math.max(h.ingresos, h.gastos)));
    const maxG = Math.max(1, ...r.gastosPorCategoria.map((c) => c.total));
    el.innerHTML = `
      <div class="page-head"><div style="flex:1;min-width:200px"><h1>Ganancia real</h1><p>${mesNombre(r.mes)}</p></div>
        <div class="seg mini sem-nav"><button type="button" id="rm-prev" aria-label="Mes anterior">‹</button>
          <button type="button" id="rm-hoy" class="${r.mes === mesHoy() ? 'on' : ''}">Este mes</button>
          <button type="button" id="rm-next" aria-label="Mes siguiente">›</button></div></div>
      <div class="card gr-formula">
        <div class="gr-line"><span>Ventas <small>${r.notas} ${r.notas === 1 ? 'nota' : 'notas'}</small></span><b>${U.money(r.ventas)}</b></div>
        <div class="gr-line"><span>+ Servicios técnicos <small>${r.servicios} ${r.servicios === 1 ? 'servicio' : 'servicios'}${r.otrosIngresosTec ? ` + otros ingresos ${U.money(r.otrosIngresosTec)}` : ''}</small></span><b>${U.money(r.totalServicios + r.otrosIngresosTec)}</b></div>
        <div class="gr-line neg"><span>− Costo de lo vendido <small>productos ${U.money(r.costoVentas)}${r.costoRepuestos ? ` + repuestos usados ${U.money(r.costoRepuestos)}` : ''}</small></span><b>${U.money(r.costo)}</b></div>
        <div class="gr-line sub"><span>= Ganancia bruta</span><b>${U.money(r.gananciaBruta)}</b></div>
        <div class="gr-line neg"><span>− Gastos del local <small><a href="#/gastos">ver gastos</a></small></span><b>${U.money(r.gastos)}</b></div>
        <div class="gr-total ${r.gananciaReal < 0 ? 'neg' : ''}"><span>GANANCIA REAL</span><b>${U.money(r.gananciaReal)}</b>
          <small>${r.gananciaReal > 0 && r.ingresos ? `Te quedan ${U.qty(r.margen)} centavos de cada dólar que entra` : r.gananciaReal < 0 ? 'Este mes los gastos y costos superan lo que entró' : ''}</small></div>
      </div>
      <div class="kpis">
        <div class="kpi"><span class="lbl">Ingresos</span><span class="val">${U.money(r.ingresos)}</span>${delta(r.ingresos, a.ingresos)}</div>
        <div class="kpi"><span class="lbl">Gastos</span><span class="val bad-t">${U.money(r.gastos)}</span>${delta(r.gastos, a.gastos, true)}</div>
        <div class="kpi"><span class="lbl">Ganancia real</span><span class="val ${r.gananciaReal < 0 ? 'bad-t' : 'ok-t'}">${U.money(r.gananciaReal)}</span>${delta(r.gananciaReal, a.gananciaReal)}</div>
        <div class="kpi"><span class="lbl">Mes anterior</span><span class="val">${U.money(a.gananciaReal)}</span><small class="muted">ganancia real</small></div>
      </div>
      <div class="two-col">
        <div class="card"><h3 class="card-title">${U.icon('chart')} Últimos 6 meses</h3>
          <div class="hist">${r.historial.map((h) => `<div class="hist-col" title="${mesNombre(h.mes)}: ingresos ${U.money(h.ingresos)}, costo+gastos ${U.money(h.gastos)}, ganancia ${U.money(h.gananciaReal)}">
            <div class="hist-bars"><i class="in" style="height:${h.ingresos / maxH * 100}%"></i><i class="out" style="height:${h.gastos / maxH * 100}%"></i></div>
            <b class="${h.gananciaReal < 0 ? 'bad-t' : ''}">${U.money(h.gananciaReal)}</b><small>${mesNombre(h.mes).slice(0, 3)}</small></div>`).join('')}</div>
          <p class="muted" style="font-size:12px;margin:8px 0 0"><span class="dot in"></span> Ingresos · <span class="dot out"></span> Costo + gastos · número = ganancia real</p></div>
        <div class="card"><h3 class="card-title">${U.icon('receipt')} Gastos por categoría</h3>
          ${r.gastosPorCategoria.length ? r.gastosPorCategoria.map((c) => `<div class="gbar"><span>${U.icon(CAT_IC[c.categoria] || 'receipt')} ${U.esc(c.categoria)}</span>
            <div class="gbar-t"><i style="width:${Math.max(3, c.total / maxG * 100)}%"></i></div><b>${U.money(c.total)}</b></div>`).join('') : '<p class="muted">Sin gastos.</p>'}</div>
      </div>
      <div class="card"><h3 class="card-title">${U.icon('box')} Productos que más ganancia dejaron</h3>
        ${r.topProductos.length ? `<div class="table-wrap"><table class="wk"><thead><tr><th>Producto</th><th class="num">Vendido</th><th class="num">Venta</th><th class="num">Ganancia</th></tr></thead>
          <tbody>${r.topProductos.map((p) => `<tr><td><b>${U.esc(p.producto)}</b></td><td class="num">${U.qty(p.cantidad)}</td><td class="num">${U.money(p.venta)}</td><td class="num ok-t"><b>${U.money(p.ganancia)}</b></td></tr>`).join('')}</tbody></table></div>`
          : '<p class="muted">Sin ventas este mes.</p>'}</div>`;
    U.$('#rm-prev', el).onclick = () => { rs.mes = mesMover(r.mes, -1); renderResumen(el); };
    U.$('#rm-next', el).onclick = () => { rs.mes = mesMover(r.mes, 1); renderResumen(el); };
    U.$('#rm-hoy', el).onclick = () => { rs.mes = mesHoy(); renderResumen(el); };
  }

  App.register('gastos', { render });
  App.register('resumen', { render: renderResumen });
})();
