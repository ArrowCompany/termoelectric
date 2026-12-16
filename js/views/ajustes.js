/**
 * Ajustes (solo admin) — datos del negocio, alertas, ubicación del local
 * y usuarios con su PIN.
 */
(function () {
  const ROLES = [['admin', 'Dueño / Admin'], ['vendedor', 'Vendedor'], ['tecnico', 'Técnico'], ['empleado', 'Empleado']];

  async function render(el) {
    el.innerHTML = `
      <div class="page-head"><div style="flex:1"><h1>Ajustes</h1><p>Datos del negocio, alertas y usuarios</p></div></div>
      <div class="two-col">
        <div class="card"><h3 class="card-title">${U.icon('settings')} Negocio y alertas</h3><div id="aj-cfg"><div class="skel" style="height:300px"></div></div></div>
        <div class="card"><h3 class="card-title">${U.icon('users')} Usuarios<span class="sp"></span>
          <button class="btn btn-sm btn-gold" id="aj-new">${U.icon('plus')} Nuevo</button></h3><div id="aj-users"><div class="skel" style="height:160px"></div></div>
          <h3 class="card-title" style="margin-top:22px">${U.icon('camera')} Inventario desde foto (Gemini)</h3><div id="aj-ia"><div class="skel" style="height:90px"></div></div></div>
      </div>
      <div class="two-col pap">
        <div class="card"><h3 class="card-title">${U.icon('box')} Inventario borrado</h3><div id="aj-pap-p"><div class="skel" style="height:80px"></div></div></div>
        <div class="card"><h3 class="card-title">${U.icon('users')} Clientes borrados</h3><div id="aj-pap-c"><div class="skel" style="height:80px"></div></div></div>
      </div>
      <div class="card rein-card"><h3 class="card-title">${U.icon('refresh')} Empezar de cero</h3>
        <p class="muted" style="margin:0 0 10px">Borra para siempre las ventas, abonos, compras, gastos, diezmos, pedidos, todo lo del técnico (ingresos, gastos, visitas y agenda), las marcas, permisos y roles de pago, y el historial de movimientos. El stock de todos los productos queda en 0 y la numeración vuelve a 0001.<br>
        Se quedan los productos con sus precios, los clientes, proveedores, empleados, los clientes del técnico, los usuarios y estos ajustes.</p>
        <button class="btn btn-sm btn-ghost pap-vaciar" id="aj-rein">${U.icon('trash')} Dejar todo en cero…</button></div>`;
    cargarPapelera(el);
    U.$('#aj-rein', el).onclick = (e) => abrirReinicio(e.currentTarget);
    U.$('#aj-new', el).onclick = () => abrirUsuario(null, el);
    const [cfg, users] = await Promise.all([API.call('config.get'), API.call('usuarios.list')]);
    pintarConfig(el, cfg);
    pintarUsuarios(el, users);
    if (!API.demo) API.call('ia.estado').then((r) => pintarIA(el, r)).catch((e) => { U.$('#aj-ia', el).textContent = e.message; });
    else U.$('#aj-ia', el).innerHTML = '<p class="muted">No disponible en modo demo.</p>';
  }

  /* ---------------- Papelera ---------------- */

  async function cargarPapelera(el) {
    try { pintarPapelera(el, await API.call('papelera.list')); }
    catch (ex) { ['#aj-pap-p', '#aj-pap-c'].forEach((s) => { const b = U.$(s, el); if (b) b.innerHTML = `<p class="muted">${U.esc(ex.message)}</p>`; }); }
  }

  function pintarPapelera(el, r) {
    const cuando = (x) => [x.Borrado ? U.fecha(x.Borrado) : '', x.BorradoPor].filter(Boolean).join(' · ');
    const bloque = (sel, tipo, lista, fila, vacio) => {
      const box = U.$(sel, el);
      if (!box) return;
      if (!lista.length) { box.innerHTML = `<p class="muted pap-vacio">${vacio}</p>`; return; }
      box.innerHTML = `
        <p class="muted" style="margin:0 0 8px">${lista.length} ${lista.length === 1 ? 'borrado' : 'borrados'}. Restaurar lo devuelve a su lista tal como estaba. El tacho lo elimina para siempre.</p>
        <div class="pap-list">${lista.map((x) => `<div class="pap-row">${fila(x)}
          <button class="btn btn-sm btn-ghost" data-r="${U.esc(tipo === 'producto' ? x.Codigo : x.Id)}">${U.icon('refresh')} Restaurar</button>
          <button class="icon-btn pap-del" data-x="${U.esc(tipo === 'producto' ? x.Codigo : x.Id)}" data-n="${U.esc(x.Nombre)}" aria-label="Eliminar para siempre" title="Eliminar para siempre">${U.icon('trash')}</button></div>`).join('')}</div>
        <div class="pap-acc">
          ${lista.length > 1 ? `<button class="btn btn-sm btn-ghost" data-todos>Restaurar todos (${lista.length})</button>` : ''}
          <button class="btn btn-sm btn-ghost pap-vaciar" data-vaciar>${U.icon('trash')} Eliminar ${lista.length === 1 ? '' : 'todos '}para siempre${lista.length > 1 ? ` (${lista.length})` : ''}</button></div>`;
      const restaurar = async (ids, btn) => {
        const stop = U.busy(btn, 'Restaurando…');
        try {
          await API.call('papelera.restaurar', { tipo, ids });
          U.toast(ids.length === 1 ? 'Restaurado.' : `${ids.length} restaurados.`);
          cargarPapelera(el);
        } catch (ex) { stop(); U.toast(ex.message, 'err'); }
      };
      const eliminar = async (ids, btn, que) => {
        const ok = await U.confirm(`Se va a eliminar para siempre ${que}. Esto no se puede deshacer. Las ventas, compras y movimientos antiguos no cambian.`,
          { titulo: 'Eliminar para siempre', ok: 'Eliminar', peligro: true });
        if (!ok) return;
        const stop = U.busy(btn, 'Eliminando…');
        try {
          const x = await API.call('papelera.eliminar', { tipo, ids });
          U.toast(x.eliminados === 1 ? 'Eliminado para siempre.' : `${x.eliminados} eliminados para siempre.`);
          cargarPapelera(el);
        } catch (ex) { stop(); U.toast(ex.message, 'err'); }
      };
      const nombreTipo = (n) => tipo === 'producto' ? (n === 1 ? 'producto' : 'productos') : (n === 1 ? 'cliente' : 'clientes');
      U.$$('[data-r]', box).forEach((b) => b.onclick = () => restaurar([b.dataset.r], b));
      U.$$('[data-x]', box).forEach((b) => b.onclick = () => eliminar([b.dataset.x], b, `«${b.dataset.n}»`));
      U.$('[data-vaciar]', box).onclick = (e) => eliminar(lista.map((x) => tipo === 'producto' ? x.Codigo : x.Id), e.currentTarget,
        lista.length === 1 ? `«${lista[0].Nombre}»` : `${lista.length} ${nombreTipo(lista.length)}`);
      const bt = U.$('[data-todos]', box);
      if (bt) bt.onclick = () => restaurar(lista.map((x) => tipo === 'producto' ? x.Codigo : x.Id), bt);
    };
    bloque('#aj-pap-p', 'producto', r.productos,
      (p) => `<div class="pap-info"><b>${U.esc(p.Nombre)}</b><small>${U.esc(p.Codigo)} · ${U.esc(p.Categoria)} · stock ${U.qtyU(p.Stock, p.Unidad)}${cuando(p) ? ' · borrado ' + U.esc(cuando(p)) : ''}</small></div>`,
      'No hay productos borrados.');
    bloque('#aj-pap-c', 'cliente', r.clientes,
      (c) => `<div class="pap-info"><b>${U.esc(c.Nombre)}</b><small>${U.esc(c.WhatsApp || 'sin WhatsApp')}${cuando(c) ? ' · borrado ' + U.esc(cuando(c)) : ''}</small></div>`,
      'No hay clientes borrados.');
  }

  /* ---------------- Empezar de cero ---------------- */

  const REIN_NOMBRES = {
    Ventas: 'Notas de venta', VentaDetalle: 'Productos vendidos', Abonos: 'Abonos', Compras: 'Compras', Gastos: 'Gastos',
    Diezmos: 'Diezmos', Pedidos: 'Pedidos del link', Movimientos: 'Movimientos de stock', Alertas: 'Avisos de la campana',
    Visitas: 'Visitas del técnico', VisitaRepuestos: 'Repuestos usados en visitas', TecnicoMovs: 'Ingresos y gastos del técnico',
    AgendaTec: 'Agenda del técnico', Marcas: 'Marcas de empleados', Excepciones: 'Permisos y atrasos', RolesPago: 'Roles de pago'
  };

  async function abrirReinicio(btn) {
    const stop = U.busy(btn, 'Contando…');
    let r;
    try { r = await API.call('reinicio.resumen'); } catch (ex) { stop(); return U.toast(ex.message, 'err'); }
    stop();
    const filas = Object.keys(REIN_NOMBRES).filter((k) => r.hojas[k]).map((k) =>
      `<div class="rein-row"><span>${REIN_NOMBRES[k]}</span><b>${r.hojas[k]}</b></div>`).join('');
    U.modal({
      title: 'Dejar todo en cero',
      body: `<p style="margin:0 0 10px">Se van a borrar <b>para siempre</b> ${r.total} ${r.total === 1 ? 'registro' : 'registros'}${r.productosConStock ? ` y el stock de ${r.productosConStock} ${r.productosConStock === 1 ? 'producto' : 'productos'} pasará a 0` : ''}. <b>Esto no se puede deshacer.</b></p>
        ${filas ? `<div class="rein-list">${filas}</div>` : '<p class="muted">No hay registros para borrar.</p>'}
        <p class="muted" style="margin:10px 0">Consejo: antes, en Google Sheets usa Archivo → Crear una copia, por si necesitas ver algo viejo.</p>
        <label class="field"><span>Para confirmar escribe BORRAR</span><input id="rein-txt" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="BORRAR"></label>`,
      footer: `<button class="btn btn-ghost" data-close>Cancelar</button>
        <button class="btn btn-danger" id="rein-ok" disabled>Borrar todo</button>`,
      onMount(m, mm) {
        const txt = U.$('#rein-txt', m), ok = U.$('#rein-ok', m);
        txt.oninput = () => { ok.disabled = txt.value.trim().toUpperCase() !== 'BORRAR'; };
        ok.onclick = async () => {
          const restore = U.busy(ok, 'Borrando…');
          try {
            const x = await API.call('reinicio.ejecutar', { confirmar: txt.value.trim() });
            mm.close();
            U.toast(`Listo: ${x.total} registros borrados y stock en 0.`);
            App.loadBell && App.loadBell();
          } catch (ex) { restore(); U.toast(ex.message, 'err'); }
        };
      }
    });
  }

  function pintarIA(el, r) {
    const box = U.$('#aj-ia', el);
    box.innerHTML = `
      <p class="muted" style="font-size:13px;margin:0 0 10px">${r.activa
        ? `<b class="ok-t">✓ Activa</b> · clave terminada en <code>…${U.esc(r.termina)}</code>. Para cambiarla, pega otra y guarda.`
        : 'Pega aquí la clave de Google AI Studio (empieza con <code>AIza</code> o <code>AQ.</code>). Se guarda en el servidor y no se vuelve a mostrar.'}</p>
      <label class="field"><span>Clave de Gemini</span><input id="ia-key" type="password" autocomplete="off" spellcheck="false" placeholder="${r.activa ? '••••••••••••' + U.esc(r.termina) : 'AIza… o AQ.…'}"></label>
      <div style="display:flex;gap:8px;flex-wrap:wrap">
        <button class="btn btn-primary btn-sm" id="ia-ok">${U.icon('check')} Guardar y probar</button>
        ${r.activa ? `<button class="btn btn-ghost btn-sm" id="ia-off">Quitar clave</button>` : ''}</div>`;
    U.$('#ia-ok', box).onclick = async (e) => {
      const clave = U.$('#ia-key', box).value.trim();
      if (!clave) return U.toast('Pega la clave primero.', 'warn');
      const restore = U.busy(e.currentTarget, 'Probando…');
      try { const x = await API.call('ia.clave.save', { clave }, { timeout: 45000 }); U.toast('Clave guardada. Ya funcionan las fotos en Inventario y Ventas.'); pintarIA(el, x); }
      catch (ex) {
        // Si la respuesta no llegó, revisar si la clave quedó guardada de todos modos
        if (ex.code === 'TIMEOUT') {
          try {
            const st = await API.call('ia.estado', {}, { timeout: 20000 });
            if (st.activa && clave.slice(-4) === st.termina) { U.toast('Clave guardada. Ya funcionan las fotos en Inventario y Ventas.'); return pintarIA(el, st); }
          } catch (e2) { /* sigue abajo */ }
          U.toast('Google no respondió a tiempo. Espera un minuto y toca "Guardar y probar" otra vez.', 'err');
        } else U.toast(ex.message, 'err');
        restore();
      }
    };
    const off = U.$('#ia-off', box);
    if (off) off.onclick = async () => {
      if (!(await U.confirm('¿Quitar la clave de Gemini? La lectura de fotos dejará de funcionar.', { ok: 'Quitar' }))) return;
      try { pintarIA(el, await API.call('ia.clave.save', { clave: '' })); U.toast('Clave quitada.'); } catch (ex) { U.toast(ex.message, 'err'); }
    };
  }

  function pintarConfig(el, c) {
    const f = (k, label, extra = '') => `<label class="field"><span>${label}</span><input name="${k}" value="${U.esc(c[k])}" ${extra}></label>`;
    U.$('#aj-cfg', el).innerHTML = `<form id="aj-form" autocomplete="off">
      ${f('NEGOCIO_NOMBRE', 'Nombre del negocio')}
      ${f('NEGOCIO_DESCRIPCION', 'Descripción')}
      <div class="grid2">${f('NEGOCIO_WHATSAPP', 'WhatsApp', 'inputmode="tel"')}${f('NEGOCIO_INSTAGRAM', 'Instagram')}</div>
      <div class="grid2">${f('NEGOCIO_RUC', 'RUC <em>(opcional)</em>', 'inputmode="numeric"')}${f('NEGOCIO_CIUDAD', 'Ciudad')}</div>
      ${f('NEGOCIO_DIRECCION', 'Dirección del local')}
      ${f('NOTA_PIE', 'Texto al pie de la nota de venta')}
      ${API.demo ? '' : `<button type="button" class="btn btn-ghost btn-sm" id="aj-logo" style="margin-bottom:14px">${U.icon('camera')} ${c.LOGO_ID ? 'Volver a subir el logo de los PDF' : 'Subir logo para los PDF'}</button>`}
      <hr style="border:0;border-top:1px solid var(--line);margin:6px 0 14px">
      ${f('EMAIL_DUENO', 'Correo para alertas de stock <em>(vacío = cuenta dueña del sistema)</em>', 'type="email" inputmode="email"')}
      ${f('URL_SISTEMA', 'Link del sistema (GitHub Pages)', 'inputmode="url" placeholder="https://usuario.github.io/termoelectric/"')}
      ${f('STOCK_MIN_DEFECTO', 'Stock mínimo por defecto', 'inputmode="decimal"')}
      <hr style="border:0;border-top:1px solid var(--line);margin:6px 0 14px">
      <div class="field"><span>Ubicación del local <em>(para las marcas de empleados, fase 4)</em></span></div>
      <div class="grid3">${f('LOCAL_LAT', 'Latitud', 'inputmode="decimal"')}${f('LOCAL_LNG', 'Longitud', 'inputmode="decimal"')}${f('RADIO_MARCA_M', 'Radio (m)', 'inputmode="numeric"')}</div>
      <button type="button" class="btn btn-ghost btn-sm" id="aj-gps" style="margin-bottom:14px">${U.icon('pin')} Usar mi ubicación actual</button>
      <div class="grid2">${f('TOLERANCIA_MIN', 'Tolerancia de entrada (min) <em>(después se descuenta el tiempo tarde)</em>', 'inputmode="numeric"')}${f('ALMUERZO_MIN', 'Almuerzo (min) <em>(para el valor de la hora)</em>', 'inputmode="numeric"')}</div>
      <div class="grid2">${f('DIEZMO_PCT', 'Diezmo (%) <em>(sobre la ganancia del mes: lo vendido menos lo que te costó, local + técnico)</em>', 'inputmode="decimal"')}</div>
      <label class="field"><span>Cuenta para transferencias <em>(sale en el link de pedidos cuando el cliente elige transferencia)</em></span>
        <textarea name="PEDIDO_CUENTA" rows="3" placeholder="Banco Pichincha · Ahorros N° 2200000000 · A nombre de … · Cédula …">${U.esc(c.PEDIDO_CUENTA)}</textarea></label>
      <button type="submit" class="btn btn-primary btn-block">Guardar ajustes</button>
    </form>`;
    const form = U.$('#aj-form', el);
    const bl = U.$('#aj-logo', el);
    if (bl) bl.onclick = async () => { const r = U.busy(bl, 'Subiendo…'); await App.subirLogoSiFalta(true); r(); };
    U.$('#aj-gps', el).onclick = () => {
      if (!navigator.geolocation) return U.toast('Este dispositivo no tiene GPS.', 'err');
      U.toast('Obteniendo ubicación…', 'info');
      navigator.geolocation.getCurrentPosition((pos) => {
        form.elements.LOCAL_LAT.value = pos.coords.latitude.toFixed(6);
        form.elements.LOCAL_LNG.value = pos.coords.longitude.toFixed(6);
        U.toast(`Ubicación tomada (precisión ±${Math.round(pos.coords.accuracy)} m). Recuerda guardar.`);
      }, () => U.toast('No se pudo obtener la ubicación. Revisa los permisos.', 'err'), { enableHighAccuracy: true, timeout: 15000 });
    };
    form.onsubmit = async (e) => {
      e.preventDefault();
      const data = {};
      Array.from(form.elements).forEach((i) => { if (i.name) data[i.name] = i.value.trim(); });
      const restore = U.busy(form.querySelector('[type=submit]'));
      try { await API.call('config.save', data); U.toast('Ajustes guardados.'); }
      catch (ex) { U.toast(ex.message, 'err'); }
      finally { restore(); }
    };
  }

  function pintarUsuarios(el, users) {
    const rol = Object.fromEntries(ROLES);
    U.$('#aj-users', el).innerHTML = users.map((u) => `
      <button class="lrow" style="width:100%;background:none;border-left:0;border-right:0;border-top:0;text-align:left" data-u="${U.esc(u.Usuario)}">
        <span class="avatar" style="${u.Activo ? '' : 'background:#c5ccd8'}">${U.esc(U.iniciales(u.Nombre))}</span>
        <span class="grow"><b>${U.esc(u.Nombre)}</b><small>${U.esc(u.Usuario)} · ${U.esc(rol[u.Rol] || u.Rol)}</small></span>
        ${u.Activo ? '' : '<span class="badge agotado">Inactivo</span>'}${U.icon('edit')}
      </button>`).join('') +
      `<p class="muted" style="font-size:12.5px;margin:12px 0 0">Los PIN se guardan cifrados. Si alguien olvida su PIN, edítalo y asigna uno nuevo.</p>`;
    U.$$('[data-u]', el).forEach((b) => b.onclick = () => abrirUsuario(users.find((u) => u.Usuario === b.dataset.u), el));
  }

  function abrirUsuario(u, root) {
    const nuevo = !u;
    const d = u || { Usuario: '', Nombre: '', Rol: 'vendedor', Activo: true };
    U.modal({
      title: nuevo ? 'Nuevo usuario' : 'Editar usuario',
      body: `<form id="uf" autocomplete="off">
        <label class="field"><span>Nombre</span><input name="Nombre" value="${U.esc(d.Nombre)}" autofocus></label>
        <div class="grid2">
          <label class="field"><span>Usuario</span><input name="Usuario" value="${U.esc(d.Usuario)}" autocapitalize="none" ${nuevo ? '' : 'disabled'}></label>
          <label class="field"><span>Rol</span><select name="Rol">${ROLES.map(([v, l]) => `<option value="${v}" ${v === d.Rol ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
        </div>
        <label class="field"><span>${nuevo ? 'PIN (4 a 6 números)' : 'Nuevo PIN <em>(vacío = no cambiar)</em>'}</span>
          <input name="Pin" type="password" inputmode="numeric" maxlength="6" autocomplete="new-password"></label>
        <label style="display:flex;gap:10px;align-items:center;margin-bottom:8px"><input type="checkbox" name="Activo" ${d.Activo ? 'checked' : ''} style="width:20px;height:20px"> Usuario activo</label>
        <p class="form-error" id="uf-err" style="color:var(--bad)"></p></form>`,
      footer: `<button class="btn btn-ghost" data-close>Cancelar</button><button class="btn btn-primary" id="uf-ok">Guardar</button>`,
      onMount(el, m) {
        const f = U.$('#uf', el);
        U.$('#uf-ok', el).onclick = async () => {
          const data = {
            nuevo, Usuario: nuevo ? f.elements.Usuario.value.trim().toLowerCase() : d.Usuario,
            Nombre: f.elements.Nombre.value.trim(), Rol: f.elements.Rol.value,
            Pin: f.elements.Pin.value.trim(), Activo: f.elements.Activo.checked
          };
          const restore = U.busy(U.$('#uf-ok', el));
          try {
            await API.call('usuarios.save', data);
            m.close(); U.toast('Usuario guardado.');
            pintarUsuarios(root, await API.call('usuarios.list'));
          } catch (ex) { U.$('#uf-err', el).textContent = ex.message; restore(); }
        };
      }
    });
  }

  App.register('ajustes', { render });
})();
