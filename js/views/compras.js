/**
 * Compras (solo admin) — registrar compras con foto de la factura (suben el stock),
 * proveedores con su precio por producto y tabla comparativa que marca el más barato.
 * Precio de venta: botones de % de ganancia sobre el costo (20/30/40) o manual.
 */
(function () {
  const st = { proveedores: null, productos: null, prov: '' };
  const pct = (v) => U.qty(U.round(v, 1)) + ' %';
  const hoyIso = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

  async function cargar(forzar) {
    const [ps, prods] = await Promise.all([
      !st.proveedores || forzar ? API.call('proveedores.list') : st.proveedores,
      !st.productos || forzar ? API.call('productos.list') : st.productos]);
    st.proveedores = ps; st.productos = prods;
  }

  async function render(el, params) {
    const tab = ['proveedores', 'comparativa'].includes(params && params.tab) ? params.tab : 'compras';
    el.innerHTML = `
      <div class="tec-new"><button class="btn btn-gold btn-lg btn-block" id="cp-new">${U.icon('plus')} Registrar compra</button></div>
      <div class="tabs">
        <a href="#/compras" class="${tab === 'compras' ? 'on' : ''}">${U.icon('receipt')} Compras</a>
        <a href="#/compras?tab=proveedores" class="${tab === 'proveedores' ? 'on' : ''}">${U.icon('truck')} Proveedores</a>
        <a href="#/compras?tab=comparativa" class="${tab === 'comparativa' ? 'on' : ''}">${U.icon('chart')} Comparar precios</a>
      </div>
      <div id="cp-body"><div class="skel" style="height:300px"></div></div>`;
    const body = U.$('#cp-body', el);
    await cargar(true);
    U.$('#cp-new', el).onclick = () => nuevaCompra({}, () => App.route());
    if (tab === 'proveedores') return renderProveedores(body);
    if (tab === 'comparativa') return renderComparativa(body);
    return renderCompras(body);
  }

  /* ---------------- Historial de compras ---------------- */

  async function renderCompras(el) {
    const r = await API.call('compras.list', { proveedorId: st.prov });
    el.innerHTML = `
      <div class="page-head"><div style="flex:1"><h1>Historial de compras</h1><p>${r.cantidad} compras · ${U.money(r.total)}</p></div>
        ${st.proveedores.length ? `<select class="input" id="cp-prov" style="max-width:240px"><option value="">Todos los proveedores</option>${st.proveedores.map((p) =>
          `<option value="${U.esc(p.Id)}" ${p.Id === st.prov ? 'selected' : ''}>${U.esc(p.Nombre)}</option>`).join('')}</select>` : ''}</div>
      <div class="plist">${r.items.length ? r.items.map((c) => `
        <button class="crow" data-id="${U.esc(c.Id)}">
          <span class="avatar" style="background:var(--azul2)">${U.icon('truck')}</span>
          <span class="ninfo"><b>${U.esc(c.Proveedor)}</b><small>${U.esc(c.Id)} · ${U.fecha(c.Fecha)} · ${c.items.length} ${c.items.length === 1 ? 'producto' : 'productos'}${c.FacturaUrl ? ' · 📎 factura' : ''}</small>
            <small>${U.esc(c.items.map((x) => x.Producto).join(', ').slice(0, 90))}</small></span>
          <span class="cstat"><b>${U.money(c.Total)}</b><small class="ok-t">ganancia esperada ${U.money(c.GananciaEsperada)}</small></span>
        </button>`).join('') : `<div class="card empty">${U.icon('truck')}<b>Sin compras</b>Registra una compra: sube el stock y queda el historial con la factura.</div>`}</div>`;
    const sel = U.$('#cp-prov', el);
    if (sel) sel.onchange = () => { st.prov = sel.value; renderCompras(el); };
    U.$$('.crow[data-id]', el).forEach((b) => b.onclick = () => verCompra(r.items.find((c) => c.Id === b.dataset.id)));
  }

  function tablaGanancia(items) {
    return `<div class="table-wrap"><table class="wk cp-tab">
      <thead><tr><th>Producto</th><th class="num">Cant.</th><th class="num">Costo</th><th class="num">Venta</th><th class="num">Gana/u</th><th class="num">Ganancia</th><th class="num">Margen</th></tr></thead>
      <tbody>${items.map((x) => `<tr><td><b>${U.esc(x.Producto)}</b><small> ${U.esc(x.Codigo)}</small></td><td class="num">${U.qty(x.Cantidad)}</td>
        <td class="num">${U.money(x.CostoUnit)}</td><td class="num">${U.money(x.PrecioVenta)}</td><td class="num ok-t">${U.money(x.GananciaUnit)}</td>
        <td class="num ok-t"><b>${U.money(x.GananciaUnit * x.Cantidad)}</b></td><td class="num">${pct(x.Margen)}</td></tr>`).join('')}</tbody></table></div>`;
  }

  function verCompra(c) {
    U.modal({ title: `Compra ${c.Id}`, size: 'lg', body: `
      <div class="ex-dia"><b>${U.esc(c.Proveedor)}</b><span>${U.fechaHora(c.Fecha)} · registrada por ${U.esc(c.Usuario || '')}</span></div>
      ${tablaGanancia(c.items)}
      <div class="cp-tot"><span>Total de la compra <b>${U.money(c.Total)}</b></span><span>Ganancia esperada al vender todo <b class="ok-t">${U.money(c.GananciaEsperada)}</b></span></div>
      ${c.FacturaId ? `<a href="${U.esc(c.FacturaUrl)}" target="_blank" rel="noopener"><img class="cp-fact" src="https://drive.google.com/thumbnail?id=${encodeURIComponent(c.FacturaId)}&sz=w800" alt="Factura"></a>` : '<p class="muted">Sin foto de factura.</p>'}` });
  }

  /* ---------------- Registrar compra ---------------- */

  function nuevaCompra(pre, alGuardar) {
    if (!st.proveedores.filter((p) => p.Activo).length) {
      U.toast('Primero agrega un proveedor.', 'warn');
      return formProveedor(null, () => nuevaCompra(pre, alGuardar));
    }
    const hoy = hoyIso();
    const v = { proveedorId: pre.proveedorId || st.prov || '', fecha: hoy, items: [], factura: '', q: '' };
    let precios = [];
    const m = U.modal({ title: 'Registrar compra', size: 'lg', body: '<div id="nc"></div>',
      footer: `<span class="nc-total" id="nc-tot"></span><button class="btn btn-ghost" data-close>Cancelar</button><button class="btn btn-gold" id="nc-ok">${U.icon('check')} Guardar compra</button>` });
    const box = U.$('#nc', m.el);
    const cargarPrecios = async () => { precios = v.proveedorId ? await API.call('comparativa', { proveedorId: v.proveedorId }).catch(() => []) : []; };
    const precioProv = (cod) => {
      const g = precios.find((x) => x.codigo === cod);
      const p = g && g.precios.find((k) => k.proveedorId === v.proveedorId);
      return p ? p.precio : 0;
    };
    const total = () => v.items.reduce((t, x) => t + U.num(x.cantidad) * U.num(x.costoUnit), 0);
    const pintarTotal = () => {
      const gan = v.items.reduce((t, x) => t + (U.num(x.precioVenta) - U.num(x.costoUnit)) * U.num(x.cantidad), 0);
      U.$('#nc-tot', m.el).innerHTML = v.items.length ? `Total <b>${U.money(total())}</b> · gana <b class="ok-t">${U.money(gan)}</b>` : '';
    };
    const calc = (x) => {
      const c = U.num(x.costoUnit), pv = U.num(x.precioVenta), q = U.num(x.cantidad);
      const gu = pv - c;
      return `<span>Costo <b>${U.money(c)}</b></span><span>Venta <b>${U.money(pv)}</b></span><span>Gana/u <b class="${gu >= 0 ? 'ok-t' : 'bad-t'}">${U.money(gu)}</b></span>
        <span>Ganancia <b class="${gu >= 0 ? 'ok-t' : 'bad-t'}">${U.money(gu * q)}</b></span><span>Margen <b>${c > 0 ? pct(gu / c * 100) : '—'}</b></span>`;
    };
    const pintar = () => {
      const prov = st.proveedores.find((p) => p.Id === v.proveedorId);
      box.innerHTML = `
        <div class="field"><span>Proveedor</span><div class="nv-row"><select class="input" id="nc-prov"><option value="">Elige el proveedor…</option>${st.proveedores.filter((p) => p.Activo).map((p) =>
          `<option value="${U.esc(p.Id)}" ${p.Id === v.proveedorId ? 'selected' : ''}>${U.esc(p.Nombre)}</option>`).join('')}</select>
          <button type="button" class="btn btn-ghost" id="nc-prov-new" title="Nuevo proveedor">${U.icon('plus')}</button></div></div>
        <label class="field"><span>Fecha de la compra <em>(cámbiala si es una compra anterior)</em></span>
          <input type="date" class="input" id="nc-fecha" value="${U.esc(v.fecha)}" max="${hoy}" style="max-width:220px"></label>
        <div class="field"><span>Productos</span>
          <div class="search" style="margin:0">${U.icon('search')}<input id="nc-q" placeholder="Buscar producto: gas, capacitor, código…" autocomplete="off" value="${U.esc(v.q)}"></div>
          <div class="nv-res" id="nc-res"></div></div>
        <div id="nc-items">${v.items.map((x, i) => `
          <div class="card nc-item" data-i="${i}">
            <div class="nc-head"><b>${U.esc(x.nombre)}</b><small>${U.esc(x.codigo)} · stock ${U.qtyU(x.stock, x.unidad)}${x.provPrecio ? ` · precio de ${U.esc(prov ? prov.Nombre : 'proveedor')}: ${U.money(x.provPrecio)}` : ''}</small>
              <button type="button" class="icon-btn" data-del="${i}" aria-label="Quitar">${U.icon('trash')}</button></div>
            <div class="grid3">
              <label class="field"><span>Cantidad (${U.esc(x.unidad)})</span><input inputmode="decimal" data-k="cantidad" value="${U.esc(x.cantidad)}"></label>
              <label class="field"><span>Costo unitario</span><div class="prefix"><i>$</i><input inputmode="decimal" data-k="costoUnit" value="${U.esc(x.costoUnit)}"></div></label>
              <label class="field"><span>Precio de venta</span><div class="prefix"><i>$</i><input inputmode="decimal" data-k="precioVenta" value="${U.esc(x.precioVenta)}"></div></label>
            </div>
            <div class="chips wrap nc-pct">${[20, 30, 40].map((p) => `<button type="button" class="chip" data-pct="${p}">+${p} %</button>`).join('')}
              <span class="muted" style="font-size:12.5px;align-self:center">o escribe el precio a mano</span></div>
            <div class="nc-calc">${calc(x)}</div>
          </div>`).join('')}</div>
        <label class="btn btn-ghost btn-block" style="cursor:pointer;margin-top:6px">${U.icon('camera')} ${v.factura ? 'Cambiar foto de la factura' : 'Foto de la factura'}
          <input type="file" accept="image/*" capture="environment" id="nc-fact" hidden></label>
        ${v.factura ? `<img src="${v.factura}" alt="Factura" style="display:block;max-height:180px;margin:10px auto;border-radius:10px">` : ''}
        <p class="form-error" id="nc-err" style="color:var(--bad)"></p>`;
      pintarTotal();
      U.$('#nc-prov', box).onchange = async (e) => { v.proveedorId = e.target.value; await cargarPrecios(); v.items.forEach((x) => { x.provPrecio = precioProv(x.codigo); }); pintar(); };
      U.$('#nc-fecha', box).onchange = (e) => { v.fecha = e.target.value; };
      U.$('#nc-prov-new', box).onclick = () => formProveedor(null, async (p) => { await cargar(true); v.proveedorId = p.Id; await cargarPrecios(); pintar(); });
      const q = U.$('#nc-q', box);
      const buscar = () => {
        v.q = q.value;
        const t = U.norm ? U.norm(v.q) : v.q.toLowerCase();
        const res = t.length < 2 ? [] : st.productos.filter((p) => (U.norm ? U.norm(p.Nombre + ' ' + p.Codigo + ' ' + (p.Marca || '')) : (p.Nombre + ' ' + p.Codigo).toLowerCase()).includes(t)).slice(0, 8);
        U.$('#nc-res', box).innerHTML = res.map((p) => `<button type="button" class="lrow" data-cod="${U.esc(p.Codigo)}"><span class="grow"><b>${U.esc(p.Nombre)}</b>
          <small>${U.esc(p.Codigo)} · stock ${U.qtyU(p.Stock, p.Unidad)} · costo ${U.money(p.Costo)} · venta ${U.money(p.Precio)}</small></span>${U.icon('plus')}</button>`).join('');
        U.$$('#nc-res [data-cod]', box).forEach((b) => b.onclick = () => {
          const p = st.productos.find((x) => x.Codigo === b.dataset.cod);
          if (v.items.some((x) => x.codigo === p.Codigo)) return U.toast('Ese producto ya está en la compra.', 'warn');
          const pp = precioProv(p.Codigo);
          v.items.push({ codigo: p.Codigo, nombre: p.Nombre, unidad: p.Unidad, stock: p.Stock, cantidad: '', costoUnit: U.moneyInput(pp || p.Costo), precioVenta: U.moneyInput(p.Precio), provPrecio: pp });
          v.q = ''; pintar();
          const ult = U.$$('.nc-item [data-k="cantidad"]', box).pop(); if (ult) ult.focus();
        });
      };
      q.addEventListener('input', buscar); buscar();
      U.$$('.nc-item', box).forEach((card) => {
        const x = v.items[+card.dataset.i];
        U.$$('[data-k]', card).forEach((inp) => inp.addEventListener('input', () => { x[inp.dataset.k] = inp.value; U.$('.nc-calc', card).innerHTML = calc(x); pintarTotal(); }));
        U.$$('[data-pct]', card).forEach((b) => b.onclick = () => {
          const c = U.num(x.costoUnit);
          if (!(c > 0)) return U.toast('Primero escribe el costo.', 'warn');
          x.precioVenta = U.moneyInput(U.round(c * (1 + Number(b.dataset.pct) / 100), 2));
          U.$('[data-k="precioVenta"]', card).value = x.precioVenta;
          U.$('.nc-calc', card).innerHTML = calc(x); pintarTotal();
        });
      });
      U.$$('[data-del]', box).forEach((b) => b.onclick = () => { v.items.splice(+b.dataset.del, 1); pintar(); });
      U.$('#nc-fact', box).onchange = async (e) => {
        const f = e.target.files[0]; if (!f) return;
        try { v.factura = await U.comprimirImagen(f, 1600, 0.8); pintar(); } catch (x) { U.toast('No se pudo abrir la foto.', 'err'); }
      };
    };
    cargarPrecios().then(pintar);
    U.$('#nc-ok', m.el).onclick = async (e) => {
      const err = U.$('#nc-err', box);
      if (!v.proveedorId) { err.textContent = 'Elige el proveedor.'; return; }
      if (!v.items.length) { err.textContent = 'Agrega al menos un producto.'; return; }
      if (!v.fecha) { err.textContent = 'Elige la fecha de la compra.'; return; }
      if (v.fecha > hoy) { err.textContent = 'La fecha no puede ser futura.'; return; }
      const mal = v.items.find((x) => !(U.num(x.cantidad) > 0) || !(U.num(x.costoUnit) > 0));
      if (mal) { err.textContent = `Revisa cantidad y costo de “${mal.nombre}”.`; return; }
      const restore = U.busy(e.currentTarget, 'Guardando…');
      try {
        const r = await API.call('compras.registrar', { proveedorId: v.proveedorId, fecha: v.fecha, factura: v.factura,
          items: v.items.map((x) => ({ codigo: x.codigo, cantidad: U.num(x.cantidad), costoUnit: U.num(x.costoUnit), precioVenta: U.num(x.precioVenta) })) });
        m.close();
        U.toast(v.fecha === hoy ? `Compra ${r.compra.Id} guardada: el stock ya subió.` : `Compra ${r.compra.Id} guardada con fecha ${U.fecha(v.fecha + 'T12:00')}: el stock ya subió.`);
        verCompra(r.compra);
        st.productos = null;
        if (alGuardar) alGuardar();
      } catch (x) { restore(); err.textContent = x.message; }
    };
  }

  /* ---------------- Proveedores ---------------- */

  function renderProveedores(el) {
    el.innerHTML = `
      <div class="page-head"><div style="flex:1"><h1>Proveedores</h1><p>${st.proveedores.filter((p) => p.Activo).length} activos</p></div>
        <button class="btn btn-primary" id="pv-new">${U.icon('plus')} Nuevo proveedor</button></div>
      <div class="plist">${st.proveedores.length ? st.proveedores.map((p) => `
        <div class="crow ${p.Activo ? '' : 'inactivo'}" data-id="${U.esc(p.Id)}" role="button" tabindex="0">
          <span class="avatar">${U.esc(U.iniciales(p.Nombre))}</span>
          <span class="ninfo"><b>${U.esc(p.Nombre)}${p.Activo ? '' : ' (inactivo)'}</b>
            <small>${U.esc(p.Contacto || '')}${p.Contacto && p.WhatsApp ? ' · ' : ''}${U.esc(p.WhatsApp || '')}</small>
            <small>${p.productos} productos con precio${p.ultimaCompra ? ' · última compra ' + U.fecha(p.ultimaCompra + 'T12:00') : ''}</small></span>
          <span class="cstat"><b>${U.money(p.comprado)}</b><small>comprado</small>
            ${p.WhatsApp ? `<a class="btn btn-sm btn-wa" href="${U.esc(U.waLink(p.WhatsApp, 'Hola ' + (p.Contacto || p.Nombre).split(' ')[0] + ', le escribe TERMOELECTRIC ⚡. '))}" target="_blank" rel="noopener" data-stop>${U.icon('whatsapp')}</a>` : ''}</span>
        </div>`).join('') : `<div class="card empty">${U.icon('truck')}<b>Sin proveedores</b>Agrega a quienes te venden gases y repuestos para comparar precios.</div>`}</div>`;
    U.$('#pv-new', el).onclick = () => formProveedor(null, async () => { await cargar(true); renderProveedores(el); });
    U.$$('[data-stop]', el).forEach((a) => a.addEventListener('click', (e) => e.stopPropagation()));
    U.$$('.crow[data-id]', el).forEach((b) => b.onclick = () => verProveedor(st.proveedores.find((p) => p.Id === b.dataset.id), el));
  }

  function formProveedor(p, alGuardar) {
    const nuevo = !p;
    p = p || { Nombre: '', Contacto: '', WhatsApp: '', Notas: '', Activo: true };
    const m = U.modal({ title: nuevo ? 'Nuevo proveedor' : 'Editar proveedor', body: `<form id="pf" autocomplete="off">
        <label class="field"><span>Nombre / empresa</span><input name="Nombre" value="${U.esc(p.Nombre)}" required></label>
        <div class="grid2"><label class="field"><span>Contacto</span><input name="Contacto" value="${U.esc(p.Contacto)}" placeholder="Nombre del vendedor"></label>
          <label class="field"><span>WhatsApp</span><input name="WhatsApp" inputmode="tel" value="${U.esc(p.WhatsApp)}" placeholder="0991234567"></label></div>
        <label class="field"><span>Notas</span><textarea name="Notas" placeholder="Ej.: entrega en 24 h, crédito 15 días…">${U.esc(p.Notas)}</textarea></label>
        ${nuevo ? '' : `<label class="check"><input type="checkbox" name="Activo" ${p.Activo ? 'checked' : ''}> Activo</label>`}
        <p class="form-error" id="pf-err" style="color:var(--bad)"></p></form>`,
      footer: `<button class="btn btn-ghost" data-close>Cancelar</button><button class="btn btn-gold" id="pf-ok">${U.icon('check')} Guardar</button>` });
    const f = U.$('#pf', m.el);
    const guardar = async (e) => {
      e.preventDefault();
      const fd = Object.fromEntries(new FormData(f));
      const restore = U.busy(U.$('#pf-ok', m.el));
      try {
        const r = await API.call('proveedores.save', { Id: p.Id, Nombre: fd.Nombre, Contacto: fd.Contacto, WhatsApp: fd.WhatsApp, Notas: fd.Notas, Activo: nuevo ? true : !!fd.Activo });
        m.close(); U.toast('Proveedor guardado'); if (alGuardar) alGuardar(r);
      } catch (x) { restore(); U.$('#pf-err', m.el).textContent = x.message; }
    };
    f.addEventListener('submit', guardar); U.$('#pf-ok', m.el).onclick = guardar;
  }

  async function verProveedor(p, root) {
    const m = U.modal({ title: p.Nombre, size: 'lg', body: '<div id="vp"><div class="skel" style="height:200px"></div></div>',
      footer: `<button class="btn btn-ghost" id="vp-edit">${U.icon('edit')} Editar</button><button class="btn btn-gold" id="vp-buy">${U.icon('plus')} Registrar compra</button>` });
    U.$('#vp-edit', m.el).onclick = () => { m.close(); formProveedor(p, async () => { await cargar(true); renderProveedores(root); }); };
    U.$('#vp-buy', m.el).onclick = () => { m.close(); nuevaCompra({ proveedorId: p.Id }, () => App.route()); };
    const pintar = async () => {
      const lista = await API.call('comparativa', { proveedorId: p.Id });
      const box = U.$('#vp', m.el);
      box.innerHTML = `
        ${p.Notas ? `<p class="muted" style="margin-top:0">📝 ${U.esc(p.Notas)}</p>` : ''}
        <h3 class="card-title">${U.icon('dollar')} Precios de este proveedor</h3>
        <div class="plist">${lista.length ? lista.map((g) => { const x = g.precios.find((k) => k.proveedorId === p.Id); return `
          <div class="lrow"><span class="grow"><b>${U.esc(g.producto)}</b><small>${U.esc(g.codigo)} · actualizado ${U.fecha(x.actualizado + 'T12:00')}</small></span>
            <span style="text-align:right"><b>${U.money(x.precio)}</b>/${U.esc(g.unidad)}<br>${x.masBarato ? '<span class="badge ok">Más barato</span>' : `<small class="muted">más barato: ${U.money(g.precios[0].precio)}</small>`}</span>
            <button class="icon-btn" data-q="${U.esc(g.codigo)}" aria-label="Quitar precio">${U.icon('trash')}</button></div>`; }).join('')
          : '<p class="muted">Aún no tiene precios. Agrégalos abajo o se guardan solos al registrar una compra.</p>'}</div>
        <div class="card" style="margin-top:12px"><b>Agregar o cambiar un precio</b>
          <div class="grid2" style="margin-top:8px"><label class="field"><span>Producto</span><select id="vp-prod"><option value="">Elige…</option>${st.productos.map((x) =>
            `<option value="${U.esc(x.Codigo)}">${U.esc(x.Nombre)} (${U.esc(x.Codigo)})</option>`).join('')}</select></label>
            <label class="field"><span>Precio</span><div class="prefix"><i>$</i><input id="vp-precio" inputmode="decimal"></div></label></div>
          <button class="btn btn-primary btn-sm" id="vp-add">${U.icon('check')} Guardar precio</button></div>`;
      U.$('#vp-add', box).onclick = async (e) => {
        const codigo = U.$('#vp-prod', box).value, precio = U.num(U.$('#vp-precio', box).value);
        if (!codigo || !(precio > 0)) return U.toast('Elige el producto y escribe el precio.', 'warn');
        const restore = U.busy(e.currentTarget);
        try { await API.call('proveedor.precio', { proveedorId: p.Id, codigo, precio }); U.toast('Precio guardado'); pintar(); } catch (x) { restore(); U.toast(x.message, 'err'); }
      };
      U.$$('[data-q]', box).forEach((b) => b.onclick = async () => {
        try { await API.call('proveedor.precio', { proveedorId: p.Id, codigo: b.dataset.q, precio: '' }); pintar(); } catch (x) { U.toast(x.message, 'err'); }
      });
    };
    pintar().catch((e) => { U.$('#vp', m.el).textContent = e.message; });
  }

  /* ---------------- Comparativa ---------------- */

  async function renderComparativa(el) {
    const lista = await API.call('comparativa');
    el.innerHTML = `
      <div class="page-head"><div style="flex:1"><h1>Comparar precios</h1><p>${lista.length} productos con precio · cuando hay 2 o más proveedores se marca el <b class="ok-t">más barato</b></p></div></div>
      <div class="search">${U.icon('search')}<input id="cmp-q" placeholder="Buscar producto…" autocomplete="off"></div>
      <div class="cmp-list" id="cmp-list"></div>`;
    const pintar = () => {
      const t = U.$('#cmp-q', el).value.trim().toLowerCase();
      const xs = lista.filter((g) => !t || (g.producto + ' ' + g.codigo).toLowerCase().includes(t));
      U.$('#cmp-list', el).innerHTML = xs.length ? xs.map((g) => `
        <div class="card cmp">
          <div class="cmp-head"><b>${U.esc(g.producto)}</b><small>${U.esc(g.codigo)} · tu costo actual ${U.money(g.costoActual)}/${U.esc(g.unidad)}</small>
            ${g.precios.length > 1 && g.ahorro > 0 ? `<span class="badge ok">Ahorras ${U.money(g.ahorro)}/${U.esc(g.unidad)}</span>` : ''}</div>
          <div class="cmp-rows">${g.precios.map((x) => `
            <div class="cmp-row ${x.masBarato && g.precios.length > 1 ? 'best' : ''}">
              <span>${x.masBarato && g.precios.length > 1 ? '🏆 ' : ''}${U.esc(x.proveedor)}</span>
              <b>${U.money(x.precio)}</b>
              ${x.whatsapp ? `<a class="btn btn-sm btn-wa" target="_blank" rel="noopener" href="${U.esc(U.waLink(x.whatsapp, `Hola, le escribe TERMOELECTRIC ⚡. ¿Tiene disponible ${g.producto}? ¿A qué precio?`))}">${U.icon('whatsapp')}</a>` : ''}
            </div>`).join('')}</div>
        </div>`).join('') : `<div class="card empty">${U.icon('chart')}<b>Sin precios para comparar</b>Agrega el precio de cada proveedor en la pestaña Proveedores, o registra compras.</div>`;
    };
    U.$('#cmp-q', el).addEventListener('input', pintar);
    pintar();
  }

  App.register('compras', { render });
})();
