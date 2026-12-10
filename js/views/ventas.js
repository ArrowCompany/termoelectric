/**
 * Ventas — punto de venta y registro de notas de venta.
 * Flujo: buscar → Vender → cantidad × precio → (más productos) → Cobrar
 *        → billete / vuelto → método → cliente → GUARDAR NOTA DE VENTA
 *        → PDF en Drive + WhatsApp del cliente.
 */
(function () {
  const CART_KEY = 'te_carrito';
  const BILLETES = [5, 10, 20, 50, 100];
  const st = {
    productos: [], clientes: null, q: '',
    carrito: cargarCarrito(),
    notas: { q: '', periodo: 'hoy', dia: '' }
  };
  let root = null;

  function cargarCarrito() { try { return JSON.parse(localStorage.getItem(CART_KEY)) || []; } catch (e) { return []; } }
  function guardarCarrito() { localStorage.setItem(CART_KEY, JSON.stringify(st.carrito)); }
  const totalCarrito = () => U.round(st.carrito.reduce((s, l) => s + U.round(l.cantidad * l.precio, 2), 0), 2);
  const prod = (cod) => st.productos.find((p) => p.Codigo === cod);
  const enCarrito = (cod, excepto) => st.carrito.reduce((s, l, i) => s + (l.codigo === cod && i !== excepto ? l.cantidad : 0), 0);

  const hoyStr = (offset = 0) => {
    const d = new Date(); d.setDate(d.getDate() + offset);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  };

  /* ================= Pantalla ================= */

  async function render(el, params) {
    root = el;
    const tab = params && params.tab === 'notas' ? 'notas' : 'vender';
    el.innerHTML = `
      <div class="tabs">
        <a href="#/ventas" class="${tab === 'vender' ? 'on' : ''}">${U.icon('cart')} Vender</a>
        <a href="#/ventas?tab=notas" class="${tab === 'notas' ? 'on' : ''}">${U.icon('receipt')} Notas de venta</a>
      </div>
      <div id="v-body"></div>`;
    const body = U.$('#v-body', el);
    if (tab === 'notas') return renderNotas(body);
    return renderVender(body, params || {});
  }

  /* ---------------- Vender ---------------- */

  async function renderVender(el, params) {
    el.innerHTML = `
      <div class="pos">
        <div class="pos-main">
          <div class="search">${U.icon('search')}
            <input id="v-q" type="text" enterkeyhint="search" placeholder="Buscar producto: gas r410, capacitor…" autocomplete="off" value="${U.esc(st.q)}" aria-label="Buscar producto">
            <button class="icon-btn clear ${st.q ? '' : 'hidden'}" id="v-clear" aria-label="Borrar">${U.icon('close')}</button>
          </div>
          <div class="plist" id="v-res">${'<div class="skel" style="height:72px"></div>'.repeat(5)}</div>
        </div>
        <aside class="pos-cart card" id="v-cart"></aside>
      </div>
      <div class="cartbar hidden" id="v-bar"></div>`;
    const q = U.$('#v-q', el);
    const pintar = U.debounce(pintarResultados, 60);
    q.addEventListener('input', () => { st.q = q.value; U.$('#v-clear', el).classList.toggle('hidden', !st.q); pintar(); });
    U.$('#v-clear', el).onclick = () => { st.q = ''; q.value = ''; U.$('#v-clear', el).classList.add('hidden'); pintarResultados(); q.focus(); };

    st.productos = await API.call('productos.list');
    // Limpia del carrito productos que ya no existen
    st.carrito = st.carrito.filter((l) => prod(l.codigo));
    guardarCarrito();
    pintarResultados();
    pintarCarrito();
    if (window.matchMedia('(min-width: 1000px)').matches) q.focus();

    if (params.add) {
      history.replaceState(null, '', '#/ventas');
      const p = prod(params.add);
      if (p) abrirCantidad(p);
    }
  }

  function filtrar() {
    const toks = U.norm(st.q).split(/\s+/).filter(Boolean);
    return st.productos.filter((p) => {
      if (!toks.length) return true;
      const h = U.norm([p.Nombre, p.Codigo, p.Marca, p.Categoria].join(' '));
      return toks.every((t) => h.includes(t));
    }).sort((a, b) => ((a.Stock <= 0) - (b.Stock <= 0)) || a.Nombre.localeCompare(b.Nombre, 'es'));
  }

  function thumb(p) {
    const src = U.fotoProducto(p, 200);
    return `<div class="thumb">${src ? `<img src="${U.esc(src)}" alt="" loading="lazy" onerror="this.remove()">` : U.icon(U.CAT_ICON[p.Categoria] || 'box')}</div>`;
  }

  function pintarResultados() {
    const box = U.$('#v-res', root);
    if (!box) return;
    const lista = filtrar();
    if (!lista.length) {
      box.innerHTML = `<div class="card empty">${U.icon('search')}<b>Sin resultados</b>No hay productos que coincidan con “${U.esc(st.q)}”.</div>`;
      return;
    }
    box.innerHTML = lista.slice(0, 40).map((p) => {
      const e = U.estadoStock(p);
      const libre = U.round(p.Stock - enCarrito(p.Codigo), 3);
      return `<div class="vrow ${e.k}">
        ${thumb(p)}
        <div style="min-width:0"><div class="pname">${U.esc(p.Nombre)}</div>
          <div class="pmeta">${U.esc(p.Codigo)}${p.Marca ? ' · ' + U.esc(p.Marca) : ''}</div>
          <div class="vmeta"><span class="badge ${e.k}">${U.qtyU(p.Stock, p.Unidad)}</span>
          <span class="pprice">${U.money(p.Precio)}<small>/${U.uni(p.Unidad)}</small></span></div></div>
        <button class="btn ${libre > 0 ? 'btn-primary' : ''}" data-cod="${U.esc(p.Codigo)}" ${libre > 0 ? '' : 'disabled'}>
          ${libre > 0 ? U.icon('cart') + 'Vender' : (p.Stock > 0 ? 'En carrito' : 'Agotado')}</button>
      </div>`;
    }).join('') + (lista.length > 40 ? `<p class="muted" style="text-align:center;font-size:13px">Mostrando 40 de ${lista.length}. Escribe más para filtrar.</p>` : '');
    U.$$('[data-cod]', box).forEach((b) => b.onclick = () => abrirCantidad(prod(b.dataset.cod)));
  }

  function lineasHtml() {
    if (!st.carrito.length) {
      return `<div class="empty" style="padding:26px 10px">${U.icon('cart')}<b>Carrito vacío</b>Busca un producto y toca “Vender”.</div>`;
    }
    return st.carrito.map((l, i) => `
      <div class="cline">
        <div class="cl-info"><b>${U.esc(l.nombre)}</b>
          <small>${U.qtyU(l.cantidad, l.unidad)} × ${U.money(l.precio)}</small></div>
        <b class="num">${U.money(l.cantidad * l.precio)}</b>
        <button class="icon-btn" data-edit="${i}" aria-label="Editar">${U.icon('edit')}</button>
        <button class="icon-btn" data-del="${i}" aria-label="Quitar">${U.icon('trash')}</button>
      </div>`).join('');
  }

  function bindLineas(box, alCambiar) {
    U.$$('[data-edit]', box).forEach((b) => b.onclick = () => {
      const l = st.carrito[+b.dataset.edit];
      abrirCantidad(prod(l.codigo), +b.dataset.edit, alCambiar);
    });
    U.$$('[data-del]', box).forEach((b) => b.onclick = () => {
      st.carrito.splice(+b.dataset.del, 1);
      guardarCarrito(); pintarCarrito(); pintarResultados();
      if (alCambiar) alCambiar();
    });
  }

  function pintarCarrito() {
    const total = totalCarrito();
    const n = st.carrito.length;
    const aside = U.$('#v-cart', root);
    if (aside) {
      aside.innerHTML = `<h3 class="card-title">${U.icon('cart')} Venta actual<span class="sp"></span>
          ${n ? '<button class="btn btn-sm btn-ghost" id="v-vaciar">Vaciar</button>' : ''}</h3>
        <div class="clines">${lineasHtml()}</div>
        <div class="ctotal"><span>Total</span><b>${U.money(total)}</b></div>
        <button class="btn btn-gold btn-lg btn-block" id="v-cobrar" ${n ? '' : 'disabled'}>${U.icon('dollar')} Cobrar ${n ? U.money(total) : ''}</button>`;
      bindLineas(aside);
      U.$('#v-cobrar', aside).onclick = abrirCobro;
      const vac = U.$('#v-vaciar', aside);
      if (vac) vac.onclick = async () => {
        if (!await U.confirm('¿Quitar todos los productos de la venta?', { ok: 'Vaciar', peligro: true })) return;
        st.carrito = []; guardarCarrito(); pintarCarrito(); pintarResultados();
      };
    }
    const bar = U.$('#v-bar', root);
    if (bar) {
      bar.classList.toggle('hidden', !n);
      bar.innerHTML = `<button class="cb-info" id="v-ver">${U.icon('cart')}<span><b>${n} ${n === 1 ? 'producto' : 'productos'}</b><small>Ver venta</small></span></button>
        <button class="btn btn-gold" id="v-cobrar2">Cobrar ${U.money(total)}</button>`;
      U.$('#v-ver', bar).onclick = abrirCarritoModal;
      U.$('#v-cobrar2', bar).onclick = abrirCobro;
    }
  }

  function abrirCarritoModal() {
    const m = U.modal({
      title: 'Venta actual',
      body: '<div class="clines" id="cm-lines"></div><div class="ctotal"><span>Total</span><b id="cm-total"></b></div>',
      footer: `<button class="btn btn-ghost" data-close>Seguir vendiendo</button><button class="btn btn-gold" id="cm-cobrar">Cobrar</button>`,
      onMount(el, mm) {
        const refrescar = () => {
          if (!st.carrito.length) { mm.close(); return; }
          U.$('#cm-lines', el).innerHTML = lineasHtml();
          U.$('#cm-total', el).textContent = U.money(totalCarrito());
          bindLineas(el, refrescar);
        };
        refrescar();
        U.$('#cm-cobrar', el).onclick = () => { mm.close(); abrirCobro(); };
      }
    });
    return m;
  }

  /* ---------------- Cantidad × precio ---------------- */

  function abrirCantidad(p, idx, alCambiar) {
    if (!p) return;
    const editando = idx !== undefined && idx !== null;
    const linea = editando ? st.carrito[idx] : null;
    const otros = U.round(enCarrito(p.Codigo, editando ? idx : -1), 3);
    const disponible = U.round(p.Stock - otros, 3);
    const u = U.uni(p.Unidad);
    U.modal({
      title: editando ? 'Editar producto' : 'Vender',
      body: `
        <div class="det-top" style="margin-bottom:12px">${thumb(p)}
          <div style="min-width:0"><h4 style="margin:0 0 3px">${U.esc(p.Nombre)}</h4>
          <div class="muted" style="font-size:13px">${U.esc(p.Codigo)} · Disponible: <b>${U.qtyU(disponible, p.Unidad)}</b>${otros ? ` <span class="muted">(${U.qty(otros)} ya en la venta)</span>` : ''}</div></div></div>
        <div class="grid2">
          <label class="field"><span>Cantidad (${u})</span>
            <div class="stepper"><button type="button" data-s="-1" aria-label="Menos">−</button>
            <input id="q-cant" inputmode="decimal" value="${linea ? U.qty(linea.cantidad) : '1'}" autocomplete="off" autofocus>
            <button type="button" data-s="1" aria-label="Más">+</button></div></label>
          <label class="field"><span>Precio por ${u}</span>
            <div class="prefix"><i>$</i><input id="q-precio" inputmode="decimal" value="${U.moneyInput(linea ? linea.precio : p.Precio)}"></div></label>
        </div>
        <div class="qline" id="q-line"></div>
        <p class="form-error" id="q-err" style="color:var(--bad)"></p>`,
      footer: `<button class="btn btn-ghost" data-close>Cancelar</button>
        <button class="btn btn-primary" id="q-ok">${editando ? 'Actualizar' : U.icon('plus') + ' Agregar a la venta'}</button>`,
      onMount(el, m) {
        const cant = U.$('#q-cant', el), precio = U.$('#q-precio', el), err = U.$('#q-err', el);
        const calc = () => {
          const c = U.num(cant.value), pr = U.num(precio.value);
          U.$('#q-line', el).innerHTML = `<span>${U.qtyU(c, p.Unidad)} × ${U.money(pr)}</span><b>= ${U.money(c * pr)}</b>`;
          err.textContent = c > disponible ? `Solo hay ${U.qtyU(disponible, p.Unidad)} disponibles.` : '';
        };
        U.$$('[data-s]', el).forEach((b) => b.onclick = () => {
          const v = Math.max(0, U.round(U.num(cant.value) + Number(b.dataset.s), 3));
          cant.value = U.qty(v); calc();
        });
        cant.addEventListener('input', calc);
        precio.addEventListener('input', calc);
        cant.addEventListener('focus', () => cant.select());
        calc();
        const ok = () => {
          const c = U.round(U.num(cant.value), 3), pr = U.round(U.num(precio.value), 2);
          if (!(c > 0)) { err.textContent = 'Ingresa una cantidad mayor a 0.'; cant.focus(); return; }
          if (c > disponible) { err.textContent = `Solo hay ${U.qtyU(disponible, p.Unidad)} disponibles.`; return; }
          if (pr < 0) { err.textContent = 'Precio no válido.'; return; }
          if (editando) {
            Object.assign(st.carrito[idx], { cantidad: c, precio: pr });
          } else {
            const ex = st.carrito.find((l) => l.codigo === p.Codigo && l.precio === pr);
            if (ex) ex.cantidad = U.round(ex.cantidad + c, 3);
            else st.carrito.push({ codigo: p.Codigo, nombre: p.Nombre, unidad: p.Unidad, precio: pr, cantidad: c });
          }
          guardarCarrito();
          m.close();
          pintarCarrito(); pintarResultados();
          if (alCambiar) alCambiar();
          if (!editando) U.toast(`Agregado: ${U.qtyU(c, p.Unidad)} de ${p.Nombre} = ${U.money(c * pr)}`, 'ok', 2000);
          const q = U.$('#v-q', root);
          if (q && window.matchMedia('(min-width: 1000px)').matches) { q.select(); q.focus(); }
        };
        U.$('#q-ok', el).onclick = ok;
        [cant, precio].forEach((i) => i.addEventListener('keydown', (e) => { if (e.key === 'Enter') ok(); }));
      }
    });
  }

  /* ---------------- Cobro (2 pasos) ---------------- */

  async function abrirCobro() {
    if (!st.carrito.length) return;
    const total = totalCarrito();
    const c = { metodo: 'Efectivo', recibido: '', cliente: { id: '', nombre: '', whatsapp: '', cedulaRuc: '' } };
    if (!st.clientes) API.call('clientes.list').then((r) => { st.clientes = r; }).catch(() => { st.clientes = []; });

    const m = U.modal({ title: 'Cobrar', body: '<div id="cb-body"></div>', footer: '<div id="cb-foot" style="display:contents"></div>' });
    const body = U.$('#cb-body', m.el), foot = U.$('#cb-foot', m.el);
    const vuelto = () => U.round(U.num(c.recibido) - total, 2);

    /* Paso 1: pago */
    function paso1() {
      const ef = c.metodo === 'Efectivo';
      body.innerHTML = `
        <div class="cobro-total"><small>Total a cobrar</small><b>${U.money(total)}</b>
          <span>${st.carrito.length} ${st.carrito.length === 1 ? 'producto' : 'productos'}</span></div>
        <div class="seg" id="cb-met">
          <button type="button" data-m="Efectivo" class="${ef ? 'on' : ''}">${U.icon('dollar')}Efectivo</button>
          <button type="button" data-m="Transferencia" class="${!ef ? 'on' : ''}">${U.icon('refresh')}Transferencia</button>
        </div>
        ${ef ? `
          <div class="field"><span>¿Con cuánto paga?</span>
            <div class="bills">${BILLETES.map((b) => `<button type="button" class="bill" data-b="${b}" ${b < total ? 'disabled' : ''}>$${b}</button>`).join('')}
            <button type="button" class="bill exact" data-b="exacto">Exacto</button></div></div>
          <label class="field"><span>Monto recibido</span>
            <div class="prefix"><i>$</i><input id="cb-rec" inputmode="decimal" placeholder="0,00" value="${U.esc(c.recibido)}"></div></label>
          <div class="vuelto" id="cb-vuelto"></div>`
        : `<div class="demo-bar" style="margin:0">${U.icon('info')}<span>Confirma que la transferencia de <b>${U.money(total)}</b> llegó a la cuenta antes de guardar.</span></div>`}
        <p class="form-error" id="cb-err" style="color:var(--bad)"></p>`;
      foot.innerHTML = `<button class="btn btn-ghost" data-close>Cancelar</button><button class="btn btn-primary" id="cb-next">Continuar →</button>`;

      U.$$('#cb-met button', body).forEach((b) => b.onclick = () => { c.metodo = b.dataset.m; paso1(); });
      const rec = U.$('#cb-rec', body);
      const pintarVuelto = () => {
        const box = U.$('#cb-vuelto', body);
        if (!box) return;
        U.$$('.bill', body).forEach((b) => b.classList.toggle('on',
          (b.dataset.b === 'exacto' && U.num(c.recibido) === total) || U.num(b.dataset.b) === U.num(c.recibido)));
        if (c.recibido === '') { box.className = 'vuelto'; box.innerHTML = '<span>Vuelto</span><b>—</b>'; return; }
        const v = vuelto();
        box.className = 'vuelto ' + (v < 0 ? 'falta' : 'ok');
        box.innerHTML = v < 0 ? `<span>Falta</span><b>${U.money(-v)}</b>` : `<span>Vuelto</span><b>${U.money(v)}</b>`;
      };
      if (rec) {
        rec.addEventListener('input', () => { c.recibido = rec.value; pintarVuelto(); });
        rec.addEventListener('keydown', (e) => { if (e.key === 'Enter') U.$('#cb-next', foot).click(); });
        U.$$('.bill', body).forEach((b) => b.onclick = () => {
          c.recibido = b.dataset.b === 'exacto' ? U.moneyInput(total) : U.moneyInput(b.dataset.b);
          rec.value = c.recibido; pintarVuelto();
        });
        pintarVuelto();
      }
      U.$('#cb-next', foot).onclick = () => {
        if (c.metodo === 'Efectivo') {
          if (c.recibido === '') { U.$('#cb-err', body).textContent = 'Elige un billete, “Exacto” o escribe el monto.'; return; }
          if (vuelto() < 0) { U.$('#cb-err', body).textContent = `Faltan ${U.money(-vuelto())}.`; return; }
        }
        paso2();
      };
    }

    /* Paso 2: cliente y guardar */
    function paso2() {
      const ef = c.metodo === 'Efectivo';
      body.innerHTML = `
        <div class="cobro-mini"><span>Total <b>${U.money(total)}</b></span><span>${U.esc(c.metodo)}</span>
          ${ef ? `<span>Recibido <b>${U.money(U.num(c.recibido))}</b></span><span>Vuelto <b class="ok-t">${U.money(vuelto())}</b></span>` : ''}</div>
        <div style="display:flex;align-items:center;gap:8px;margin-bottom:10px">
          <b style="flex:1">Datos del cliente</b>
          <button type="button" class="chip" id="cl-cf">Consumidor final</button></div>
        <label class="field"><span>Nombre</span><input id="cl-nombre" value="${U.esc(c.cliente.nombre)}" placeholder="Buscar o escribir nombre…" autocomplete="off"></label>
        <div id="cl-sug" class="sugs"></div>
        <div class="grid2">
          <label class="field"><span>WhatsApp</span><input id="cl-wa" inputmode="tel" value="${U.esc(c.cliente.whatsapp)}" placeholder="0991234567" autocomplete="off"></label>
          <label class="field"><span>Cédula / RUC <em>(opcional)</em></span><input id="cl-ced" inputmode="numeric" value="${U.esc(c.cliente.cedulaRuc)}" autocomplete="off"></label>
        </div>
        <div id="cl-info"></div>
        <p class="form-error" id="cl-err" style="color:var(--bad)"></p>`;
      foot.innerHTML = `<button class="btn btn-ghost" id="cb-back" style="flex:0 0 auto">← Atrás</button>
        <button class="btn btn-gold btn-lg" id="cb-save">${U.icon('check')} GUARDAR NOTA DE VENTA</button>`;

      const nombre = U.$('#cl-nombre', body), wa = U.$('#cl-wa', body), ced = U.$('#cl-ced', body);
      const info = () => {
        const cl = c.cliente.id && (st.clientes || []).find((x) => x.Id === c.cliente.id);
        U.$('#cl-info', body).innerHTML = cl ? `<div class="cl-badge">${U.icon('user')}<span>Cliente registrado · ${cl.Compras} ${cl.Compras === 1 ? 'compra' : 'compras'} · ${U.money(cl.Total)} en total</span>
          <button type="button" class="btn btn-sm btn-ghost" id="cl-otro">Otro cliente</button></div>` : '';
        const o = U.$('#cl-otro', body);
        if (o) o.onclick = () => { c.cliente = { id: '', nombre: '', whatsapp: '', cedulaRuc: '' }; paso2(); U.$('#cl-nombre', body).focus(); };
      };
      const sugerir = () => {
        const box = U.$('#cl-sug', body);
        if (c.cliente.id || !st.clientes) { box.innerHTML = ''; return; }
        const tn = U.norm(nombre.value).split(/\s+/).filter(Boolean);
        const dw = wa.value.replace(/\D/g, ''), dc = ced.value.replace(/\D/g, '');
        if (!tn.length && dw.length < 4 && dc.length < 4) { box.innerHTML = ''; return; }
        const res = st.clientes.filter((x) =>
          (tn.length && tn.every((t) => U.norm(x.Nombre).includes(t))) ||
          (dw.length >= 4 && String(x.WhatsApp).replace(/\D/g, '').includes(dw)) ||
          (dc.length >= 4 && String(x.CedulaRuc).includes(dc))
        ).sort((a, b) => b.Total - a.Total).slice(0, 4);
        box.innerHTML = res.map((x) => `<button type="button" class="sug" data-id="${U.esc(x.Id)}">
          <span class="avatar sm">${U.esc(U.iniciales(x.Nombre))}</span>
          <span><b>${U.esc(x.Nombre)}</b><small>${U.esc(x.WhatsApp || 'sin WhatsApp')}${x.CedulaRuc ? ' · ' + U.esc(x.CedulaRuc) : ''}</small></span></button>`).join('');
        U.$$('.sug', box).forEach((b) => b.onclick = () => {
          const x = st.clientes.find((y) => y.Id === b.dataset.id);
          c.cliente = { id: x.Id, nombre: x.Nombre, whatsapp: x.WhatsApp, cedulaRuc: x.CedulaRuc };
          nombre.value = x.Nombre; wa.value = x.WhatsApp; ced.value = x.CedulaRuc;
          box.innerHTML = ''; info();
        });
      };
      const sync = () => { c.cliente.nombre = nombre.value; c.cliente.whatsapp = wa.value; c.cliente.cedulaRuc = ced.value; sugerir(); };
      [nombre, wa, ced].forEach((i) => i.addEventListener('input', sync));
      U.$('#cl-cf', body).onclick = () => { c.cliente = { id: '', nombre: '', whatsapp: '', cedulaRuc: '' }; paso2(); };
      info();
      if (!c.cliente.nombre && window.matchMedia('(min-width: 700px)').matches) nombre.focus();

      U.$('#cb-back', foot).onclick = paso1;
      U.$('#cb-save', foot).onclick = async () => {
        const err = U.$('#cl-err', body);
        err.textContent = '';
        const cl = c.cliente;
        const dced = String(cl.cedulaRuc || '').replace(/\D/g, '');
        if (!cl.nombre.trim() && (cl.whatsapp || dced)) { err.textContent = 'Escribe el nombre del cliente.'; nombre.focus(); return; }
        if (cl.whatsapp && !U.waValido(cl.whatsapp)) { err.textContent = 'El WhatsApp no es válido. Ej.: 0991234567'; wa.focus(); return; }
        if (dced && dced.length !== 10 && dced.length !== 13) { err.textContent = 'La cédula debe tener 10 dígitos y el RUC 13.'; ced.focus(); return; }
        const restore = U.busy(U.$('#cb-save', foot), 'Guardando y creando PDF…');
        U.$('#cb-back', foot).disabled = true;
        try {
          const r = await API.call('ventas.crear', {
            items: st.carrito.map((l) => ({ codigo: l.codigo, cantidad: l.cantidad, precio: l.precio })),
            metodo: c.metodo, recibido: c.metodo === 'Efectivo' ? U.num(c.recibido) : total,
            cliente: { id: cl.id, nombre: cl.nombre.trim(), whatsapp: cl.whatsapp.trim(), cedulaRuc: dced }
          });
          r.productos.forEach((p) => { const i = st.productos.findIndex((x) => x.Codigo === p.Codigo); if (i >= 0) st.productos[i] = p; });
          st.carrito = []; guardarCarrito(); st.clientes = null;
          m.close();
          pintarCarrito(); pintarResultados();
          abrirExito(r);
          (r.alertas || []).forEach((a) => App.avisarAlerta(a));
        } catch (ex) {
          err.textContent = ex.message; restore(); U.$('#cb-back', foot).disabled = false;
        }
      };
    }

    paso1();
  }

  /* ---------------- Venta guardada ---------------- */

  function abrirExito(r) {
    const v = r.venta;
    U.modal({
      title: 'Venta guardada',
      body: `
        <div class="exito">
          <div class="exito-ic">${U.icon('check')}</div>
          <h2>Nota de venta N° ${U.esc(v.Numero)}</h2>
          <p>${U.esc(v.Cliente)} · Total <b>${U.money(v.Total)}</b>${v.Metodo === 'Efectivo' ? ` · Vuelto <b>${U.money(v.Vuelto)}</b>` : ' · Transferencia'}</p>
        </div>
        ${r.pdfError ? `<div class="demo-bar" style="background:var(--bad-bg);border-color:#f6c9c6;color:var(--bad)">${U.icon('alert')}<span>${U.esc(r.pdfError)}</span></div>` : ''}
        ${API.demo ? `<div class="demo-bar">${U.icon('info')}<span>Modo demo: el PDF se muestra como vista previa y no se guarda en Drive.</span></div>` : ''}
        <div id="ex-wa"></div>`,
      footer: `<button class="btn btn-ghost" id="ex-pdf">${U.icon('receipt')} ${v.PdfUrl || API.demo ? 'Ver PDF' : 'Reintentar PDF'}</button>
        <button class="btn btn-primary" data-close>${U.icon('plus')} Nueva venta</button>`,
      onMount(el) {
        bloqueWhatsApp(U.$('#ex-wa', el), v);
        U.$('#ex-pdf', el).onclick = async (e) => {
          if (v.PdfUrl || API.demo) return U.verPdfNota(v, r.detalle);
          const restore = U.busy(e.currentTarget, 'Creando PDF…');
          try {
            Object.assign(v, await API.call('ventas.pdf', { numero: v.Numero }));
            restore(); e.currentTarget.innerHTML = U.icon('receipt') + ' Ver PDF';
            bloqueWhatsApp(U.$('#ex-wa', el), v);
            U.toast('PDF creado.');
          } catch (ex) { restore(); U.toast(ex.message, 'err'); }
        };
      }
    });
  }

  /** Botón verde de WhatsApp; si no hay número, deja escribir uno. */
  function bloqueWhatsApp(box, v) {
    if (v.WhatsApp) {
      box.innerHTML = `<a class="btn btn-wa btn-lg btn-block" href="${U.waLink(v.WhatsApp, U.msgNota(v))}" target="_blank" rel="noopener">
        ${U.icon('whatsapp')} Enviar por WhatsApp a ${U.esc(v.WhatsApp)}</a>`;
      return;
    }
    box.innerHTML = `<div class="field"><span>Enviar por WhatsApp a:</span>
      <div style="display:flex;gap:8px"><input class="input" id="wa-num" inputmode="tel" placeholder="0991234567">
      <button class="btn btn-wa" id="wa-go">${U.icon('whatsapp')}</button></div></div>`;
    U.$('#wa-go', box).onclick = () => {
      const n = U.$('#wa-num', box).value;
      if (!U.waValido(n)) return U.toast('Número de WhatsApp no válido.', 'err');
      window.open(U.waLink(n, U.msgNota(v)), '_blank');
    };
  }

  /* ================= Registro de notas ================= */

  async function renderNotas(el) {
    const n = st.notas;
    el.innerHTML = `
      <div class="search">${U.icon('search')}
        <input id="n-q" type="text" enterkeyhint="search" placeholder="Buscar por N°, cliente, WhatsApp o cédula…" autocomplete="off" value="${U.esc(n.q)}"></div>
      <div class="chips" id="n-per">
        ${[['hoy', 'Hoy'], ['7', '7 días'], ['mes', 'Este mes'], ['todas', 'Todas']].map(([k, t]) =>
          `<button class="chip ${!n.dia && n.periodo === k ? 'on' : ''}" data-p="${k}">${t}</button>`).join('')}
        <label class="chip date-chip ${n.dia ? 'on' : ''}">${U.icon('clock')}<input type="date" id="n-dia" value="${n.dia}" aria-label="Fecha"></label>
      </div>
      <div class="nsum" id="n-sum"></div>
      <div class="plist" id="n-list">${'<div class="skel" style="height:64px"></div>'.repeat(5)}</div>`;
    const q = U.$('#n-q', el);
    q.addEventListener('input', U.debounce(() => { n.q = q.value; cargarNotas(el); }, 300));
    U.$$('[data-p]', el).forEach((b) => b.onclick = () => {
      n.periodo = b.dataset.p; n.dia = ''; U.$('#n-dia', el).value = '';
      U.$$('#n-per .chip', el).forEach((c) => c.classList.toggle('on', c === b));
      cargarNotas(el);
    });
    U.$('#n-dia', el).onchange = (e) => {
      n.dia = e.target.value;
      U.$$('#n-per .chip', el).forEach((c) => c.classList.toggle('on', n.dia ? c.classList.contains('date-chip') : c.dataset.p === n.periodo));
      cargarNotas(el);
    };
    await cargarNotas(el);
  }

  let pedido = 0;
  async function cargarNotas(el) {
    const n = st.notas;
    let desde = '', hasta = '';
    if (n.dia) { desde = hasta = n.dia; }
    else if (n.periodo === 'hoy') { desde = hasta = hoyStr(); }
    else if (n.periodo === '7') { desde = hoyStr(-6); }
    else if (n.periodo === 'mes') { desde = hoyStr().slice(0, 8) + '01'; }
    const mio = ++pedido;
    const r = await API.call('ventas.list', { q: n.q, desde, hasta });
    if (mio !== pedido || !document.body.contains(el)) return;
    U.$('#n-sum', el).innerHTML = `<b>${r.cantidad}</b> ${r.cantidad === 1 ? 'nota' : 'notas'} · Total <b>${U.money(r.total)}</b>`;
    const box = U.$('#n-list', el);
    if (!r.items.length) {
      box.innerHTML = `<div class="card empty">${U.icon('receipt')}<b>Sin notas de venta</b>No hay notas en este periodo${n.q ? ' con esa búsqueda' : ''}.</div>`;
      return;
    }
    box.innerHTML = r.items.map((v) => `
      <button class="nrow" data-n="${U.esc(v.Numero)}">
        <span class="nnum">N° ${U.esc(v.Numero)}</span>
        <span class="ninfo"><b>${U.esc(v.Cliente)}</b><small>${U.fechaHora(v.Fecha)} · ${U.esc(v.Usuario)}</small></span>
        <span class="badge plain ${v.Metodo === 'Efectivo' ? 'ok' : 'blue'}">${U.esc(v.Metodo)}</span>
        <b class="ntot">${U.money(v.Total)}</b>
      </button>`).join('');
    U.$$('.nrow', box).forEach((b) => b.onclick = () => abrirNota(b.dataset.n));
  }

  /** Detalle de una nota (también lo usa Clientes). */
  async function abrirNota(numero) {
    const m = U.modal({ title: 'Nota de venta N° ' + numero, size: 'lg', body: '<div class="skel" style="height:240px"></div>' });
    let r;
    try { r = await API.call('ventas.get', { numero }); }
    catch (ex) { m.el.querySelector('.modal-body').innerHTML = `<p class="form-error">${U.esc(ex.message)}</p>`; return; }
    const v = r.venta;
    const body = m.el.querySelector('.modal-body');
    body.innerHTML = `
      <div class="dgrid">
        <div><small>Fecha</small><b>${U.fechaHora(v.Fecha)}</b></div>
        <div><small>Cliente</small><b>${U.esc(v.Cliente)}</b></div>
        <div><small>WhatsApp</small><b>${U.esc(v.WhatsApp || '—')}</b></div>
        <div><small>Cédula / RUC</small><b>${U.esc(v.CedulaRuc || '—')}</b></div>
      </div>
      <div class="table-wrap"><table class="t">
        <tr><th>Cant.</th><th>Producto</th><th style="text-align:right">P. unit.</th><th style="text-align:right">Total</th></tr>
        ${r.detalle.map((d) => `<tr><td class="num">${U.qtyU(d.Cantidad, d.Unidad)}</td><td>${U.esc(d.Producto)}<br><small class="muted">${U.esc(d.Codigo)}</small></td>
          <td class="num" style="text-align:right">${U.money(d.Precio)}</td><td class="num" style="text-align:right"><b>${U.money(d.Total)}</b></td></tr>`).join('')}
      </table></div>
      <div class="ctotal"><span>Total</span><b>${U.money(v.Total)}</b></div>
      <p class="muted" style="font-size:13px;margin:4px 0 14px">${U.esc(v.Metodo)}${v.Metodo === 'Efectivo' ? ` · Recibido ${U.money(v.Recibido)} · Vuelto ${U.money(v.Vuelto)}` : ''} · Atendió ${U.esc(v.Usuario)}</p>
      <div id="nd-wa"></div>`;
    bloqueWhatsApp(U.$('#nd-wa', body), v);
    const foot = document.createElement('div');
    foot.className = 'modal-foot';
    foot.innerHTML = `<button class="btn btn-ghost" data-close>Cerrar</button>
      <button class="btn btn-primary" id="nd-pdf">${U.icon('receipt')} ${v.PdfUrl || API.demo ? 'Ver PDF' : 'Generar PDF'}</button>`;
    m.el.appendChild(foot);
    U.$('#nd-pdf', foot).onclick = async (e) => {
      if (v.PdfUrl || API.demo) return U.verPdfNota(v, r.detalle);
      const restore = U.busy(e.currentTarget, 'Creando PDF…');
      try {
        Object.assign(v, await API.call('ventas.pdf', { numero: v.Numero }));
        restore(); e.currentTarget.innerHTML = U.icon('receipt') + ' Ver PDF';
        bloqueWhatsApp(U.$('#nd-wa', body), v);
        U.toast('PDF creado.');
      } catch (ex) { restore(); U.toast(ex.message, 'err'); }
    };
  }

  App.register('ventas', { render });
  window.Ventas = { abrirNota };
})();
