/**
 * App del técnico — agenda de mantenimientos (vencidas en rojo), clientes con sus equipos,
 * nueva visita (servicio, observaciones, fotos, repuestos del inventario, monto, pago,
 * firma en canvas, próximo mantenimiento) → PDF del servicio + WhatsApp.
 */
(function () {
  const st = { cat: null, clientes: [], productos: null, q: '' };
  const hoyIso = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  const fechaLarga = (iso) => new Date(iso + 'T12:00').toLocaleDateString('es-EC', { weekday: 'short', day: 'numeric', month: 'short' });
  const SERV_IC = { 'Instalación': 'plus', 'Limpieza': 'snow', 'Revisión técnica': 'search', 'Fuga de gas': 'tank', 'Mantenimiento preventivo': 'check', 'Reparación': 'wrench', 'Otro': 'info' };

  async function catalogos() { if (!st.cat) st.cat = await API.call('tec.catalogos'); return st.cat; }
  const mapsLink = (c) => c.lat != null || c.Lat != null ? `https://www.google.com/maps?q=${c.lat ?? c.Lat},${c.lng ?? c.Lng}`
    : (c.direccion || c.Direccion) ? `https://www.google.com/maps/search/${encodeURIComponent((c.direccion || c.Direccion) + ', Guayaquil')}` : '';

  async function render(el, params) {
    const tab = ['clientes', 'visitas'].includes(params && params.tab) ? params.tab : 'agenda';
    el.innerHTML = `
      <div class="tec-new"><button class="btn btn-gold btn-lg btn-block" id="tv-new">${U.icon('plus')} Nueva visita</button></div>
      <div class="tabs">
        <a href="#/tecnico" class="${tab === 'agenda' ? 'on' : ''}">${U.icon('clock')} Agenda</a>
        <a href="#/tecnico?tab=clientes" class="${tab === 'clientes' ? 'on' : ''}">${U.icon('users')} Clientes</a>
        <a href="#/tecnico?tab=visitas" class="${tab === 'visitas' ? 'on' : ''}">${U.icon('receipt')} Visitas</a>
      </div>
      <div id="tv-body"><div class="skel" style="height:300px"></div></div>`;
    U.$('#tv-new', el).onclick = () => nuevaVisita({});
    const body = U.$('#tv-body', el);
    await catalogos();
    if (tab === 'clientes') return renderClientes(body);
    if (tab === 'visitas') return renderVisitas(body);
    return renderAgenda(body);
  }

  /* ---------------- Agenda ---------------- */

  async function renderAgenda(el) {
    const r = await API.call('tec.agenda');
    const semana = r.items.filter((x) => !x.vencida && x.dias <= 7).length;
    el.innerHTML = `
      <div class="kpis">
        <div class="kpi"><span class="lbl">Vencidas</span><span class="val ${r.vencidas ? 'bad-t' : ''}">${r.vencidas}</span></div>
        <div class="kpi"><span class="lbl">Próximos 7 días</span><span class="val">${semana}</span></div>
      </div>
      <h3 class="card-title" style="margin-top:4px">${U.icon('clock')} Próximos mantenimientos</h3>
      <div class="agenda">${r.items.length ? r.items.map((x) => `
        <div class="card ag ${x.vencida ? 'vencida' : x.dias <= 7 ? 'pronto' : ''}">
          <div class="ag-fecha"><b>${x.vencida ? 'Vencida' : x.hoy ? 'Hoy' : x.dias === 1 ? 'Mañana' : 'En ' + x.dias + ' días'}</b>
            <small>${fechaLarga(x.fecha)}${x.vencida ? ` · hace ${-x.dias} ${x.dias === -1 ? 'día' : 'días'}` : ''}</small></div>
          <div class="ag-info"><b>${U.esc(x.cliente)}</b>
            <small>${U.esc(x.equipo || 'Equipo sin registrar')}</small>
            <small>Último: ${U.esc(x.ultimoServicio)} · ${U.fecha(x.ultimaFecha + 'T12:00')}</small>
            ${x.direccion ? `<small>${U.icon('pin')} ${U.esc(x.direccion)}</small>` : ''}</div>
          <div class="ag-act">
            ${x.whatsapp ? `<a class="btn btn-sm btn-wa" target="_blank" rel="noopener" href="${U.esc(U.waLink(x.whatsapp, recordatorio(x)))}">${U.icon('whatsapp')} Avisar</a>` : ''}
            ${mapsLink(x) ? `<a class="btn btn-sm btn-ghost" target="_blank" rel="noopener" href="${U.esc(mapsLink(x))}">${U.icon('pin')} Mapa</a>` : ''}
            <button class="btn btn-sm btn-primary" data-cli="${U.esc(x.clienteId)}" data-eq="${U.esc(x.equipoId)}">${U.icon('wrench')} Atender</button>
          </div>
        </div>`).join('') : `<div class="card empty">${U.icon('clock')}<b>Agenda vacía</b>Al guardar una visita puedes agendar el próximo mantenimiento.</div>`}</div>`;
    U.$$('[data-cli]', el).forEach((b) => b.onclick = () => nuevaVisita({ clienteId: b.dataset.cli, equipoId: b.dataset.eq }));
  }

  function recordatorio(x) {
    return `Hola ${x.cliente.split(' ')[0]} 👋, le saluda TERMOELECTRIC ⚡\nLe recordamos que ${x.vencida ? 'ya le toca' : 'se acerca'} el mantenimiento de su ${x.equipo || 'equipo'}` +
      ` (fecha sugerida: ${U.fecha(x.fecha + 'T12:00')}).\n¿Le agendamos una visita?`;
  }

  /* ---------------- Clientes ---------------- */

  async function cargarClientes() { st.clientes = await API.call('tec.clientes'); return st.clientes; }

  async function renderClientes(el) {
    await cargarClientes();
    el.innerHTML = `
      <div class="page-head"><div style="flex:1"><h1>Clientes</h1><p>${st.clientes.length} clientes · ${st.clientes.reduce((s, c) => s + c.equipos.length, 0)} equipos</p></div>
        <button class="btn btn-primary" id="tc-new">${U.icon('plus')} Nuevo cliente</button></div>
      <div class="search">${U.icon('search')}<input id="tc-q" placeholder="Buscar por nombre, WhatsApp o dirección…" value="${U.esc(st.q)}" autocomplete="off"></div>
      <div class="plist" id="tc-list"></div>`;
    const pintar = () => {
      const toks = U.norm(st.q).split(/\s+/).filter(Boolean);
      const lista = st.clientes.filter((c) => toks.every((t) => U.norm([c.Nombre, c.WhatsApp, c.Direccion, c.equipos.map((q) => q.Texto).join(' ')].join(' ')).includes(t)));
      U.$('#tc-list', el).innerHTML = lista.length ? lista.map((c) => `
        <button class="crow" data-id="${U.esc(c.Id)}">
          <span class="avatar">${U.esc(U.iniciales(c.Nombre))}</span>
          <span class="ninfo"><b>${U.esc(c.Nombre)}</b><small>${U.esc(c.equipos.length ? c.equipos.map((q) => q.Tipo + (q.BTU ? ' ' + q.BTU : '')).join(' · ') : 'sin equipos')}</small></span>
          <span class="cstat"><b>${c.visitas} ${c.visitas === 1 ? 'visita' : 'visitas'}</b><small>${c.ultimaVisita ? 'última ' + U.fecha(c.ultimaVisita) : 'nuevo'}</small></span>
        </button>`).join('') : `<div class="card empty">${U.icon('users')}<b>Sin clientes</b>${st.q ? 'No hay coincidencias.' : 'Registra tu primer cliente.'}</div>`;
      U.$$('.crow', el).forEach((b) => b.onclick = () => abrirCliente(b.dataset.id, () => renderClientes(el)));
    };
    U.$('#tc-q', el).addEventListener('input', U.debounce((e) => { st.q = e.target.value; pintar(); }, 60));
    U.$('#tc-new', el).onclick = () => formCliente(null, () => renderClientes(el));
    pintar();
  }

  async function abrirCliente(id, alCambiar) {
    const c = st.clientes.find((x) => x.Id === id);
    if (!c) return;
    const m = U.modal({ title: 'Cliente', size: 'lg', body: `
      <div class="det-top"><span class="avatar lg">${U.esc(U.iniciales(c.Nombre))}</span>
        <div style="min-width:0;flex:1"><h4>${U.esc(c.Nombre)}</h4><div class="muted" style="font-size:13px">${c.visitas} visitas · ${U.money(c.total)} en servicios</div></div>
        <button class="btn btn-sm btn-ghost" id="cl-edit">${U.icon('edit')} Editar</button></div>
      <div class="dgrid">
        <div><small>WhatsApp</small><b>${c.WhatsApp ? `<a href="${U.esc(U.waLink(c.WhatsApp, ''))}" target="_blank" rel="noopener">${U.esc(c.WhatsApp)}</a>` : '—'}</b></div>
        <div><small>Dirección</small><b>${c.Direccion ? `<a href="${U.esc(mapsLink(c))}" target="_blank" rel="noopener">${U.esc(c.Direccion)}</a>` : '—'}</b></div>
        ${c.Referencia ? `<div><small>Referencia</small><b>${U.esc(c.Referencia)}</b></div>` : ''}
        ${c.Notas ? `<div><small>Notas</small><b>${U.esc(c.Notas)}</b></div>` : ''}
      </div>
      <h4 class="sub-h">Equipos <button class="btn btn-sm btn-ghost" id="cl-eq-add" style="margin-left:auto">${U.icon('plus')} Agregar equipo</button></h4>
      <div class="eqs">${c.equipos.length ? c.equipos.map((q) => `
        <div class="eq"><span class="ic blue">${U.icon('snow')}</span><span class="ninfo" style="flex:1"><b>${U.esc(q.Tipo)}${q.BTU ? ' · ' + U.esc(q.BTU) + ' BTU' : ''}</b>
          <small>${U.esc([q.Marca, q.Ubicacion].filter(Boolean).join(' · ') || '—')}</small></span>
          <button class="btn btn-sm btn-primary" data-eqv="${U.esc(q.Id)}">${U.icon('wrench')} Visita</button></div>`).join('') : '<p class="muted">Sin equipos registrados.</p>'}</div>
      <h4 class="sub-h">Historial de visitas</h4>
      <div id="cl-vis"><div class="skel" style="height:80px"></div></div>`,
      footer: `<button class="btn btn-gold btn-block" id="cl-visita">${U.icon('plus')} Nueva visita</button>` });
    U.$('#cl-edit', m.el).onclick = () => { m.close(); formCliente(c, alCambiar); };
    U.$('#cl-eq-add', m.el).onclick = () => { m.close(); formEquipo(c.Id, async () => { await cargarClientes(); alCambiar && alCambiar(); abrirCliente(c.Id, alCambiar); }); };
    U.$('#cl-visita', m.el).onclick = () => { m.close(); nuevaVisita({ clienteId: c.Id }); };
    U.$$('[data-eqv]', m.el).forEach((b) => b.onclick = () => { m.close(); nuevaVisita({ clienteId: c.Id, equipoId: b.dataset.eqv }); });
    try {
      const r = await API.call('tec.visitas', { clienteId: c.Id, limite: 50 });
      const box = U.$('#cl-vis', m.el);
      if (box) box.innerHTML = r.items.length ? r.items.map(filaVisita).join('') : '<p class="muted">Aún no hay visitas.</p>';
      if (box) bindFilas(box, r.items);
    } catch (e) { U.$('#cl-vis', m.el).innerHTML = `<p class="bad-t">${U.esc(e.message)}</p>`; }
  }

  function formCliente(c, alGuardar) {
    const nuevo = !c;
    c = c || { Nombre: '', WhatsApp: '', Direccion: '', Referencia: '', Notas: '', Lat: null, Lng: null };
    const geo = { lat: c.Lat, lng: c.Lng };
    const m = U.modal({ title: nuevo ? 'Nuevo cliente' : 'Editar cliente', body: `
      <form id="fc" autocomplete="off">
        <label class="field"><span>Nombre</span><input name="Nombre" value="${U.esc(c.Nombre)}" required autofocus></label>
        <label class="field"><span>WhatsApp</span><input name="WhatsApp" inputmode="tel" value="${U.esc(c.WhatsApp)}" placeholder="0991234567"></label>
        <label class="field"><span>Dirección</span><input name="Direccion" value="${U.esc(c.Direccion)}" placeholder="Barrio, calle, número"></label>
        <label class="field"><span>Referencia <em>(opcional)</em></span><input name="Referencia" value="${U.esc(c.Referencia)}" placeholder="Casa esquinera, portón negro…"></label>
        <div class="field"><span>Ubicación <em>(opcional)</em></span>
          <button type="button" class="btn btn-ghost btn-sm" id="fc-gps">${U.icon('pin')} <span id="fc-gps-t">${geo.lat != null ? 'Ubicación guardada ✓ (actualizar)' : 'Usar mi ubicación actual'}</span></button></div>
        <label class="field"><span>Notas <em>(opcional)</em></span><textarea name="Notas">${U.esc(c.Notas)}</textarea></label>
        <p class="form-error" id="fc-err" style="color:var(--bad)"></p></form>`,
      footer: `<button class="btn btn-ghost" data-close>Cancelar</button><button class="btn btn-gold" id="fc-ok">${U.icon('check')} Guardar</button>` });
    U.$('#fc-gps', m.el).onclick = () => {
      const t = U.$('#fc-gps-t', m.el);
      if (!navigator.geolocation) { t.textContent = 'Sin GPS en este navegador'; return; }
      t.textContent = 'Buscando…';
      navigator.geolocation.getCurrentPosition((p) => { geo.lat = p.coords.latitude; geo.lng = p.coords.longitude; t.textContent = `Ubicación guardada ✓ (±${Math.round(p.coords.accuracy)} m)`; },
        () => { t.textContent = 'No se pudo obtener la ubicación'; }, { enableHighAccuracy: true, timeout: 15000 });
    };
    const guardar = async (ev) => {
      ev.preventDefault();
      const fd = Object.fromEntries(new FormData(U.$('#fc', m.el)));
      const err = U.$('#fc-err', m.el);
      if (fd.WhatsApp && !U.waValido(fd.WhatsApp)) { err.textContent = 'El WhatsApp no es válido. Ej.: 0991234567'; return; }
      const restore = U.busy(U.$('#fc-ok', m.el));
      try {
        const r = await API.call('tec.cliente.save', Object.assign(fd, { Id: c.Id, Lat: geo.lat ?? '', Lng: geo.lng ?? '' }));
        m.close(); U.toast(nuevo ? 'Cliente registrado' : 'Cliente actualizado');
        await cargarClientes();
        if (alGuardar) alGuardar(r);
      } catch (x) { err.textContent = x.message; restore(); }
    };
    U.$('#fc', m.el).addEventListener('submit', guardar);
    U.$('#fc-ok', m.el).onclick = guardar;
  }

  function formEquipo(clienteId, alGuardar) {
    const cat = st.cat;
    const q = { Tipo: 'Split', BTU: '12.000' };
    const m = U.modal({ title: 'Nuevo equipo', body: `
      <div class="field"><span>Tipo de equipo</span><div class="chips wrap" id="fe-tipo">${cat.tiposEquipo.map((t) => `<button type="button" class="chip ${t === q.Tipo ? 'on' : ''}" data-v="${U.esc(t)}">${U.esc(t)}</button>`).join('')}</div></div>
      <div class="field"><span>Capacidad (BTU)</span><div class="chips wrap" id="fe-btu">${cat.btus.map((t) => `<button type="button" class="chip ${t === q.BTU ? 'on' : ''}" data-v="${U.esc(t)}">${U.esc(t)}</button>`).join('')}</div>
        <input id="fe-btu-otro" class="input hidden" placeholder="Ej.: 9.000" style="margin-top:6px"></div>
      <div class="grid2">
        <label class="field"><span>Marca</span><input id="fe-marca" placeholder="LG, Samsung, Midea…"></label>
        <label class="field"><span>Ubicación</span><input id="fe-ubic" placeholder="Sala, dormitorio…"></label></div>
      <p class="form-error" id="fe-err" style="color:var(--bad)"></p>`,
      footer: `<button class="btn btn-ghost" data-close>Cancelar</button><button class="btn btn-gold" id="fe-ok">${U.icon('check')} Guardar equipo</button>` });
    const chips = (sel, k) => U.$$(sel + ' .chip', m.el).forEach((b) => b.onclick = () => {
      q[k] = b.dataset.v; U.$$(sel + ' .chip', m.el).forEach((x) => x.classList.toggle('on', x === b));
      if (k === 'BTU') U.$('#fe-btu-otro', m.el).classList.toggle('hidden', q.BTU !== 'Otro');
    });
    chips('#fe-tipo', 'Tipo'); chips('#fe-btu', 'BTU');
    U.$('#fe-ok', m.el).onclick = async (ev) => {
      const restore = U.busy(ev.currentTarget);
      try {
        const btu = q.BTU === 'Otro' ? U.$('#fe-btu-otro', m.el).value.trim() : q.BTU;
        const r = await API.call('tec.equipo.save', { ClienteId: clienteId, Tipo: q.Tipo, BTU: btu, Marca: U.$('#fe-marca', m.el).value, Ubicacion: U.$('#fe-ubic', m.el).value });
        m.close(); U.toast('Equipo agregado');
        if (alGuardar) alGuardar(r);
      } catch (x) { U.$('#fe-err', m.el).textContent = x.message; restore(); }
    };
  }

  /* ---------------- Visitas ---------------- */

  function filaVisita(v) {
    return `<button class="nrow flat vis" data-v="${U.esc(v.Id)}">
      <span class="ic blue">${U.icon(SERV_IC[v.TipoServicio] || 'wrench')}</span>
      <span class="ninfo"><b>${U.esc(v.TipoServicio)} · ${U.esc(v.Cliente)}</b><small>${U.fechaHora(v.Fecha)}${v.Equipo ? ' · ' + U.esc(v.Equipo) : ''}</small></span>
      <span class="cstat"><b>${U.money(v.Monto)}</b><small>${U.esc(v.Metodo || '—')}</small></span></button>`;
  }
  function bindFilas(box, items) {
    U.$$('[data-v]', box).forEach((b) => b.onclick = () => verVisita(items.find((x) => x.Id === b.dataset.v)));
  }

  async function renderVisitas(el) {
    const r = await API.call('tec.visitas', { limite: 100 });
    el.innerHTML = `
      <div class="page-head"><div style="flex:1"><h1>Visitas realizadas</h1><p>${r.cantidad} visitas · ${U.money(r.total)}</p></div></div>
      <div class="card" style="padding:6px">${r.items.length ? r.items.map(filaVisita).join('') : `<div class="empty">${U.icon('receipt')}<b>Sin visitas</b>Toca “Nueva visita” para registrar tu primer servicio.</div>`}</div>`;
    bindFilas(el, r.items);
  }

  async function verVisita(v) {
    if (!v) return;
    const m = U.modal({ title: 'Servicio ' + v.Id, size: 'lg', body: '<div class="skel" style="height:200px"></div>',
      footer: `<button class="btn btn-ghost" id="vv-pdf">${U.icon('receipt')} PDF</button><a class="btn btn-wa hidden" id="vv-wa" target="_blank" rel="noopener">${U.icon('whatsapp')} Reenviar</a>` });
    try {
      v = await API.call('tec.visita.get', { id: v.Id });
      const body = U.$('.modal-body', m.el);
      body.innerHTML = `
        <div class="dgrid">
          <div><small>Cliente</small><b>${U.esc(v.Cliente)}</b></div>
          <div><small>Fecha</small><b>${U.fechaHora(v.Fecha)}</b></div>
          <div><small>Servicio</small><b>${U.esc(v.TipoServicio)}</b></div>
          <div><small>Equipo</small><b>${U.esc(v.Equipo || '—')}</b></div>
          <div><small>Total</small><b>${U.money(v.Monto)} · ${U.esc(v.Metodo || '—')}</b></div>
          <div><small>Próximo mantenimiento</small><b>${v.ProximaVisita ? U.fecha(v.ProximaVisita + 'T12:00') : '—'}</b></div>
        </div>
        ${v.Observaciones ? `<h4 class="sub-h">Observaciones</h4><p style="white-space:pre-wrap;margin-top:0">${U.esc(v.Observaciones)}</p>` : ''}
        ${v.repuestos && v.repuestos.length ? `<h4 class="sub-h">Repuestos usados</h4>${v.repuestos.map((r) => `<div class="srow"><span>${U.qty(r.Cantidad)} × ${U.esc(r.Producto)}</span><b>${U.money(r.Total)}</b></div>`).join('')}` : ''}
        ${v.FotosUrls.length ? `<h4 class="sub-h">Fotos</h4><div class="vfotos">${v.FotosUrls.map((u, i) => `<a href="${U.esc(u)}" target="_blank" rel="noopener">Foto ${i + 1}</a>`).join('')}</div>` : ''}
        ${v.FirmaUrl ? `<p><a href="${U.esc(v.FirmaUrl)}" target="_blank" rel="noopener">${U.icon('edit')} Ver firma del cliente</a></p>` : ''}`;
      const wa = U.$('#vv-wa', m.el);
      if (v.WhatsApp) { wa.href = U.waLink(v.WhatsApp, mensaje(v)); wa.classList.remove('hidden'); }
      U.$('#vv-pdf', m.el).onclick = async (ev) => {
        if (v.PdfUrl) { window.open(v.PdfUrl, '_blank', 'noopener'); return; }
        const restore = U.busy(ev.currentTarget, 'Creando PDF…');
        try { const r = await API.call('tec.visita.pdf', { id: v.Id }); v.PdfUrl = r.PdfUrl; restore(); window.open(r.PdfUrl, '_blank', 'noopener'); }
        catch (e) { restore(); U.toast(e.message, 'err'); }
      };
    } catch (e) { U.$('.modal-body', m.el).innerHTML = `<p class="bad-t">${U.esc(e.message)}</p>`; }
  }

  function mensaje(v) {
    return `Hola ${String(v.Cliente).split(' ')[0]} 👋\nGracias por confiar en *TERMOELECTRIC* ⚡\n\n🔧 Servicio: ${v.TipoServicio}` +
      (v.Equipo ? `\n❄️ Equipo: ${v.Equipo}` : '') + (v.Monto > 0 ? `\n💵 Total: ${U.money(v.Monto)}` : '') +
      (v.ProximaVisita ? `\n📅 Próximo mantenimiento: ${U.fecha(v.ProximaVisita + 'T12:00')}` : '') +
      (v.PdfUrl ? `\n\nReporte del servicio:\n${v.PdfUrl}` : '') + '\n\nCualquier consulta, estamos para servirle.';
  }

  /* ---------------- Nueva visita ---------------- */

  async function nuevaVisita(pre) {
    await catalogos();
    if (!st.clientes.length) await cargarClientes();
    const v = { clienteId: pre.clienteId || '', equipoId: pre.equipoId || '', tipoServicio: '', observaciones: '', fotos: [], repuestos: [],
      manoObra: '', metodo: 'Efectivo', intervalo: '3', proxima: '', firma: '' };
    const m = U.modal({ title: 'Nueva visita', size: 'lg', body: '<div id="nv"></div>',
      footer: `<div class="nv-total"><small>Total</small><b id="nv-total">$0,00</b></div>
        <button class="btn btn-gold btn-lg" id="nv-ok">${U.icon('check')} Guardar visita</button>` });
    const box = U.$('#nv', m.el);
    const total = () => U.round(U.num(v.manoObra) + v.repuestos.reduce((s, r) => s + U.num(r.cantidad) * U.num(r.precio), 0), 2);
    const pintarTotal = () => { U.$('#nv-total', m.el).textContent = U.money(total()); };

    const pintar = () => {
      const c = st.clientes.find((x) => x.Id === v.clienteId);
      box.innerHTML = `
        <div class="nv-sec"><h4>1 · Cliente y equipo</h4>
          <div class="nv-row"><select class="input" id="nv-cli"><option value="">Elige el cliente…</option>${st.clientes.slice().sort((a, b) => a.Nombre.localeCompare(b.Nombre, 'es'))
            .map((x) => `<option value="${U.esc(x.Id)}" ${x.Id === v.clienteId ? 'selected' : ''}>${U.esc(x.Nombre)}</option>`).join('')}</select>
            <button type="button" class="btn btn-ghost" id="nv-cli-new" title="Nuevo cliente">${U.icon('plus')}</button></div>
          ${c ? `<div class="chips wrap" id="nv-eq">${c.equipos.map((q) => `<button type="button" class="chip ${q.Id === v.equipoId ? 'on' : ''}" data-v="${U.esc(q.Id)}">${U.icon('snow')} ${U.esc(q.Tipo)}${q.BTU ? ' ' + U.esc(q.BTU) : ''}${q.Ubicacion ? ' · ' + U.esc(q.Ubicacion) : ''}</button>`).join('')}
            <button type="button" class="chip" id="nv-eq-new">${U.icon('plus')} Equipo</button></div>` : ''}
        </div>
        <div class="nv-sec"><h4>2 · Tipo de servicio</h4>
          <div class="svc" id="nv-svc">${st.cat.tiposServicio.map((t) => `<button type="button" class="${t === v.tipoServicio ? 'on' : ''}" data-v="${U.esc(t)}">${U.icon(SERV_IC[t] || 'wrench')}<span>${U.esc(t)}</span></button>`).join('')}</div>
        </div>
        <div class="nv-sec"><h4>3 · Observaciones y fotos</h4>
          <textarea class="input" id="nv-obs" rows="3" placeholder="Diagnóstico, trabajo realizado, estado del equipo…">${U.esc(v.observaciones)}</textarea>
          <div class="nv-fotos" id="nv-fotos">${v.fotos.map((f, i) => `<span class="nv-foto"><img src="${f}" alt=""><button type="button" data-del="${i}" aria-label="Quitar foto">×</button></span>`).join('')}
            ${v.fotos.length < 6 ? `<label class="nv-foto add">${U.icon('camera')}<small>Foto</small><input type="file" accept="image/*" multiple id="nv-file" hidden></label>` : ''}</div>
        </div>
        <div class="nv-sec"><h4>4 · Repuestos usados <em>(se descuentan del inventario)</em></h4>
          <div id="nv-reps">${v.repuestos.map((r, i) => `
            <div class="nv-rep"><span class="ninfo"><b>${U.esc(r.nombre)}</b><small>${U.esc(r.codigo)} · stock ${U.qtyU(r.stock, r.unidad)}</small></span>
              <input class="input" inputmode="decimal" data-rc="${i}" value="${U.esc(r.cantidad)}" aria-label="Cantidad">
              <div class="prefix"><i>$</i><input inputmode="decimal" data-rp="${i}" value="${U.esc(r.precio)}" aria-label="Precio"></div>
              <button type="button" class="icon-btn" data-rd="${i}" aria-label="Quitar">${U.icon('trash')}</button></div>`).join('')}</div>
          <div class="search" style="margin-top:6px">${U.icon('search')}<input id="nv-rq" placeholder="Buscar repuesto: capacitor, gas r410…" autocomplete="off"></div>
          <div class="sugs" id="nv-sugs"></div>
        </div>
        <div class="nv-sec"><h4>5 · Cobro</h4>
          <div class="grid2">
            <label class="field"><span>Mano de obra</span><div class="prefix"><i>$</i><input id="nv-mo" inputmode="decimal" placeholder="0,00" value="${U.esc(v.manoObra)}"></div></label>
            <div class="field"><span>Método de pago</span><div class="seg" id="nv-met" style="margin:0">${st.cat.metodos.map((x) => `<button type="button" data-v="${x}" class="${x === v.metodo ? 'on' : ''}">${x}</button>`).join('')}</div></div>
          </div>
          <div class="muted" id="nv-desg" style="font-size:13px"></div>
        </div>
        <div class="nv-sec"><h4>6 · Próximo mantenimiento</h4>
          <div class="chips wrap" id="nv-int">${[['0', 'No agendar'], ['3', '3 meses'], ['4', '4 meses'], ['5', '5 meses'], ['10', '10 meses'], ['otro', 'Otra fecha']]
            .map(([k, t]) => `<button type="button" class="chip ${k === v.intervalo ? 'on' : ''}" data-v="${k}">${t}</button>`).join('')}</div>
          <input type="date" class="input ${v.intervalo === 'otro' ? '' : 'hidden'}" id="nv-prox" min="${hoyIso()}" value="${U.esc(v.proxima)}" style="margin-top:8px;max-width:220px">
          <div class="muted" id="nv-prox-t" style="font-size:13px;margin-top:6px"></div>
        </div>
        <div class="nv-sec"><h4>7 · Firma del cliente</h4>
          <div class="firma"><canvas id="nv-firma"></canvas><span class="firma-hint" id="nv-firma-h">Firme aquí con el dedo</span>
            <button type="button" class="btn btn-sm btn-ghost firma-clear" id="nv-firma-x">Borrar</button></div>
        </div>
        <p class="form-error" id="nv-err" style="color:var(--bad)"></p>`;
      bind();
    };

    const bind = () => {
      U.$('#nv-cli', box).onchange = (e) => { v.clienteId = e.target.value; const c = st.clientes.find((x) => x.Id === v.clienteId); v.equipoId = c && c.equipos.length === 1 ? c.equipos[0].Id : ''; guardarTextos(); pintar(); };
      U.$('#nv-cli-new', box).onclick = () => formCliente(null, (r) => { v.clienteId = r.Id; v.equipoId = ''; guardarTextos(); pintar(); });
      U.$$('#nv-eq .chip[data-v]', box).forEach((b) => b.onclick = () => { v.equipoId = v.equipoId === b.dataset.v ? '' : b.dataset.v; U.$$('#nv-eq .chip[data-v]', box).forEach((x) => x.classList.toggle('on', x.dataset.v === v.equipoId)); });
      const eqNew = U.$('#nv-eq-new', box);
      if (eqNew) eqNew.onclick = () => formEquipo(v.clienteId, async (q) => { await cargarClientes(); v.equipoId = q.Id; guardarTextos(); pintar(); });
      U.$$('#nv-svc button', box).forEach((b) => b.onclick = () => { v.tipoServicio = b.dataset.v; U.$$('#nv-svc button', box).forEach((x) => x.classList.toggle('on', x === b)); });
      U.$('#nv-obs', box).oninput = (e) => { v.observaciones = e.target.value; };
      const file = U.$('#nv-file', box);
      if (file) file.onchange = async () => {
        guardarTextos();
        for (const f of Array.from(file.files).slice(0, 6 - v.fotos.length)) {
          try { v.fotos.push(await U.comprimirImagen(f, 1000, 0.72)); } catch (e) { U.toast('No se pudo leer una foto', 'warn'); }
        }
        pintar();
      };
      U.$$('[data-del]', box).forEach((b) => b.onclick = () => { guardarTextos(); v.fotos.splice(Number(b.dataset.del), 1); pintar(); });
      // Repuestos
      U.$$('[data-rc]', box).forEach((i) => i.oninput = () => { v.repuestos[i.dataset.rc].cantidad = i.value; pintarTotal(); desglose(); });
      U.$$('[data-rp]', box).forEach((i) => i.oninput = () => { v.repuestos[i.dataset.rp].precio = i.value; pintarTotal(); desglose(); });
      U.$$('[data-rd]', box).forEach((b) => b.onclick = () => { guardarTextos(); v.repuestos.splice(Number(b.dataset.rd), 1); pintar(); });
      const rq = U.$('#nv-rq', box);
      rq.addEventListener('input', U.debounce(async () => {
        const sugs = U.$('#nv-sugs', box);
        const toks = U.norm(rq.value).split(/\s+/).filter(Boolean);
        if (!toks.length) { sugs.innerHTML = ''; return; }
        if (!st.productos) { sugs.innerHTML = '<div class="muted" style="padding:6px">Cargando inventario…</div>'; st.productos = await API.call('productos.list'); }
        const res = st.productos.filter((p) => toks.every((t) => U.norm([p.Codigo, p.Nombre, p.Marca, p.Categoria].join(' ')).includes(t))).slice(0, 6);
        sugs.innerHTML = res.length ? res.map((p) => `<button type="button" class="sug" data-p="${U.esc(p.Codigo)}" ${p.Stock <= 0 ? 'disabled' : ''}>
          <span class="ninfo"><b>${U.esc(p.Nombre)}</b><small>${U.esc(p.Codigo)} · stock ${U.qtyU(p.Stock, p.Unidad)}</small></span><b>${U.money(p.Precio)}</b></button>`).join('')
          : '<div class="muted" style="padding:6px">Sin resultados</div>';
        U.$$('[data-p]', sugs).forEach((b) => b.onclick = () => {
          const p = st.productos.find((x) => x.Codigo === b.dataset.p);
          guardarTextos();
          const ya = v.repuestos.find((r) => r.codigo === p.Codigo);
          if (ya) ya.cantidad = U.round(U.num(ya.cantidad) + 1, 3);
          else v.repuestos.push({ codigo: p.Codigo, nombre: p.Nombre, unidad: p.Unidad, stock: p.Stock, cantidad: 1, precio: U.moneyInput(p.Precio) });
          pintar();
        });
      }, 120));
      // Cobro
      U.$('#nv-mo', box).oninput = (e) => { v.manoObra = e.target.value; pintarTotal(); desglose(); };
      U.$$('#nv-met button', box).forEach((b) => b.onclick = () => { v.metodo = b.dataset.v; U.$$('#nv-met button', box).forEach((x) => x.classList.toggle('on', x === b)); });
      // Próximo mantenimiento
      U.$$('#nv-int .chip', box).forEach((b) => b.onclick = () => {
        v.intervalo = b.dataset.v; U.$$('#nv-int .chip', box).forEach((x) => x.classList.toggle('on', x === b));
        U.$('#nv-prox', box).classList.toggle('hidden', v.intervalo !== 'otro'); proxTexto();
      });
      U.$('#nv-prox', box).onchange = (e) => { v.proxima = e.target.value; proxTexto(); };
      firma();
      pintarTotal(); desglose(); proxTexto();
    };

    const guardarTextos = () => {
      const o = U.$('#nv-obs', box); if (o) v.observaciones = o.value;
      const mo = U.$('#nv-mo', box); if (mo) v.manoObra = mo.value;
      const c = U.$('#nv-firma', box); if (c && c.dataset.firmado) v.firma = c.toDataURL('image/png');
    };
    const desglose = () => {
      const rep = U.round(v.repuestos.reduce((s, r) => s + U.num(r.cantidad) * U.num(r.precio), 0), 2);
      U.$('#nv-desg', box).textContent = rep ? `Mano de obra ${U.money(U.num(v.manoObra))} + repuestos ${U.money(rep)} = ${U.money(total())}` : '';
    };
    const proxTexto = () => {
      let f = '';
      if (v.intervalo === 'otro') f = v.proxima;
      else if (Number(v.intervalo) > 0) { const d = new Date(); d.setMonth(d.getMonth() + Number(v.intervalo)); f = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }
      U.$('#nv-prox-t', box).textContent = f ? '📅 Se agendará para el ' + fechaLarga(f) + ' de ' + f.slice(0, 4) : (v.intervalo === '0' ? 'No se agendará un próximo mantenimiento.' : '');
    };

    /* Firma en canvas (dedo o mouse) */
    const firma = () => {
      const c = U.$('#nv-firma', box), hint = U.$('#nv-firma-h', box);
      const ratio = window.devicePixelRatio || 1;
      const w = c.clientWidth || 300, h = 170;
      c.width = w * ratio; c.height = h * ratio; c.style.height = h + 'px';
      const ctx = c.getContext('2d');
      ctx.scale(ratio, ratio); ctx.lineWidth = 2.4; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.strokeStyle = '#0b0d12';
      if (v.firma) { const img = new Image(); img.onload = () => ctx.drawImage(img, 0, 0, w, h); img.src = v.firma; c.dataset.firmado = '1'; hint.classList.add('hidden'); }
      let dib = false, last = null;
      const pos = (e) => { const r = c.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
      c.onpointerdown = (e) => { dib = true; last = pos(e); c.setPointerCapture(e.pointerId); hint.classList.add('hidden'); ctx.beginPath(); ctx.arc(last.x, last.y, 1.1, 0, 7); ctx.fill(); };
      c.onpointermove = (e) => { if (!dib) return; const p = pos(e); ctx.beginPath(); ctx.moveTo(last.x, last.y); ctx.lineTo(p.x, p.y); ctx.stroke(); last = p; c.dataset.firmado = '1'; };
      c.onpointerup = c.onpointercancel = () => { if (dib) { dib = false; v.firma = c.toDataURL('image/png'); } };
      U.$('#nv-firma-x', box).onclick = () => { ctx.clearRect(0, 0, w, h); delete c.dataset.firmado; v.firma = ''; hint.classList.remove('hidden'); };
    };

    pintar();

    U.$('#nv-ok', m.el).onclick = async (ev) => {
      guardarTextos();
      const err = U.$('#nv-err', box);
      err.textContent = '';
      const falta = !v.clienteId ? 'Elige el cliente.' : !v.tipoServicio ? 'Elige el tipo de servicio.'
        : v.repuestos.some((r) => !(U.num(r.cantidad) > 0)) ? 'Revisa las cantidades de los repuestos.'
        : v.intervalo === 'otro' && !v.proxima ? 'Elige la fecha del próximo mantenimiento.'
        : !v.firma ? 'Falta la firma del cliente.' : '';
      if (falta) { err.textContent = falta; err.scrollIntoView({ behavior: 'smooth', block: 'center' }); return; }
      const btn = ev.currentTarget;
      const restore = U.busy(btn, 'Guardando y creando PDF…');
      try {
        const r = await API.call('tec.visita.crear', {
          clienteId: v.clienteId, equipoId: v.equipoId, tipoServicio: v.tipoServicio, observaciones: v.observaciones,
          fotos: v.fotos, firma: v.firma, manoObra: U.num(v.manoObra), metodo: v.metodo, intervalo: v.intervalo, proxima: v.proxima,
          repuestos: v.repuestos.map((x) => ({ codigo: x.codigo, cantidad: U.num(x.cantidad), precio: U.num(x.precio) }))
        });
        st.productos = null;
        m.onClose = null; m.close();
        exito(r);
      } catch (e) { restore(); err.textContent = e.message; }
    };
  }

  function exito(r) {
    const v = r.visita;
    const m = U.modal({ title: 'Visita guardada', body: `
      <div class="exito"><div class="exito-ic">${U.icon('check')}</div>
        <h3 style="margin:6px 0 2px">Servicio ${U.esc(v.Id)}</h3>
        <p class="muted" style="margin:0 0 10px">${U.esc(v.TipoServicio)} · ${U.esc(v.Cliente)}</p>
        <div class="cobro-total"><small>Total</small><b>${U.money(v.Monto)}</b><span>${U.esc(v.Metodo || 'Sin cobro')}${v.ProximaVisita ? ' · próximo mantenimiento ' + U.fecha(v.ProximaVisita + 'T12:00') : ''}</span></div>
        ${r.aviso ? `<p class="bad-t" style="font-size:13px">${U.esc(r.aviso)}</p>` : ''}
        ${(r.alertas || []).length ? `<p class="muted" style="font-size:13px">${U.icon('alert')} ${r.alertas.length} repuesto(s) llegaron al stock mínimo.</p>` : ''}
      </div>`,
      footer: `${v.PdfUrl ? `<a class="btn btn-ghost" href="${U.esc(v.PdfUrl)}" target="_blank" rel="noopener">${U.icon('receipt')} Ver PDF</a>` : ''}
        ${v.WhatsApp ? `<a class="btn btn-wa" href="${U.esc(U.waLink(v.WhatsApp, r.mensaje))}" target="_blank" rel="noopener">${U.icon('whatsapp')} Enviar por WhatsApp</a>` : '<button class="btn btn-primary" data-close>Listo</button>'}` });
    m.onClose = () => App.route();
    if (v.WhatsApp) {
      // Abre WhatsApp del cliente con el link del PDF
      const a = U.$('.btn-wa', m.el);
      a.addEventListener('click', () => setTimeout(() => m.close(), 400));
    }
    if (window.App && App.loadBell) App.loadBell();
  }

  App.register('tecnico', { render });
})();
