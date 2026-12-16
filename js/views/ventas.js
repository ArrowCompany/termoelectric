/**
 * Ventas — punto de venta y registro de notas de venta.
 * Flujo: buscar → Agregar al carrito → cantidad × precio → (más productos) → Cobrar
 *        → descuento → efectivo/transferencia (banco, N°, foto) → pago completo o abono
 *        → entrega → cliente → GUARDAR NOTA DE VENTA
 *        → PDF en Drive + WhatsApp del cliente.
 */
(function () {
  const CART_KEY = 'te_carrito';
  const BILLETES = [5, 10, 20, 50, 100];
  const st = {
    productos: [], clientes: null, q: '',
    carrito: cargarCarrito(),
    notas: { q: '', periodo: 'hoy', dia: '' },
    pedido: null   // pedido del link público que se está vendiendo
  };
  let root = null;

  function cargarCarrito() { try { return JSON.parse(localStorage.getItem(CART_KEY)) || []; } catch (e) { return []; } }
  function guardarCarrito() { localStorage.setItem(CART_KEY, JSON.stringify(st.carrito)); }
  const totalCarrito = () => U.round(st.carrito.reduce((s, l) => s + U.round(l.cantidad * l.precio, 2), 0), 2);
  const prod = (cod) => st.productos.find((p) => p.Codigo === cod);
  const enCarrito = (cod, excepto) => st.carrito.reduce((s, l, i) => s + (l.codigo === cod && i !== excepto ? l.cantidad : 0), 0);

  /* Pedido del link público: lo deja Pedidos → "Pasar a venta" */
  function leerPedido() {
    let p = null;
    try { p = JSON.parse(sessionStorage.getItem('te_pedido_venta')); } catch (e) { p = null; }
    if (p && p.nuevo) { st.carrito = cargarCarrito(); p.nuevo = false; sessionStorage.setItem('te_pedido_venta', JSON.stringify(p)); }
    st.pedido = p;
  }
  function soltarPedido() { st.pedido = null; sessionStorage.removeItem('te_pedido_venta'); pintarPedido(); }
  function pintarPedido() {
    const box = root && U.$('#v-ped', root);
    if (!box) return;
    const p = st.pedido;
    box.innerHTML = p ? `<div class="v-ped">${U.icon('receipt')}<span><b>Pedido N° ${U.esc(p.numero)} · ${U.esc(p.cliente)}</b>
        <small>Paga con ${U.esc(String(p.metodo).toLowerCase())}. Al guardar la nota de venta el pedido queda entregado.</small></span>
        <button class="btn btn-sm btn-ghost" id="v-ped-x">Quitar</button></div>` : '';
    const x = U.$('#v-ped-x', box);
    if (x) x.onclick = soltarPedido;
  }
  const waLocal = (w) => { const d = String(w || '').replace(/\D/g, ''); return d.indexOf('593') === 0 && d.length === 12 ? '0' + d.slice(3) : d; };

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
    if (tab === 'notas') { if (params.per) { st.notas.periodo = params.per; st.notas.dia = ''; } return renderNotas(body); }
    return renderVender(body, params || {});
  }

  /* ---------------- Vender ---------------- */

  async function renderVender(el, params) {
    el.innerHTML = `
      <div class="pos">
        <div class="pos-main">
          <div id="v-ped"></div>
          <div class="search con-cam">${U.icon('search')}
            <input id="v-q" type="text" enterkeyhint="search" placeholder="Buscar producto: gas r410, capacitor…" autocomplete="off" value="${U.esc(st.q)}" aria-label="Buscar producto">
            <button class="icon-btn clear ${st.q ? '' : 'hidden'}" id="v-clear" aria-label="Borrar">${U.icon('close')}</button>
            <label class="icon-btn cam" title="Buscar con una foto del producto" aria-label="Buscar con una foto del producto">${U.icon('camera')}
              <input type="file" id="v-cam" accept="image/*" capture="environment" hidden></label>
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
    const cam = U.$('#v-cam', el);
    cam.onchange = () => { const f = cam.files && cam.files[0]; cam.value = ''; if (f) buscarPorFoto(f); };

    leerPedido();
    pintarPedido();
    st.cargando = true;
    st.productos = await API.call('productos.list').finally(() => { st.cargando = false; });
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
    if (st.cargando && !st.productos.length) return; // sigue el esqueleto hasta que lleguen los productos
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
          ${libre > 0 ? U.icon('cart') + 'Agregar al carrito' : (p.Stock > 0 ? 'En carrito' : 'Agotado')}</button>
      </div>`;
    }).join('') + (lista.length > 40 ? `<p class="muted" style="text-align:center;font-size:13px">Mostrando 40 de ${lista.length}. Escribe más para filtrar.</p>` : '');
    U.$$('[data-cod]', box).forEach((b) => b.onclick = () => abrirCantidad(prod(b.dataset.cod)));
  }

  /* ---------------- Buscar por foto ---------------- */

  function ponerBusqueda(texto) {
    const q = U.$('#v-q', root);
    st.q = texto || '';
    if (q) q.value = st.q;
    const c = U.$('#v-clear', root); if (c) c.classList.toggle('hidden', !st.q);
    pintarResultados();
  }

  async function buscarPorFoto(file) {
    let foto = '';
    const m = U.modal({ title: 'Buscar por foto', body: '<div id="vf"></div>', footer: '<button class="btn btn-ghost" data-close>Cerrar</button>' });
    const box = U.$('#vf', m.el);
    box.innerHTML = `<div class="vf-wait"><span class="spin"></span><b>Reconociendo el producto…</b><small class="muted">Tarda unos segundos.</small></div>`;
    try {
      foto = await U.comprimirImagen(file, 1100, 0.8);
      box.insertAdjacentHTML('afterbegin', `<img class="vf-foto" src="${foto}" alt="Foto del producto">`);
      const r = await API.call('ventas.foto.buscar', { imagen: foto });
      const encontrados = r.productos.map((x) => ({ p: prod(x.codigo), confianza: x.confianza })).filter((x) => x.p);
      const otra = `<label class="btn btn-ghost btn-block">${U.icon('camera')} Tomar otra foto
        <input type="file" accept="image/*" capture="environment" hidden data-otra></label>`;
      box.innerHTML = `<img class="vf-foto" src="${foto}" alt="Foto del producto">
        ${r.descripcion ? `<p class="vf-desc">Parece: <b>${U.esc(r.descripcion)}</b></p>` : ''}
        ${encontrados.length ? `<p class="muted" style="margin:0 0 8px">Toca el producto correcto:</p>
          <div class="vf-list">${encontrados.map(({ p, confianza }, i) => {
            const libre = U.round(p.Stock - enCarrito(p.Codigo), 3);
            const nivel = confianza >= 75 ? 'ok' : confianza >= 45 ? 'bajo' : 'agotado';
            return `<button class="vf-row ${i === 0 && confianza >= 75 ? 'top' : ''}" data-cod="${U.esc(p.Codigo)}" ${libre > 0 ? '' : 'disabled'}>
              ${thumb(p)}
              <span class="vf-info"><b>${U.esc(p.Nombre)}</b>
                <small>${U.esc(p.Codigo)} · ${U.money(p.Precio)}/${U.uni(p.Unidad)} · ${libre > 0 ? 'quedan ' + U.qtyU(libre, p.Unidad) : (p.Stock > 0 ? 'ya está en el carrito' : 'agotado')}</small></span>
              <span class="badge ${nivel}">${confianza >= 75 ? 'Muy parecido' : confianza >= 45 ? 'Parecido' : 'Poco parecido'}</span>
            </button>`;
          }).join('')}</div>`
          : `<div class="card empty" style="margin:0">${U.icon('search')}<b>No está en el inventario</b>No encontré un producto parecido en tu inventario.</div>`}
        <div class="vf-acc">
          ${r.busqueda ? `<button class="btn btn-ghost btn-block" data-buscar>${U.icon('search')} Buscar “${U.esc(r.busqueda)}”</button>` : ''}
          ${otra}
        </div>`;
      U.$$('[data-cod]', box).forEach((b) => b.onclick = () => { m.close(); abrirCantidad(prod(b.dataset.cod)); });
      const bb = U.$('[data-buscar]', box); if (bb) bb.onclick = () => { m.close(); ponerBusqueda(r.busqueda); };
    } catch (ex) {
      box.innerHTML = `${foto ? `<img class="vf-foto" src="${foto}" alt="">` : ''}
        <div class="card empty" style="margin:0">${U.icon('alert')}<b>No se pudo buscar</b>${U.esc(ex.message)}</div>
        <div class="vf-acc"><label class="btn btn-ghost btn-block">${U.icon('camera')} Intentar con otra foto
          <input type="file" accept="image/*" capture="environment" hidden data-otra></label></div>`;
    }
    const o = U.$('[data-otra]', box);
    if (o) o.onchange = () => { const f = o.files && o.files[0]; if (f) { m.close(); buscarPorFoto(f); } };
  }

  function lineasHtml() {
    if (!st.carrito.length) {
      return `<div class="empty" style="padding:26px 10px">${U.icon('cart')}<b>Carrito vacío</b>Busca un producto y toca “Agregar al carrito”.</div>`;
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
      aside.innerHTML = `<h3 class="card-title">${U.icon('cart')} Carrito<span class="sp"></span>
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
      title: 'Carrito',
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
      title: editando ? 'Editar producto' : 'Agregar al carrito',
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
        <button class="btn btn-primary" id="q-ok">${editando ? 'Actualizar' : U.icon('cart') + ' Agregar al carrito'}</button>`,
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
          if (!editando) U.toast(`Agregado al carrito: ${U.qtyU(c, p.Unidad)} de ${p.Nombre} = ${U.money(c * pr)}`, 'ok', 2000);
          const q = U.$('#v-q', root);
          if (q && window.matchMedia('(min-width: 1000px)').matches) { q.select(); q.focus(); }
        };
        U.$('#q-ok', el).onclick = ok;
        [cant, precio].forEach((i) => i.addEventListener('keydown', (e) => { if (e.key === 'Enter') ok(); }));
      }
    });
  }

  /* ---------------- Datos de transferencia (venta y abonos) ---------------- */

  const BANCOS = ['Pichincha', 'Guayaquil', 'Pacífico', 'Produbanco', 'Bolivariano', 'Internacional',
    'Austro', 'Machala', 'Loja', 'JEP', 'Jardín Azuayo', 'Banco del Barrio / Deuna', 'Otro'];

  /** Campos: banco, N° de transferencia y foto del comprobante. t = { banco, num, foto } */
  function transferenciaHtml(t) {
    return `<div class="trf">
      <div class="grid2">
        <label class="field"><span>Banco</span>
          <select id="tr-banco"><option value="">Elegir banco…</option>
            ${BANCOS.map((b) => `<option ${t.banco === b ? 'selected' : ''}>${U.esc(b)}</option>`).join('')}</select></label>
        <label class="field"><span>N° de transferencia</span>
          <input id="tr-num" inputmode="numeric" autocomplete="off" placeholder="Ej.: 123456789" value="${U.esc(t.num)}"></label>
      </div>
      <div class="trf-foto">
        <div class="thumb" id="tr-thumb">${t.foto ? `<img src="${t.foto}" alt="Comprobante">` : U.icon('camera')}</div>
        <div style="flex:1;min-width:0"><b>Foto del comprobante</b><small>${t.foto ? 'Foto lista ✓' : 'Captura del banco o foto del voucher'}</small></div>
        <label class="btn btn-ghost btn-sm">${U.icon('camera')} ${t.foto ? 'Cambiar' : 'Subir foto'}<input type="file" accept="image/*" id="tr-file" hidden></label>
      </div></div>`;
  }

  function bindTransferencia(box, t, alCambiarFoto) {
    U.$('#tr-banco', box).onchange = (e) => { t.banco = e.target.value; };
    U.$('#tr-num', box).oninput = (e) => { t.num = e.target.value; };
    U.$('#tr-file', box).onchange = async (e) => {
      const f = e.target.files[0]; if (!f) return;
      try {
        t.foto = await U.comprimirImagen(f, API.demo ? 700 : 1400, 0.8);
        if (alCambiarFoto) alCambiarFoto();
      } catch (ex) { U.toast(ex.message, 'err'); }
    };
  }

  function validarTransferencia(t) {
    if (!t.banco) return 'Elige el banco de la transferencia.';
    if (!String(t.num).trim()) return 'Escribe el N° de transferencia.';
    return '';
  }

  /* ---------------- Cobro (2 pasos) ---------------- */

  async function abrirCobro() {
    if (!st.carrito.length) return;
    const subtotal = totalCarrito();
    const c = {
      metodo: 'Efectivo', tipo: 'completo', recibido: '', monto: '', desc: '', descTipo: '$',
      tr: { banco: '', num: '', foto: '' }, entrega: 'Entregado',
      cliente: { id: '', nombre: '', whatsapp: '', cedulaRuc: '' }
    };
    if (st.pedido) {
      c.metodo = st.pedido.metodo === 'Transferencia' ? 'Transferencia' : 'Efectivo';
      c.cliente = { id: '', nombre: st.pedido.cliente || '', whatsapp: waLocal(st.pedido.whatsapp), cedulaRuc: '' };
    }
    if (!st.clientes) API.call('clientes.list').then((r) => { st.clientes = r; }).catch(() => { st.clientes = []; });

    const m = U.modal({ title: 'Cobrar', body: '<div id="cb-body"></div>', footer: '<div id="cb-foot" style="display:contents"></div>' });
    const body = U.$('#cb-body', m.el), foot = U.$('#cb-foot', m.el);

    const descuento = () => {
      const x = U.num(c.desc);
      return U.round(c.descTipo === '%' ? subtotal * x / 100 : x, 2);
    };
    const total = () => U.round(subtotal - descuento(), 2);
    const abono = () => U.round(U.num(c.monto), 2);
    const saldo = () => U.round(total() - (c.tipo === 'abono' ? abono() : total()), 2);
    const vuelto = () => U.round(U.num(c.recibido) - total(), 2);

    /* Paso 1: descuento y pago */
    function paso1() {
      const ef = c.metodo === 'Efectivo', ab = c.tipo === 'abono';
      body.innerHTML = `
        <div class="cobro-total"><small>Total a cobrar</small><b id="cb-total"></b><span id="cb-sub"></span></div>
        <label class="field"><span>Descuento <em>(opcional)</em></span>
          <div class="desc-row">
            <div class="seg mini" id="cb-dt"><button type="button" data-t="$" class="${c.descTipo === '$' ? 'on' : ''}">$</button><button type="button" data-t="%" class="${c.descTipo === '%' ? 'on' : ''}">%</button></div>
            <input id="cb-desc" inputmode="decimal" placeholder="0" value="${U.esc(c.desc)}" autocomplete="off">
          </div></label>
        <div class="seg" id="cb-met">
          <button type="button" data-m="Efectivo" class="${ef ? 'on' : ''}">${U.icon('dollar')}Efectivo</button>
          <button type="button" data-m="Transferencia" class="${!ef ? 'on' : ''}">${U.icon('refresh')}Transferencia</button>
        </div>
        <div class="seg" id="cb-tipo">
          <button type="button" data-t="completo" class="${!ab ? 'on' : ''}">Pago completo</button>
          <button type="button" data-t="abono" class="${ab ? 'on' : ''}">Abono (deja saldo)</button>
        </div>
        ${ab ? `
          <label class="field"><span>¿Cuánto abona ahora?</span>
            <div class="prefix"><i>$</i><input id="cb-monto" inputmode="decimal" placeholder="0,00" value="${U.esc(c.monto)}" autocomplete="off"></div></label>
          <div class="vuelto falta" id="cb-saldo"></div>`
        : ef ? `
          <div class="field"><span>¿Con cuánto paga?</span>
            <div class="bills">${BILLETES.map((b) => `<button type="button" class="bill" data-b="${b}">$${b}</button>`).join('')}
            <button type="button" class="bill exact" data-b="exacto">Exacto</button></div></div>
          <label class="field"><span>Monto recibido</span>
            <div class="prefix"><i>$</i><input id="cb-rec" inputmode="decimal" placeholder="0,00" value="${U.esc(c.recibido)}"></div></label>
          <div class="vuelto" id="cb-vuelto"></div>`
        : `<div class="demo-bar" style="margin:0 0 12px">${U.icon('info')}<span>Confirma que la transferencia de <b id="cb-trtot"></b> llegó a la cuenta antes de guardar.</span></div>`}
        ${!ef ? `<div id="cb-tr">${transferenciaHtml(c.tr)}</div>` : ''}
        <p class="form-error" id="cb-err" style="color:var(--bad)"></p>`;
      foot.innerHTML = `<button class="btn btn-ghost" data-close>Cancelar</button><button class="btn btn-primary" id="cb-next">Continuar →</button>`;

      const refrescar = () => {
        const d = descuento(), t = total();
        U.$('#cb-total', body).textContent = U.money(t);
        U.$('#cb-sub', body).innerHTML = d > 0
          ? `Subtotal ${U.money(subtotal)} · Descuento <b class="desc-t">− ${U.money(d)}</b>`
          : `${st.carrito.length} ${st.carrito.length === 1 ? 'producto' : 'productos'}`;
        const trt = U.$('#cb-trtot', body); if (trt) trt.textContent = U.money(t);
        U.$$('.bill', body).forEach((b) => {
          if (b.dataset.b !== 'exacto') b.disabled = U.num(b.dataset.b) < t;
          b.classList.toggle('on', c.recibido !== '' && ((b.dataset.b === 'exacto' && U.num(c.recibido) === t) || U.num(b.dataset.b) === U.num(c.recibido)));
        });
        const vb = U.$('#cb-vuelto', body);
        if (vb) {
          if (c.recibido === '') { vb.className = 'vuelto'; vb.innerHTML = '<span>Vuelto</span><b>—</b>'; }
          else {
            const v = vuelto();
            vb.className = 'vuelto ' + (v < 0 ? 'falta' : 'ok');
            vb.innerHTML = v < 0 ? `<span>Falta</span><b>${U.money(-v)}</b>` : `<span>Vuelto</span><b>${U.money(v)}</b>`;
          }
        }
        const sb = U.$('#cb-saldo', body);
        if (sb) sb.innerHTML = `<span>Queda debiendo</span><b>${U.money(Math.max(0, saldo()))}</b>`;
      };

      U.$$('#cb-dt button', body).forEach((b) => b.onclick = () => { c.descTipo = b.dataset.t; paso1(); });
      const di = U.$('#cb-desc', body);
      di.addEventListener('input', () => { c.desc = di.value; refrescar(); });
      U.$$('#cb-met button', body).forEach((b) => b.onclick = () => { c.metodo = b.dataset.m; paso1(); });
      U.$$('#cb-tipo button', body).forEach((b) => b.onclick = () => { c.tipo = b.dataset.t; paso1(); });
      const rec = U.$('#cb-rec', body);
      if (rec) {
        rec.addEventListener('input', () => { c.recibido = rec.value; refrescar(); });
        rec.addEventListener('keydown', (e) => { if (e.key === 'Enter') U.$('#cb-next', foot).click(); });
        U.$$('.bill', body).forEach((b) => b.onclick = () => {
          c.recibido = b.dataset.b === 'exacto' ? U.moneyInput(total()) : U.moneyInput(b.dataset.b);
          rec.value = c.recibido; refrescar();
        });
      }
      const mo = U.$('#cb-monto', body);
      if (mo) mo.addEventListener('input', () => { c.monto = mo.value; refrescar(); });
      const trBox = U.$('#cb-tr', body);
      if (trBox) {
        const repintarFoto = () => { trBox.innerHTML = transferenciaHtml(c.tr); bindTransferencia(trBox, c.tr, repintarFoto); };
        bindTransferencia(trBox, c.tr, repintarFoto);
      }
      refrescar();

      U.$('#cb-next', foot).onclick = () => {
        const err = U.$('#cb-err', body);
        const d = descuento();
        if (d < 0) { err.textContent = 'El descuento no puede ser negativo.'; return; }
        if (d > subtotal) { err.textContent = 'El descuento es mayor que el subtotal.'; return; }
        if (c.tipo === 'abono') {
          if (c.monto === '') { err.textContent = 'Escribe cuánto abona (puede ser 0).'; return; }
          if (abono() < 0) { err.textContent = 'El abono no puede ser negativo.'; return; }
          if (abono() >= total()) { err.textContent = 'El abono cubre todo: elige “Pago completo”.'; return; }
        } else if (c.metodo === 'Efectivo') {
          if (c.recibido === '') { err.textContent = 'Elige un billete, “Exacto” o escribe el monto.'; return; }
          if (vuelto() < 0) { err.textContent = `Faltan ${U.money(-vuelto())}.`; return; }
        }
        if (c.metodo === 'Transferencia' && (c.tipo === 'completo' || abono() > 0)) {
          const e2 = validarTransferencia(c.tr); if (e2) { err.textContent = e2; return; }
        }
        paso2();
      };
    }

    /* Paso 2: cliente, entrega y guardar */
    function paso2() {
      const ef = c.metodo === 'Efectivo', ab = c.tipo === 'abono';
      const pend = () => c.entrega === 'Pendiente' || ab;
      body.innerHTML = `
        <div class="cobro-mini"><span>Total <b>${U.money(total())}</b></span><span>${U.esc(c.metodo)}</span>
          ${ab ? `<span>Abona <b>${U.money(abono())}</b></span><span>Saldo <b class="bad-t">${U.money(saldo())}</b></span>`
            : ef ? `<span>Recibido <b>${U.money(U.num(c.recibido))}</b></span><span>Vuelto <b class="ok-t">${U.money(vuelto())}</b></span>` : ''}
          ${descuento() > 0 ? `<span>Desc. <b class="desc-t">− ${U.money(descuento())}</b></span>` : ''}</div>
        <div class="field"><span>Entrega del producto</span>
          <div class="seg" id="cb-ent" style="margin:0">
            <button type="button" data-e="Entregado" class="${c.entrega === 'Entregado' ? 'on in' : ''}">${U.icon('check')}Entregado</button>
            <button type="button" data-e="Pendiente" class="${c.entrega === 'Pendiente' ? 'on out' : ''}">${U.icon('clock')}Pendiente</button>
          </div></div>
        <div style="display:flex;align-items:center;gap:8px;margin-bottom:10px">
          <b style="flex:1">Datos del cliente</b>
          ${pend() ? '' : '<button type="button" class="chip" id="cl-cf">Consumidor final</button>'}</div>
        ${pend() ? `<div class="demo-bar" style="margin:0 0 10px">${U.icon('info')}<span>Queda ${ab ? 'saldo' : 'entrega'} pendiente: escribe el nombre y el WhatsApp del cliente.</span></div>` : ''}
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

      U.$$('#cb-ent button', body).forEach((b) => b.onclick = () => { c.entrega = b.dataset.e; paso2(); });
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
      const cf = U.$('#cl-cf', body);
      if (cf) cf.onclick = () => { c.cliente = { id: '', nombre: '', whatsapp: '', cedulaRuc: '' }; paso2(); };
      info();
      if (!c.cliente.nombre && window.matchMedia('(min-width: 700px)').matches) nombre.focus();

      U.$('#cb-back', foot).onclick = paso1;
      U.$('#cb-save', foot).onclick = async () => {
        const err = U.$('#cl-err', body);
        err.textContent = '';
        const cl = c.cliente;
        const dced = String(cl.cedulaRuc || '').replace(/\D/g, '');
        if (pend() && !cl.nombre.trim()) { err.textContent = 'Escribe el nombre del cliente (queda pendiente).'; nombre.focus(); return; }
        if (!cl.nombre.trim() && (cl.whatsapp || dced)) { err.textContent = 'Escribe el nombre del cliente.'; nombre.focus(); return; }
        if (cl.whatsapp && !U.waValido(cl.whatsapp)) { err.textContent = 'El WhatsApp no es válido. Ej.: 0991234567'; wa.focus(); return; }
        if (dced && dced.length !== 10 && dced.length !== 13) { err.textContent = 'La cédula debe tener 10 dígitos y el RUC 13.'; ced.focus(); return; }
        const trf = c.metodo === 'Transferencia';
        const restore = U.busy(U.$('#cb-save', foot), trf && c.tr.foto ? 'Guardando, subiendo foto y PDF…' : 'Guardando y creando PDF…');
        U.$('#cb-back', foot).disabled = true;
        try {
          const r = await API.call('ventas.crear', {
            items: st.carrito.map((l) => ({ codigo: l.codigo, cantidad: l.cantidad, precio: l.precio })),
            descuento: descuento(), metodo: c.metodo,
            recibido: c.metodo === 'Efectivo' && c.tipo === 'completo' ? U.num(c.recibido) : total(),
            abono: c.tipo === 'abono', monto: abono(), entrega: c.entrega,
            banco: trf ? c.tr.banco : '', numTransferencia: trf ? String(c.tr.num).trim() : '',
            comprobante: trf ? c.tr.foto : '',
            cliente: { id: cl.id, nombre: cl.nombre.trim(), whatsapp: cl.whatsapp.trim(), cedulaRuc: dced },
            pedidoId: st.pedido ? st.pedido.id : ''
          });
          if (st.pedido) soltarPedido();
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

  function resumenPago(v) {
    const partes = [`Total <b>${U.money(v.Total)}</b>`];
    if (v.Descuento > 0) partes.push(`Desc. <b>− ${U.money(v.Descuento)}</b>`);
    if (v.Saldo > 0) partes.push(`Abonó <b>${U.money(v.Pagado)}</b>`, `<span class="bad-t">Saldo <b>${U.money(v.Saldo)}</b></span>`);
    else if (v.Metodo === 'Efectivo') partes.push(`Vuelto <b>${U.money(v.Vuelto)}</b>`);
    else partes.push('Transferencia' + (v.Banco ? ' · ' + U.esc(v.Banco) : ''));
    return partes.join(' · ');
  }

  function abrirExito(r) {
    const v = r.venta;
    U.modal({
      title: 'Venta guardada',
      body: `
        <div class="exito">
          <div class="exito-ic">${U.icon('check')}</div>
          <h2>Nota de venta N° ${U.esc(v.Numero)}</h2>
          <p>${U.esc(v.Cliente)}</p>
          <p>${resumenPago(v)}</p>
          ${estadoBadges(v, true)}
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

  /** Etiquetas de estado: saldo pendiente y entrega pendiente. */
  function estadoBadges(v, centrado) {
    const b = [];
    if (v.Saldo > 0) b.push(`<span class="badge plain agotado">Saldo ${U.money(v.Saldo)}</span>`);
    if (v.Entrega === 'Pendiente') b.push('<span class="badge plain bajo">Por entregar</span>');
    if (!b.length) return '';
    return `<div class="nbadges" ${centrado ? 'style="justify-content:center;margin-top:8px"' : ''}>${b.join('')}</div>`;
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
        ${[['pend', 'Pendientes'], ['hoy', 'Hoy'], ['7', '7 días'], ['mes', 'Este mes'], ['todas', 'Todas']].map(([k, t]) =>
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
    const pendientes = !n.dia && n.periodo === 'pend';
    const mio = ++pedido;
    const r = await API.call('ventas.list', { q: n.q, desde, hasta, pendientes });
    if (mio !== pedido || !document.body.contains(el)) return;
    U.$('#n-sum', el).innerHTML = `<b>${r.cantidad}</b> ${r.cantidad === 1 ? 'nota' : 'notas'} · Total <b>${U.money(r.total)}</b>` +
      (r.saldo > 0 ? ` · <span class="bad-t">Por cobrar <b>${U.money(r.saldo)}</b></span>` : '');
    const box = U.$('#n-list', el);
    if (!r.items.length) {
      box.innerHTML = `<div class="card empty">${U.icon('receipt')}<b>Sin notas de venta</b>${pendientes ? 'No hay notas con saldo o entrega pendiente. ✓' : `No hay notas en este periodo${n.q ? ' con esa búsqueda' : ''}.`}</div>`;
      return;
    }
    box.innerHTML = r.items.map((v) => `
      <button class="nrow" data-n="${U.esc(v.Numero)}">
        <span class="nnum">N° ${U.esc(v.Numero)}</span>
        <span class="ninfo"><b>${U.esc(v.Cliente)}</b><small>${U.fechaHora(v.Fecha)} · ${U.esc(v.Usuario)}</small>${estadoBadges(v)}</span>
        <span class="badge plain ${v.Metodo === 'Efectivo' ? 'ok' : 'blue'}">${U.esc(v.Metodo)}</span>
        <b class="ntot">${U.money(v.Total)}</b>
      </button>`).join('');
    U.$$('.nrow', box).forEach((b) => b.onclick = () => abrirNota(b.dataset.n));
  }

  /** Detalle de una nota (también lo usa Clientes). */
  async function abrirNota(numero, alCambiar) {
    const m = U.modal({ title: 'Nota de venta N° ' + numero, size: 'lg', body: '<div class="skel" style="height:240px"></div>' });
    let r;
    try { r = await API.call('ventas.get', { numero }); }
    catch (ex) { m.el.querySelector('.modal-body').innerHTML = `<p class="form-error">${U.esc(ex.message)}</p>`; return; }
    const body = m.el.querySelector('.modal-body');
    const foot = document.createElement('div');
    foot.className = 'modal-foot';
    m.el.appendChild(foot);

    const pintar = () => {
      const v = r.venta;
      const abonos = r.abonos || [];
      body.innerHTML = `
        ${estadoBadges(v)}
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
        ${v.Descuento > 0 ? `<div class="srow"><span>Subtotal</span><b>${U.money(v.Subtotal)}</b></div>
          <div class="srow"><span>Descuento</span><b class="desc-t">− ${U.money(v.Descuento)}</b></div>` : ''}
        <div class="ctotal"><span>Total</span><b>${U.money(v.Total)}</b></div>
        <div class="pagobox">
          <div class="srow"><span>Forma de pago</span><b>${U.esc(v.Metodo)}${v.Banco ? ' · ' + U.esc(v.Banco) : ''}</b></div>
          ${v.NumTransferencia ? `<div class="srow"><span>N° de transferencia</span><b>${U.esc(v.NumTransferencia)}</b></div>` : ''}
          ${v.ComprobanteUrl ? `<div class="srow"><span>Comprobante</span><a href="${U.esc(v.ComprobanteUrl)}" target="_blank" rel="noopener">${U.icon('camera')} Ver foto</a></div>` : ''}
          ${v.Metodo === 'Efectivo' && v.Saldo <= 0 && !abonos.length ? `<div class="srow"><span>Recibido · Vuelto</span><b>${U.money(v.Recibido)} · ${U.money(v.Vuelto)}</b></div>` : ''}
          <div class="srow"><span>Pagado</span><b>${U.money(v.Pagado)}</b></div>
          <div class="srow"><span>Saldo pendiente</span><b class="${v.Saldo > 0 ? 'bad-t' : 'ok-t'}">${v.Saldo > 0 ? U.money(v.Saldo) : 'Pagado ✓'}</b></div>
          <div class="srow"><span>Entrega</span><b class="${v.Entrega === 'Pendiente' ? 'bad-t' : 'ok-t'}">${v.Entrega === 'Pendiente' ? 'Pendiente' : 'Entregado ✓' + (v.FechaEntrega ? ' · ' + U.fechaHora(v.FechaEntrega) : '')}</b></div>
          <div class="srow"><span>Atendió</span><b>${U.esc(v.Usuario)}</b></div>
        </div>
        ${abonos.length ? `<h4 class="sub-h">Abonos</h4><div class="abonos">${abonos.map((a) => `
          <div class="abono"><span><b>${U.money(a.Monto)}</b><small>${U.fechaHora(a.Fecha)} · ${U.esc(a.Metodo)}${a.Banco ? ' · ' + U.esc(a.Banco) : ''}${a.NumTransferencia ? ' · N° ' + U.esc(a.NumTransferencia) : ''} · ${U.esc(a.Usuario)}</small></span>
            ${a.ComprobanteUrl ? `<a class="btn btn-sm btn-ghost" href="${U.esc(a.ComprobanteUrl)}" target="_blank" rel="noopener">${U.icon('camera')} Foto</a>` : ''}</div>`).join('')}</div>` : ''}
        ${v.Saldo > 0 || v.Entrega === 'Pendiente' ? `<div class="nacciones">
          ${v.Saldo > 0 ? `<button class="btn btn-gold" id="nd-abono">${U.icon('dollar')} Registrar abono</button>` : ''}
          ${v.Entrega === 'Pendiente' ? `<button class="btn btn-primary" id="nd-entregar">${U.icon('check')} Marcar entregado</button>` : ''}</div>` : ''}
        <div id="nd-wa"></div>`;
      bloqueWhatsApp(U.$('#nd-wa', body), v);
      foot.innerHTML = `<button class="btn btn-ghost" data-close>Cerrar</button>
        <button class="btn btn-primary" id="nd-pdf">${U.icon('receipt')} ${v.PdfUrl || API.demo ? 'Ver PDF' : 'Generar PDF'}</button>`;
      U.$('#nd-pdf', foot).onclick = async (e) => {
        if (v.PdfUrl || API.demo) return U.verPdfNota(v, r.detalle);
        const restore = U.busy(e.currentTarget, 'Creando PDF…');
        try {
          Object.assign(v, await API.call('ventas.pdf', { numero: v.Numero }));
          U.toast('PDF creado.'); pintar();
        } catch (ex) { restore(); U.toast(ex.message, 'err'); }
      };
      const actualizado = (nr) => {
        r = nr; pintar();
        if (nr.aviso) U.toast(nr.aviso, 'warn', 6000);
        if (alCambiar) alCambiar();
        const lista = U.$('#n-list'); if (lista && root) cargarNotas(U.$('#v-body', root));
      };
      const bAb = U.$('#nd-abono', body);
      if (bAb) bAb.onclick = () => abrirAbono(v, actualizado);
      const bEn = U.$('#nd-entregar', body);
      if (bEn) bEn.onclick = async () => {
        if (!await U.confirm(`¿Marcar la nota N° ${v.Numero} como entregada?`, { ok: 'Entregado' })) return;
        const restore = U.busy(bEn, 'Guardando…');
        try { actualizado(await API.call('ventas.entregar', { numero: v.Numero })); U.toast('Nota marcada como entregada.'); }
        catch (ex) { restore(); U.toast(ex.message, 'err'); }
      };
    };
    pintar();
  }

  /** Registrar un abono a una nota con saldo. */
  function abrirAbono(v, alGuardar) {
    const a = { metodo: 'Efectivo', monto: '', tr: { banco: '', num: '', foto: '' } };
    const m = U.modal({ title: 'Abono · Nota N° ' + v.Numero, body: '<div id="ab-body"></div>',
      footer: `<button class="btn btn-ghost" data-close>Cancelar</button><button class="btn btn-gold" id="ab-ok">${U.icon('check')} Guardar abono</button>` });
    const body = U.$('#ab-body', m.el);
    const pintar = () => {
      const ef = a.metodo === 'Efectivo';
      body.innerHTML = `
        <div class="cobro-total"><small>Saldo pendiente</small><b>${U.money(v.Saldo)}</b><span>${U.esc(v.Cliente)} · Total ${U.money(v.Total)} · Pagado ${U.money(v.Pagado)}</span></div>
        <div class="seg" id="ab-met">
          <button type="button" data-m="Efectivo" class="${ef ? 'on' : ''}">${U.icon('dollar')}Efectivo</button>
          <button type="button" data-m="Transferencia" class="${!ef ? 'on' : ''}">${U.icon('refresh')}Transferencia</button></div>
        <label class="field"><span>Monto del abono</span>
          <div style="display:flex;gap:8px"><div class="prefix" style="flex:1"><i>$</i><input id="ab-monto" inputmode="decimal" placeholder="0,00" value="${U.esc(a.monto)}" autocomplete="off"></div>
          <button type="button" class="btn btn-ghost" id="ab-todo">Todo el saldo</button></div></label>
        <div class="vuelto" id="ab-queda"></div>
        ${!ef ? `<div id="ab-tr" style="margin-top:12px">${transferenciaHtml(a.tr)}</div>` : ''}
        <p class="form-error" id="ab-err" style="color:var(--bad)"></p>`;
      const mo = U.$('#ab-monto', body);
      const queda = () => {
        const q = U.round(v.Saldo - U.num(a.monto), 2);
        const box = U.$('#ab-queda', body);
        box.className = 'vuelto ' + (q > 0 ? 'falta' : 'ok');
        box.innerHTML = q > 0 ? `<span>Queda debiendo</span><b>${U.money(q)}</b>` : `<span>${q < 0 ? 'Supera el saldo' : 'Nota pagada'}</span><b>${q < 0 ? U.money(-q) : '✓'}</b>`;
      };
      mo.addEventListener('input', () => { a.monto = mo.value; queda(); });
      U.$('#ab-todo', body).onclick = () => { a.monto = U.moneyInput(v.Saldo); mo.value = a.monto; queda(); };
      U.$$('#ab-met button', body).forEach((b) => b.onclick = () => { a.metodo = b.dataset.m; pintar(); });
      const trBox = U.$('#ab-tr', body);
      if (trBox) bindTransferencia(trBox, a.tr, pintar);
      queda();
    };
    pintar();
    U.$('#ab-ok', m.el).onclick = async (e) => {
      const err = U.$('#ab-err', body);
      const monto = U.round(U.num(a.monto), 2);
      if (!(monto > 0)) { err.textContent = 'Escribe el monto del abono.'; return; }
      if (monto > v.Saldo) { err.textContent = `El abono supera el saldo (${U.money(v.Saldo)}).`; return; }
      if (a.metodo === 'Transferencia') { const e2 = validarTransferencia(a.tr); if (e2) { err.textContent = e2; return; } }
      const restore = U.busy(e.currentTarget, 'Guardando abono…');
      try {
        const r = await API.call('ventas.abonar', { numero: v.Numero, monto, metodo: a.metodo,
          banco: a.metodo === 'Transferencia' ? a.tr.banco : '', numTransferencia: a.metodo === 'Transferencia' ? String(a.tr.num).trim() : '',
          comprobante: a.metodo === 'Transferencia' ? a.tr.foto : '' });
        m.close();
        U.toast(r.venta.Saldo > 0 ? `Abono guardado. Saldo: ${U.money(r.venta.Saldo)}` : 'Abono guardado. ¡Nota pagada! ✓');
        alGuardar(r);
      } catch (ex) { restore(); err.textContent = ex.message; }
    };
  }

  App.register('ventas', { render });
  window.Ventas = { abrirNota };
})();
