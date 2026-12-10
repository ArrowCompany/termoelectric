/**
 * Ingresos y gastos del técnico — registro EN VIVO (sin PDF).
 * Ingresos automáticos de cada visita + ingresos/gastos manuales. Totales del día y del mes.
 * El admin (supervisor) ve los registros de cada técnico.
 */
(function () {
  const st = { per: 'hoy', tecnico: '', tecnicos: null };
  const CAT_IC = { Comida: 'flame', Gasolina: 'truck', Repuestos: 'box', 'Agua/bebidas': 'snow', 'Implementos de trabajo': 'wrench', Otro: 'receipt', Servicio: 'wrench' };
  let timer = null;
  const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

  async function render(el) {
    clearInterval(timer);
    const admin = App.esAdmin();
    if (admin && !st.tecnicos) st.tecnicos = await API.call('tec.tecnicos').catch(() => []);
    el.innerHTML = `
      <div class="page-head"><div style="flex:1"><h1>${App.standalone ? 'Monedero' : 'Ingresos y gastos'}</h1><p><span class="live-dot"></span> En vivo · se actualiza solo</p></div>
        <button class="btn btn-gold" id="cj-add">${U.icon('plus')} Agregar</button></div>
      ${admin && st.tecnicos && st.tecnicos.length ? `<label class="field" style="max-width:320px"><span>Técnico</span><select class="input" id="cj-tec">
        <option value="">Todos los técnicos</option>${st.tecnicos.map((t) => `<option value="${U.esc(t.usuario)}" ${t.usuario === st.tecnico ? 'selected' : ''}>${U.esc(t.nombre)}</option>`).join('')}</select></label>` : ''}
      <div class="chips"><button class="chip ${st.per === 'hoy' ? 'on' : ''}" data-p="hoy">Hoy</button>
        <button class="chip ${st.per === 'mes' ? 'on' : ''}" data-p="mes">Este mes</button>
        <button class="chip ${st.per === 'ant' ? 'on' : ''}" data-p="ant">Mes anterior</button></div>
      <div id="cj-body"><div class="skel" style="height:300px"></div></div>`;
    U.$('#cj-add', el).onclick = () => agregar(() => cargar(el));
    const sel = U.$('#cj-tec', el);
    if (sel) sel.onchange = () => { st.tecnico = sel.value; cargar(el); };
    U.$$('[data-p]', el).forEach((b) => b.onclick = () => { st.per = b.dataset.p; U.$$('[data-p]', el).forEach((x) => x.classList.toggle('on', x === b)); cargar(el); });
    await cargar(el);
    timer = setInterval(() => { if (App.current === 'caja-tecnico' && document.visibilityState === 'visible' && !document.querySelector('.modal-wrap')) cargar(el, true); else if (App.current !== 'caja-tecnico') clearInterval(timer); }, 30000);
  }

  function rango() {
    const d = new Date();
    if (st.per === 'hoy') return { desde: iso(d), hasta: iso(d) };
    if (st.per === 'mes') return { desde: iso(new Date(d.getFullYear(), d.getMonth(), 1)), hasta: iso(d) };
    return { desde: iso(new Date(d.getFullYear(), d.getMonth() - 1, 1)), hasta: iso(new Date(d.getFullYear(), d.getMonth(), 0)) };
  }

  async function cargar(el, silencioso) {
    const body = U.$('#cj-body', el);
    if (!body) return;
    let r;
    try { r = await API.call('caja.list', Object.assign(rango(), { tecnico: st.tecnico })); }
    catch (e) { if (!silencioso) body.innerHTML = `<div class="card empty">${U.icon('alert')}<b>No se pudo cargar</b>${U.esc(e.message)}</div>`; return; }
    const t = r.totales;
    const verTec = App.esAdmin() && !st.tecnico;
    const hoy = iso(new Date());
    body.innerHTML = `
      <div class="kpis caja-k">
        <div class="kpi"><span class="lbl">Ingresos</span><span class="val ok-t">${U.money(t.ingresos)}</span></div>
        <div class="kpi"><span class="lbl">Gastos</span><span class="val bad-t">${U.money(t.gastos)}</span></div>
        <div class="kpi bal ${t.balance < 0 ? 'neg' : ''}"><span class="lbl">Balance · lo que quedó</span><span class="val">${U.money(t.balance)}</span></div>
      </div>
      ${st.per === 'hoy' ? `<p class="muted" style="font-size:13px;margin:-6px 0 12px">Este mes: ingresos ${U.money(r.mes.ingresos)} · gastos ${U.money(r.mes.gastos)} · <b>balance ${U.money(r.mes.balance)}</b></p>` : ''}
      <div class="card" style="padding:6px">${r.items.length ? agrupar(r.items).map(([dia, items]) => `
        <div class="cj-dia"><span>${dia === hoy ? 'Hoy' : new Date(dia + 'T12:00').toLocaleDateString('es-EC', { weekday: 'long', day: 'numeric', month: 'long' })}</span>
          <b>${U.money(items.reduce((s, m) => s + (m.Tipo === 'Ingreso' ? m.Monto : -m.Monto), 0))}</b></div>
        ${items.map((m) => `
        <div class="cj-row ${m.Tipo === 'Ingreso' ? 'in' : 'out'}">
          <span class="ic ${m.Tipo === 'Ingreso' ? 'ok' : 'bad'}">${U.icon(m.Tipo === 'Ingreso' ? (m.Origen === 'Visita' ? 'wrench' : 'in') : (CAT_IC[m.Categoria] || 'out'))}</span>
          <span class="ninfo"><b>${U.esc(m.Descripcion)}</b><small>${U.hora(m.Fecha)} · ${U.esc(m.Categoria)}${m.Origen === 'Visita' ? ' (automático)' : ''}${verTec ? ' · ' + U.esc(m.TecnicoNombre) : ''}
            ${m.FotoUrl ? ` · <a href="${U.esc(m.FotoUrl)}" target="_blank" rel="noopener">comprobante</a>` : ''}</small></span>
          <b class="cj-m">${m.Tipo === 'Ingreso' ? '+' : '−'}${U.money(m.Monto)}</b>
          ${m.Origen === 'Manual' && (App.esAdmin() || String(m.Fecha).slice(0, 10) === hoy) ? `<button class="icon-btn" data-del="${U.esc(m.Id)}" aria-label="Borrar">${U.icon('trash')}</button>` : '<span></span>'}
        </div>`).join('')}`).join('')
        : `<div class="empty">${U.icon('wallet')}<b>Sin registros</b>Los ingresos de cada visita aparecen solos. Usa “+ Agregar” para fletes o gastos.</div>`}</div>`;
    U.$$('[data-del]', body).forEach((b) => b.onclick = async () => {
      if (!(await U.confirm('¿Borrar este registro? Si es un gasto, también se quita de Gastos del local.', { titulo: 'Borrar', ok: 'Borrar', peligro: true }))) return;
      try { await API.call('caja.borrar', { id: b.dataset.del }); U.toast('Registro borrado'); cargar(el); }
      catch (e) { U.toast(e.message, 'err'); }
    });
  }

  function agrupar(items) {
    const g = new Map();
    items.forEach((m) => { const k = String(m.Fecha).slice(0, 10); if (!g.has(k)) g.set(k, []); g.get(k).push(m); });
    return Array.from(g.entries());
  }

  function agregar(alGuardar) {
    const a = { tipo: 'Gasto', categoria: '', foto: '' };
    const cats = ['Comida', 'Gasolina', 'Repuestos', 'Agua/bebidas', 'Implementos de trabajo', 'Otro'];
    const m = U.modal({ title: 'Agregar registro', body: '<div id="cja"></div>',
      footer: `<button class="btn btn-ghost" data-close>Cancelar</button><button class="btn btn-gold" id="cja-ok">${U.icon('check')} Guardar</button>` });
    const box = U.$('#cja', m.el);
    const pintar = () => {
      const g = a.tipo === 'Gasto';
      const desc = U.$('#cja-desc', box), monto = U.$('#cja-monto', box);
      const dv = desc ? desc.value : '', mv = monto ? monto.value : '';
      box.innerHTML = `
        <div class="seg"><button type="button" data-t="Ingreso" class="in ${!g ? 'on' : ''}">${U.icon('in')}Ingreso</button>
          <button type="button" data-t="Gasto" class="out ${g ? 'on' : ''}">${U.icon('out')}Gasto</button></div>
        ${g ? `<div class="field"><span>Categoría</span><div class="chips wrap">${cats.map((c) => `<button type="button" class="chip ${c === a.categoria ? 'on' : ''}" data-c="${U.esc(c)}">${U.icon(CAT_IC[c])} ${U.esc(c)}</button>`).join('')}</div></div>` : ''}
        <label class="field"><span>Descripción</span><input id="cja-desc" value="${U.esc(dv)}" placeholder="${g ? 'Ej.: Almuerzo, gasolina de la moto…' : 'Ej.: Flete: llevar un aire a otro lugar'}"></label>
        <label class="field"><span>Monto</span><div class="prefix"><i>$</i><input id="cja-monto" inputmode="decimal" placeholder="0,00" value="${U.esc(mv)}"></div></label>
        <div class="field"><span>Foto del comprobante <em>(opcional)</em></span>
          <div class="photo-pick">${a.foto ? `<img class="thumb" src="${a.foto}" alt="">` : ''}
            <label class="btn btn-ghost btn-sm">${U.icon('camera')} ${a.foto ? 'Cambiar' : 'Agregar foto'}<input type="file" accept="image/*" id="cja-file" hidden></label>
            ${a.foto ? '<button type="button" class="btn btn-sm btn-ghost" id="cja-fx">Quitar</button>' : ''}</div></div>
        <p class="form-error" id="cja-err" style="color:var(--bad)"></p>`;
      U.$$('[data-t]', box).forEach((b) => b.onclick = () => { a.tipo = b.dataset.t; pintar(); });
      U.$$('[data-c]', box).forEach((b) => b.onclick = () => { a.categoria = b.dataset.c; U.$$('[data-c]', box).forEach((x) => x.classList.toggle('on', x === b)); });
      U.$('#cja-file', box).onchange = async (e) => { const f = e.target.files[0]; if (!f) return; try { a.foto = await U.comprimirImagen(f, 1200, 0.72); } catch (x) { U.toast('No se pudo leer la foto', 'warn'); } pintar(); };
      const fx = U.$('#cja-fx', box); if (fx) fx.onclick = () => { a.foto = ''; pintar(); };
    };
    pintar();
    U.$('#cja-ok', m.el).onclick = async (ev) => {
      const err = U.$('#cja-err', box);
      const desc = U.$('#cja-desc', box).value.trim(), monto = U.round(U.num(U.$('#cja-monto', box).value), 2);
      if (a.tipo === 'Gasto' && !a.categoria) { err.textContent = 'Elige la categoría.'; return; }
      if (!desc) { err.textContent = 'Escribe una descripción.'; return; }
      if (!(monto > 0)) { err.textContent = 'Escribe el monto.'; return; }
      const restore = U.busy(ev.currentTarget);
      try {
        await API.call('caja.agregar', { tipo: a.tipo, categoria: a.categoria, descripcion: desc, monto, foto: a.foto });
        m.close(); U.toast(a.tipo === 'Ingreso' ? 'Ingreso registrado' : 'Gasto registrado');
        alGuardar();
      } catch (x) { err.textContent = x.message; restore(); }
    };
  }

  App.register('caja-tecnico', { render });
})();
