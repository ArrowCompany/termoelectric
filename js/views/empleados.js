/**
 * Empleados (vista del dueño) — tabla semanal (horas, extra, atrasos), rol de pago en PDF,
 * revisión de marcas (foto, hora, distancia, nota → Aprobar / Rechazar) y ficha de empleados.
 */
(function () {
  const st = { semana: '', marcasEstado: 'Pendiente' };
  const thumb = (id, sz = 400) => id ? `https://drive.google.com/thumbnail?id=${encodeURIComponent(id)}&sz=w${sz}` : '';
  const hoyIso = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  const sumarDias = (iso, n) => { const [y, m, d] = iso.split('-').map(Number); const x = new Date(y, m - 1, d + n, 12); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`; };
  const fCorta = (iso) => { const [y, m, d] = String(iso).slice(0, 10).split('-'); return `${d}/${m}`; };
  const horasTxt = (h) => { if (!h) return '—'; const m = Math.round(h * 60); return Math.floor(m / 60) + ':' + String(m % 60).padStart(2, '0') + ' h'; };
  const distTxt = (m) => m == null ? 'sin GPS' : m >= 1000 ? U.qty(U.round(m / 1000, 1)) + ' km' : m + ' m';

  async function render(el, params) {
    const tab = ['marcas', 'lista', 'avisos'].includes(params && params.tab) ? params.tab : 'semana';
    el.innerHTML = `
      <div class="tabs">
        <a href="#/empleados" class="${tab === 'semana' ? 'on' : ''}">${U.icon('clock')} Semana</a>
        <a href="#/empleados?tab=marcas" class="${tab === 'marcas' ? 'on' : ''}">${U.icon('camera')} Marcas<span id="em-pend"></span></a>
        <a href="#/empleados?tab=avisos" class="${tab === 'avisos' ? 'on' : ''}">${U.icon('bell')} Avisos<span id="em-av"></span></a>
        <a href="#/empleados?tab=lista" class="${tab === 'lista' ? 'on' : ''}">${U.icon('users')} Empleados</a>
      </div>
      <div id="em-body"><div class="skel" style="height:320px"></div></div>`;
    const body = U.$('#em-body', el);
    if (tab === 'marcas') return renderMarcas(body);
    if (tab === 'lista') return renderLista(body);
    if (tab === 'avisos') return renderAvisos(body);
    return renderSemana(body);
  }

  function pintarAvisos(n) {
    const b = U.$('#em-av');
    if (b) b.innerHTML = n ? ` <span class="badge plain agotado" style="padding:1px 7px">${n}</span>` : '';
  }

  function pintarPendientes(n) {
    const b = U.$('#em-pend');
    if (b) b.innerHTML = n ? ` <span class="badge plain agotado" style="padding:1px 7px">${n}</span>` : '';
  }

  /* ---------------- Semana ---------------- */

  async function renderSemana(el) {
    if (!st.semana) st.semana = hoyIso();
    const r = await API.call('empleados.semana', { inicio: st.semana });
    st.semana = r.inicio;
    st.empleados = r.empleados.map((s) => s.empleado);
    pintarAvisos(r.pendientesAvisos);
    API.call('marcas.list', { estado: 'Pendiente', limite: 1 }).then((x) => pintarPendientes(x.pendientes)).catch(() => {});
    const esActual = r.inicio === sumarDias(hoyIso(), -((new Date().getDay() + 6) % 7));
    el.innerHTML = `
      <div class="page-head">
        <div style="flex:1;min-width:200px"><h1>Semana ${fCorta(r.inicio)} al ${fCorta(r.fin)}</h1>
          <p>${r.empleados.length} empleados · total a pagar <b>${U.money(r.totalPagar)}</b></p></div>
        <div class="seg mini sem-nav">
          <button type="button" id="sem-prev" aria-label="Semana anterior">‹</button>
          <button type="button" id="sem-hoy" class="${esActual ? 'on' : ''}">Esta semana</button>
          <button type="button" id="sem-next" aria-label="Semana siguiente">›</button>
        </div>
      </div>
      ${r.pendientesAvisos ? `<a class="card aviso-banner" href="#/empleados?tab=avisos">${U.icon('bell')}<span><b>${r.pendientesAvisos} ${r.pendientesAvisos === 1 ? 'aviso' : 'avisos'} de empleados por revisar</b><small>Atrasos o faltas avisados desde la página de marcar</small></span><b class="arr">›</b></a>` : ''}
      <div class="sem-tools"><button class="btn btn-ghost btn-sm" id="sem-dia">${U.icon('clock')} Día especial para todos (lluvia, feriado…)</button></div>
      ${r.empleados.length ? '' : `<div class="card empty">${U.icon('users')}<b>Sin empleados</b>Agrega tu primer empleado en la pestaña Empleados.
        <p><a class="btn btn-gold" href="#/empleados?tab=lista">${U.icon('plus')} Agregar empleado</a></p></div>`}
      <div class="emp-weeks">${r.empleados.map(tarjetaSemana).join('')}</div>
      <p class="muted" style="font-size:12.5px">${U.icon('info')} En <span class="late-chip">amarillo</span> las llegadas tarde (más de ${r.tolerancia} min de tolerancia: se descuenta ese tiempo al valor de su hora). En <b class="bad-t">rojo</b> las faltas. <b>Toca un día</b> para justificar un atraso, cambiar la hora de entrada o dar permiso. Horas extra = todo lo que pase de la hora de salida.</p>`;
    U.$('#sem-prev', el).onclick = () => { st.semana = sumarDias(r.inicio, -7); renderSemana(el); };
    U.$('#sem-next', el).onclick = () => { st.semana = sumarDias(r.inicio, 7); renderSemana(el); };
    U.$('#sem-hoy', el).onclick = () => { st.semana = hoyIso(); renderSemana(el); };
    U.$$('[data-rol]', el).forEach((b) => b.onclick = () => generarRol(b, r.empleados.find((s) => s.empleado.Id === b.dataset.rol), el));
    U.$('#sem-dia', el).onclick = () => formExcepcion({ empleadoId: '*', fecha: hoyIso() }, () => renderSemana(el));
    U.$$('tr[data-dia]', el).forEach((tr) => tr.onclick = () => {
      const s = r.empleados.find((x) => x.empleado.Id === tr.dataset.emp);
      const d = s.dias.find((x) => x.dia === tr.dataset.dia);
      formExcepcion({ empleadoId: s.empleado.Id, nombre: s.empleado.Nombre, fecha: d.dia, dia: d }, () => renderSemana(el));
    });
  }

  const TIPOS_EX = [['Justificado', 'Justificar atraso', 'No se descuenta el atraso de ese día'],
    ['Horario', 'Cambiar hora de entrada', 'Ese día se entra a otra hora (ej. lluvia: 09:00)'],
    ['Permiso', 'Permiso / falta justificada', 'No viene ese día; eliges si se paga']];

  /** Crear o cambiar la excepción de un día (de un empleado o de todos). */
  function formExcepcion(o, alGuardar) {
    const ex = o.dia && o.dia.excepcion && !o.dia.excepcion.todos ? o.dia.excepcion : null;
    const v = { tipo: ex ? ex.tipo : (o.dia && !o.dia.entrada ? 'Permiso' : o.empleadoId === '*' ? 'Horario' : 'Justificado'),
      hora: ex && ex.hora ? ex.hora : '09:00', pagado: ex ? ex.pagado : false, motivo: ex ? ex.motivo : '', fecha: o.fecha, empleadoId: o.empleadoId };
    const todos = o.empleadoId === '*';
    const d = o.dia;
    const m = U.modal({ title: todos ? 'Día especial para todos' : o.nombre, body: '<div id="exf"></div>',
      footer: `${ex ? `<button class="btn btn-ghost danger-t" id="ex-del" style="margin-right:auto">${U.icon('trash')} Quitar</button>` : ''}
        <button class="btn btn-ghost" data-close>Cancelar</button><button class="btn btn-gold" id="ex-ok">${U.icon('check')} Guardar</button>` });
    const box = U.$('#exf', m.el);
    const pintar = () => {
      box.innerHTML = `
        ${d ? `<div class="ex-dia"><b>${U.esc(d.nombre)} ${fCorta(d.dia)}</b>
          <span>${d.entrada ? `Entró ${d.entrada}${d.salida ? ' · salió ' + d.salida : ''}` : d.falta ? '<b class="bad-t">Falta</b>' : 'Sin marcas'}
          ${d.atrasoMin ? ` · <b class="late-chip">${d.atrasoMin} min tarde</b>` : ''}${d.descuento ? ` · descuento <b class="bad-t">${U.money(d.descuento)}</b>` : ''}</span>
          ${d.excepcion && d.excepcion.todos ? `<small>Día especial para todos: ${U.esc(d.excepcion.tipo === 'Horario' ? 'entrada ' + d.excepcion.hora : d.excepcion.tipo)} · ${U.esc(d.excepcion.motivo)}</small>` : ''}</div>`
        : `<label class="field"><span>Fecha</span><input type="date" id="ex-fecha" value="${U.esc(v.fecha)}"></label>`}
        <div class="ex-tipos">${TIPOS_EX.map(([t, l, h]) => `<button type="button" class="ex-tipo ${v.tipo === t ? 'on' : ''}" data-t="${t}"><b>${l}</b><small>${h}</small></button>`).join('')}</div>
        ${v.tipo === 'Horario' ? `<label class="field"><span>Hora de entrada de ese día</span><input type="time" id="ex-hora" value="${U.esc(v.hora)}"></label>` : ''}
        ${v.tipo === 'Permiso' ? `<div class="field"><span>¿Se paga ese día?</span><div class="seg" id="ex-pag">
          <button type="button" class="${v.pagado ? '' : 'on'}" data-p="0">No se paga</button><button type="button" class="${v.pagado ? 'on' : ''}" data-p="1">Sí se paga</button></div></div>` : ''}
        <label class="field"><span>Motivo</span><input id="ex-mot" value="${U.esc(v.motivo)}" placeholder="${todos ? 'Ej.: Lluvia fuerte, feriado…' : 'Ej.: Amaneció lloviendo, cita médica…'}"></label>
        <p class="form-error" id="ex-err" style="color:var(--bad)"></p>`;
      U.$$('.ex-tipo', box).forEach((b) => b.onclick = () => { leer(); v.tipo = b.dataset.t; pintar(); });
      U.$$('#ex-pag button', box).forEach((b) => b.onclick = () => { leer(); v.pagado = b.dataset.p === '1'; pintar(); });
    };
    const leer = () => { const f = U.$('#ex-fecha', box); if (f) v.fecha = f.value; const h = U.$('#ex-hora', box); if (h) v.hora = h.value; v.motivo = U.$('#ex-mot', box).value; };
    pintar();
    U.$('#ex-ok', m.el).onclick = async (e) => {
      leer();
      const restore = U.busy(e.currentTarget);
      try {
        await API.call('excepcion.save', { fecha: v.fecha, empleadoId: v.empleadoId, tipo: v.tipo, hora: v.hora, pagado: v.pagado, motivo: v.motivo });
        m.close(); U.toast('Guardado. Se recalculó el pago.'); alGuardar && alGuardar();
      } catch (x) { restore(); U.$('#ex-err', box).textContent = x.message; }
    };
    const del = U.$('#ex-del', m.el);
    if (del) del.onclick = async () => {
      try { await API.call('excepcion.borrar', { id: ex.id }); m.close(); U.toast('Excepción quitada'); alGuardar && alGuardar(); }
      catch (x) { U.toast(x.message, 'err'); }
    };
  }

  /* ---------------- Avisos de empleados ---------------- */

  async function renderAvisos(el) {
    const r = await API.call('excepciones.list', { desde: sumarDias(hoyIso(), -45) });
    pintarAvisos(r.pendientes);
    const pend = r.items.filter((x) => x.Estado === 'Pendiente');
    const resto = r.items.filter((x) => x.Estado !== 'Pendiente');
    const tarjeta = (x) => `<div class="card aviso ${x.Estado === 'Pendiente' ? 'pend' : ''}" data-id="${U.esc(x.Id)}">
      <div class="aviso-top"><b>${U.esc(x.Empleado)}</b>
        <span class="badge ${x.Origen === 'Empleado' ? 'blue' : 'plain'}">${x.Origen === 'Empleado' ? U.esc(x.Aviso) : 'Puesto por el dueño'}</span>
        <span class="badge ${{ Aprobada: 'ok', Rechazada: 'agotado', Pendiente: 'bajo' }[x.Estado]}">${U.esc(x.Estado)}</span></div>
      <div class="aviso-meta">${U.icon('clock')} ${U.fecha(x.Fecha + 'T12:00')} · ${U.esc(x.Tipo === 'Horario' ? 'Entrada ' + x.Hora : x.Tipo === 'Permiso' ? 'Permiso' + (x.Estado === 'Aprobada' ? (x.Pagado ? ' pagado' : ' sin pago') : '') : 'Atraso justificado')}</div>
      <div class="marca-nota">“${U.esc(x.Motivo)}”</div>
      ${x.FotoId ? `<a href="${U.esc(x.FotoUrl)}" target="_blank" rel="noopener"><img class="aviso-foto" src="${U.esc(thumb(x.FotoId))}" alt="Foto del aviso" loading="lazy"></a>` : ''}
      ${x.Estado === 'Pendiente' ? `<div class="marca-act">
        ${x.Tipo === 'Permiso' ? `<button class="btn btn-sm btn-primary" data-ap="1">${U.icon('check')} Aprobar pagado</button>
          <button class="btn btn-sm btn-ghost" data-ap="0">${U.icon('check')} Aprobar sin pago</button>`
          : `<button class="btn btn-sm btn-primary" data-ap="0">${U.icon('check')} Aprobar (sin descuento)</button>`}
        <button class="btn btn-sm btn-ghost danger-t" data-rech>${U.icon('close')} Rechazar</button></div>`
        : x.RevisadoPor ? `<small class="muted">Revisado por ${U.esc(x.RevisadoPor)}</small>` : ''}
    </div>`;
    el.innerHTML = `
      <div class="page-head"><div style="flex:1"><h1>Avisos y excepciones</h1>
        <p>Los empleados avisan desde la página de marcar (“Avisar atraso o falta”). Tú decides si se aprueba.</p></div></div>
      <h3 class="card-title">${U.icon('bell')} Por revisar (${pend.length})</h3>
      <div class="avisos">${pend.length ? pend.map(tarjeta).join('') : `<div class="card empty">${U.icon('check')}<b>Nada por revisar</b>Cuando un empleado avise un atraso o una falta aparecerá aquí.</div>`}</div>
      ${resto.length ? `<h3 class="card-title" style="margin-top:18px">${U.icon('clock')} Últimos 45 días</h3><div class="avisos">${resto.map(tarjeta).join('')}</div>` : ''}`;
    U.$$('[data-ap],[data-rech]', el).forEach((b) => b.onclick = async () => {
      const id = b.closest('.aviso').dataset.id;
      const restore = U.busy(b, '…');
      try {
        await API.call('excepcion.revisar', { id, estado: b.hasAttribute('data-rech') ? 'Rechazada' : 'Aprobada', pagado: b.dataset.ap === '1' });
        U.toast(b.hasAttribute('data-rech') ? 'Aviso rechazado' : 'Aviso aprobado'); renderAvisos(el);
      } catch (x) { restore(); U.toast(x.message, 'err'); }
    });
  }

  function tarjetaSemana(s) {
    const e = s.empleado;
    const filas = s.dias.map((d) => {
      const vacio = !d.entrada && !d.salida && !d.falta && !d.excepcion;
      const ex = d.excepcion;
      const exTxt = ex ? (ex.tipo === 'Horario' ? 'Entrada ' + ex.hora : ex.tipo === 'Permiso' ? (ex.pagado ? 'Permiso pagado' : 'Permiso sin pago') : 'Justificado') : '';
      return `<tr class="${vacio ? 'dim' : ''} ${d.falta ? 'falta' : ''}" data-dia="${d.dia}" data-emp="${U.esc(e.Id)}" title="Toca para justificar o dar permiso">
        <td><b>${d.nombre.slice(0, 3)}</b> <small>${fCorta(d.dia)}</small>${ex ? `<span class="ex-tag" title="${U.esc(ex.motivo)}">${U.esc(exTxt)}</span>` : ''}</td>
        <td class="${d.atrasoMin ? 'late' : ''}">${d.entrada || (d.falta ? '<b class="bad-t">Falta</b>' : '—')}${d.atrasoMin ? `<small> +${d.atrasoMin} min</small>` : ''}${d.descuento ? `<small class="bad-t"> −${U.money(d.descuento)}</small>` : ''}</td>
        <td>${d.salida || (d.sinSalida ? '<span class="bad-t">sin salida</span>' : '—')}</td>
        <td class="num">${horasTxt(d.horas)}</td>
        <td class="num ${d.extra ? 'ok-t' : ''}">${horasTxt(d.extra)}</td>
      </tr>`;
    }).join('');
    return `<div class="card emp-week">
      <div class="emp-head"><span class="avatar">${U.esc(U.iniciales(e.Nombre))}</span>
        <div class="ninfo" style="flex:1"><b>${U.esc(e.Nombre)}</b><small>${U.esc(e.Cargo || 'Empleado')} · ${U.esc(e.HoraEntrada)} a ${U.esc(e.HoraSalida)}</small></div>
        ${s.atrasos ? `<span class="badge bajo">${s.atrasos} ${s.atrasos === 1 ? 'atraso' : 'atrasos'}</span>` : ''}
        ${s.faltas ? `<span class="badge agotado">${s.faltas} ${s.faltas === 1 ? 'falta' : 'faltas'}</span>` : ''}
      </div>
      <div class="table-wrap"><table class="wk">
        <thead><tr><th>Día</th><th>Entrada</th><th>Salida</th><th class="num">Horas</th><th class="num">Extra</th></tr></thead>
        <tbody>${filas}</tbody>
        <tfoot><tr><td colspan="3">Total semana</td><td class="num">${horasTxt(s.horasTrabajadas)}</td><td class="num">${horasTxt(s.horasExtra)}</td></tr></tfoot>
      </table></div>
      <div class="pay">
        <div class="pay-calc">${U.money(s.sueldo)} + ${U.qty(s.horasExtra)} h × ${U.money(s.valorHora)}${s.descuentos ? ` <span class="bad-t">− ${U.money(s.descuentos)}</span>` : ''} = <b>${U.money(s.total)}</b>
          ${s.descuentos ? `<small>Descuentos: ${s.minDescontados ? `${s.minDescontados} min tarde (${U.money(s.descAtrasos)})` : ''}${s.minDescontados && s.descFaltas ? ' · ' : ''}${s.descFaltas ? `faltas/permisos sin pago ${U.money(s.descFaltas)}` : ''}</small>` : ''}</div>
        <div class="pay-act">
          ${s.rol ? `<a class="btn btn-sm btn-ghost" href="${U.esc(s.rol.PdfUrl)}" target="_blank" rel="noopener">${U.icon('receipt')} Ver rol</a>` : ''}
          <button class="btn btn-sm btn-gold" data-rol="${U.esc(e.Id)}">${U.icon('receipt')} ${s.rol ? 'Regenerar' : 'Rol de pago'}</button>
        </div>
      </div>
      ${s.sinSalida ? `<div class="muted" style="font-size:12.5px;margin-top:6px">${U.icon('alert')} ${s.sinSalida} día(s) sin marca de salida: esas horas no se cuentan.</div>` : ''}
    </div>`;
  }

  async function generarRol(btn, s, el) {
    const ok = await U.confirm(`Se generará el rol de pago de ${s.empleado.Nombre} por ${U.money(s.total)}${s.descuentos ? ` (con ${U.money(s.descuentos)} de descuentos)` : ''} y se registrará como gasto del local (categoría Empleados). ¿Continuar?`,
      { titulo: 'Rol de pago', ok: 'Generar PDF' });
    if (!ok) return;
    const restore = U.busy(btn, 'Generando…');
    try {
      const r = await API.call('roles.generar', { empleadoId: s.empleado.Id, inicio: st.semana });
      restore();
      const m = U.modal({ title: 'Rol de pago listo',
        body: `<div class="exito"><div class="exito-ic">${U.icon('check')}</div>
          <h3 style="margin:6px 0 2px">${U.esc(s.empleado.Nombre)}</h3>
          <p class="muted" style="margin:0 0 10px">Semana ${U.fecha(r.semana.inicio + 'T12:00')} al ${U.fecha(r.semana.fin + 'T12:00')}</p>
          <div class="cobro-total"><small>Total a pagar</small><b>${U.money(r.rol.Total)}</b></div></div>`,
        footer: `<a class="btn btn-ghost" href="${U.esc(r.rol.PdfUrl)}" target="_blank" rel="noopener">${U.icon('receipt')} Ver PDF</a>
          ${r.whatsapp ? `<a class="btn btn-wa" href="${U.esc(U.waLink(r.whatsapp, r.mensaje))}" target="_blank" rel="noopener">${U.icon('whatsapp')} Enviar por WhatsApp</a>`
            : '<span class="muted" style="font-size:13px">El empleado no tiene WhatsApp registrado.</span>'}` });
      m.onClose = () => renderSemana(el);
    } catch (e) { restore(); U.toast(e.message, 'err', 5000); }
  }

  /* ---------------- Marcas ---------------- */

  async function renderMarcas(el) {
    const desde = sumarDias(hoyIso(), -30);
    const r = await API.call('marcas.list', { desde, estado: st.marcasEstado === 'Todas' ? '' : st.marcasEstado });
    pintarPendientes(r.pendientes);
    el.innerHTML = `
      <div class="page-head"><div style="flex:1"><h1>Revisión de marcas</h1>
        <p>Últimos 30 días · en <b class="bad-t">rojo</b> las marcas a más de ${r.radioM} m del local</p></div>
        <a class="btn btn-ghost btn-sm" href="empleados/" target="_blank" rel="noopener">${U.icon('clock')} Abrir página de marcar</a></div>
      <div class="chips">${['Pendiente', 'Aprobada', 'Rechazada', 'Todas'].map((x) =>
        `<button class="chip ${st.marcasEstado === x ? 'on' : ''}" data-e="${x}">${x === 'Pendiente' ? `Pendientes (${r.pendientes})` : x === 'Todas' ? 'Todas' : x + 's'}</button>`).join('')}</div>
      <div class="marcas">${r.items.length ? r.items.map(tarjetaMarca).join('')
        : `<div class="card empty">${U.icon('check')}<b>Nada por revisar</b>${st.marcasEstado === 'Pendiente' ? 'Todas las marcas están revisadas.' : 'No hay marcas en este filtro.'}</div>`}</div>`;
    U.$$('[data-e]', el).forEach((b) => b.onclick = () => { st.marcasEstado = b.dataset.e; renderMarcas(el); });
    U.$$('[data-rev]', el).forEach((b) => b.onclick = async () => {
      const card = b.closest('.marca');
      const restore = U.busy(b, '…');
      try {
        const m = await API.call('marcas.revisar', { id: card.dataset.id, estado: b.dataset.rev });
        U.toast(m.Estado === 'Aprobada' ? 'Marca aprobada' : m.Estado === 'Rechazada' ? 'Marca rechazada' : 'Marca pendiente');
        if (st.marcasEstado === 'Pendiente') { card.remove(); r.pendientes--; pintarPendientes(r.pendientes);
          const chip = U.$('[data-e="Pendiente"]', el); if (chip) chip.textContent = `Pendientes (${r.pendientes})`;
          if (!U.$('.marca', el)) renderMarcas(el);
        } else renderMarcas(el);
      } catch (e) { restore(); U.toast(e.message, 'err'); }
    });
    U.$$('.marca-foto[data-full]', el).forEach((a) => a.onclick = (ev) => { ev.preventDefault(); verFoto(a.dataset.full, a.dataset.t); });
  }

  function tarjetaMarca(m) {
    const estado = { Aprobada: 'ok', Rechazada: 'agotado', Pendiente: 'bajo' }[m.Estado] || 'plain';
    const mapa = m.Lat != null ? `https://www.google.com/maps?q=${m.Lat},${m.Lng}` : '';
    return `<div class="card marca ${m.Lejos ? 'lejos' : ''}" data-id="${U.esc(m.Id)}">
      ${m.FotoId ? `<a class="marca-foto" href="${U.esc(m.FotoUrl)}" data-full="${U.esc(thumb(m.FotoId, 1000))}" data-t="${U.esc(m.Empleado + ' · ' + m.Tipo)}"><img src="${U.esc(thumb(m.FotoId))}" alt="Foto de ${U.esc(m.Empleado)}" loading="lazy"></a>`
        : `<span class="marca-foto none">${U.icon('camera')}</span>`}
      <div class="marca-info">
        <div class="marca-top"><b>${U.esc(m.Empleado)}</b><span class="badge ${m.Tipo === 'Entrada' ? 'blue' : 'plain'}">${U.esc(m.Tipo)}</span><span class="badge ${estado}">${U.esc(m.Estado)}</span></div>
        <div class="marca-meta"><b>${U.hora(m.Fecha)}</b> · ${U.fecha(m.Fecha)} ·
          <span class="${m.Lejos ? 'bad-t' : 'ok-t'}">${U.icon('pin')} ${distTxt(m.DistanciaM)}${m.Lejos && m.DistanciaM != null ? ' del local' : ''}</span>
          ${mapa ? ` · <a href="${mapa}" target="_blank" rel="noopener">mapa</a>` : ''}</div>
        ${m.Nota ? `<div class="marca-nota">“${U.esc(m.Nota)}”</div>` : ''}
        ${m.RevisadoPor && m.Estado !== 'Pendiente' ? `<small class="muted">Revisado por ${U.esc(m.RevisadoPor)}</small>` : ''}
        <div class="marca-act">
          ${m.Estado !== 'Aprobada' ? `<button class="btn btn-sm btn-primary" data-rev="Aprobada">${U.icon('check')} Aprobar</button>` : ''}
          ${m.Estado !== 'Rechazada' ? `<button class="btn btn-sm btn-ghost danger-t" data-rev="Rechazada">${U.icon('close')} Rechazar</button>` : ''}
        </div>
      </div></div>`;
  }

  function verFoto(src, titulo) {
    U.modal({ title: titulo, size: 'lg', body: `<img src="${U.esc(src)}" alt="" style="width:100%;border-radius:12px;display:block">` });
  }

  /* ---------------- Lista de empleados ---------------- */

  async function renderLista(el) {
    const lista = await API.call('empleados.list');
    API.call('marcas.list', { estado: 'Pendiente', limite: 1 }).then((x) => pintarPendientes(x.pendientes)).catch(() => {});
    const url = new URL('empleados/', location.href.split('#')[0]).href;
    el.innerHTML = `
      <div class="page-head"><div style="flex:1"><h1>Empleados</h1><p>${lista.filter((e) => e.Activo).length} activos</p></div>
        <button class="btn btn-gold" id="em-new">${U.icon('plus')} Nuevo empleado</button></div>
      <div class="card link-card">${U.icon('clock')}<div style="flex:1;min-width:0"><b>Página para marcar</b>
        <small>Compártela con tus empleados: eligen su nombre, ponen su PIN y marcan con foto y GPS.</small>
        <code>${U.esc(url)}</code></div>
        <button class="btn btn-sm btn-ghost" id="em-copy">Copiar</button></div>
      <div class="plist">${lista.length ? lista.map((e) => `
        <button class="crow ${e.Activo ? '' : 'inactivo'}" data-id="${U.esc(e.Id)}">
          <span class="avatar">${U.esc(U.iniciales(e.Nombre))}</span>
          <span class="ninfo"><b>${U.esc(e.Nombre)}${e.Activo ? '' : ' (inactivo)'}</b>
            <small>${U.esc(e.Cargo || 'Empleado')} · ${U.esc(e.HoraEntrada)} a ${U.esc(e.HoraSalida)}</small></span>
          <span class="cstat"><b>${U.money(e.SueldoSemanal)}</b><small>semanal · hora ${U.money(e.ValorHoraNormal)} · extra ${U.money(e.ValorHoraExtra)}/h</small></span>
        </button>`).join('') : `<div class="card empty">${U.icon('users')}<b>Sin empleados</b>Agrega a tu equipo para que pueda marcar.</div>`}</div>`;
    U.$('#em-new', el).onclick = () => abrirForm(null, el);
    U.$('#em-copy', el).onclick = async () => {
      try { await navigator.clipboard.writeText(url); U.toast('Enlace copiado'); } catch (e) { U.toast(url, 'ok', 6000); }
    };
    U.$$('.crow', el).forEach((b) => b.onclick = () => abrirForm(lista.find((e) => e.Id === b.dataset.id), el));
  }

  function abrirForm(e, el) {
    const nuevo = !e;
    e = e || { Nombre: '', Cargo: '', WhatsApp: '', HoraEntrada: '08:00', HoraSalida: '18:00', SueldoSemanal: '', ValorHoraExtra: '', DiasLaborables: 6, ValorHora: 0, Activo: true };
    const m = U.modal({
      title: nuevo ? 'Nuevo empleado' : 'Editar empleado',
      body: `<form id="ef" autocomplete="off">
        <label class="field"><span>Nombre completo</span><input name="Nombre" value="${U.esc(e.Nombre)}" required autofocus></label>
        <div class="grid2">
          <label class="field"><span>Cargo</span><input name="Cargo" value="${U.esc(e.Cargo)}" placeholder="Ayudante, vendedor…"></label>
          <label class="field"><span>WhatsApp</span><input name="WhatsApp" inputmode="tel" value="${U.esc(e.WhatsApp)}" placeholder="0991234567"></label>
        </div>
        <div class="grid2">
          <label class="field"><span>Hora de entrada</span><input name="HoraEntrada" type="time" value="${U.esc(e.HoraEntrada)}" required></label>
          <label class="field"><span>Hora de salida</span><input name="HoraSalida" type="time" value="${U.esc(e.HoraSalida)}" required></label>
        </div>
        <div class="grid2">
          <label class="field"><span>Sueldo semanal</span><div class="prefix"><i>$</i><input name="SueldoSemanal" inputmode="decimal" value="${U.esc(U.moneyInput(e.SueldoSemanal))}" placeholder="180,00"></div></label>
          <label class="field"><span>Valor hora extra</span><div class="prefix"><i>$</i><input name="ValorHoraExtra" inputmode="decimal" value="${U.esc(U.moneyInput(e.ValorHoraExtra))}" placeholder="5,00"></div></label>
        </div>
        <div class="grid2">
          <label class="field"><span>Días de trabajo</span><select name="DiasLaborables">${[[5, 'Lunes a viernes'], [6, 'Lunes a sábado'], [7, 'Toda la semana']].map(([n, l]) =>
            `<option value="${n}" ${Number(e.DiasLaborables || 6) === n ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
          <label class="field"><span>Valor hora normal <em>(para atrasos)</em></span><div class="prefix"><i>$</i><input name="ValorHora" inputmode="decimal" value="${e.ValorHora ? U.esc(U.moneyInput(e.ValorHora)) : ''}" placeholder="auto"></div></label>
        </div>
        <p class="muted" id="ef-vh" style="font-size:12.5px;margin:-6px 0 12px"></p>
        <label class="field"><span>PIN para marcar <em>${nuevo ? '(4 a 6 números)' : '(déjalo vacío para no cambiarlo)'}</em></span>
          <input name="Pin" inputmode="numeric" pattern="\\d{4,6}" maxlength="6" placeholder="${nuevo ? '1234' : '••••'}" ${nuevo ? 'required' : ''}></label>
        ${nuevo ? '' : `<label class="check"><input type="checkbox" name="Activo" ${e.Activo ? 'checked' : ''}> Activo (puede marcar)</label>`}
        <p class="form-error" id="ef-err" style="color:var(--bad)"></p>
      </form>`,
      footer: `<button class="btn btn-ghost" data-close>Cancelar</button><button class="btn btn-gold" id="ef-ok">${U.icon('check')} Guardar</button>`
    });
    const f = U.$('#ef', m.el);
    const vhAuto = () => {
      const [h1, m1] = (f.elements.HoraEntrada.value || '08:00').split(':').map(Number), [h2, m2] = (f.elements.HoraSalida.value || '18:00').split(':').map(Number);
      const horasDia = Math.max(1, ((h2 * 60 + m2) - (h1 * 60 + m1) - 60) / 60);
      const vh = U.num(f.elements.SueldoSemanal.value) / (Number(f.elements.DiasLaborables.value) * horasDia);
      U.$('#ef-vh', m.el).innerHTML = vh > 0 ? `Si lo dejas vacío se calcula solo: sueldo ÷ (${f.elements.DiasLaborables.value} días × ${U.qty(U.round(horasDia, 2))} h sin almuerzo) = <b>${U.money(vh)}</b> la hora. Un atraso de 30 min descuenta ${U.money(vh / 2)}.` : '';
    };
    ['HoraEntrada', 'HoraSalida', 'SueldoSemanal', 'DiasLaborables'].forEach((k) => f.elements[k].addEventListener('input', vhAuto));
    f.elements.DiasLaborables.addEventListener('change', vhAuto);
    vhAuto();
    const guardar = async (ev) => {
      ev.preventDefault();
      const fd = Object.fromEntries(new FormData(f));
      const datos = { Id: e.Id, Nombre: fd.Nombre, Cargo: fd.Cargo, WhatsApp: fd.WhatsApp, HoraEntrada: fd.HoraEntrada, HoraSalida: fd.HoraSalida,
        SueldoSemanal: U.num(fd.SueldoSemanal), ValorHoraExtra: U.num(fd.ValorHoraExtra), DiasLaborables: Number(fd.DiasLaborables), ValorHora: U.num(fd.ValorHora),
        Pin: fd.Pin, Activo: nuevo ? true : !!fd.Activo };
      const err = U.$('#ef-err', m.el);
      if (datos.WhatsApp && !U.waValido(datos.WhatsApp)) { err.textContent = 'El WhatsApp no es válido. Ej.: 0991234567'; return; }
      const restore = U.busy(U.$('#ef-ok', m.el));
      try {
        await API.call('empleados.save', datos);
        m.close(); U.toast(nuevo ? 'Empleado agregado' : 'Empleado actualizado');
        renderLista(el);
      } catch (x) { err.textContent = x.message; restore(); }
    };
    f.addEventListener('submit', guardar);
    U.$('#ef-ok', m.el).onclick = guardar;
  }

  App.register('empleados', { render });
})();
