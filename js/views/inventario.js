/**
 * Inventario — el centro del sistema.
 * Lista con buscador instantáneo, indicadores, estados, detalle con
 * historial de movimientos, crear/editar productos y entradas/salidas/ajustes.
 */
(function () {
  const CATS = ['Aires', 'Refrigeradoras', 'Lavadoras', 'Cocinas', 'Microondas', 'Gases', 'Otros'];
  const UNIDADES = [['unidad', 'Unidad'], ['libra', 'Libra (lb)'], ['metro', 'Metro (m)']];
  const st = { productos: [], q: '', cat: '', estado: '' };
  let root = null;

  const puedeEditar = () => ['admin', 'vendedor'].includes(App.user.rol);

  /* ================= Pantalla principal ================= */

  async function render(el, params) {
    root = el;
    st.cat = ''; st.estado = '';
    el.innerHTML = `
      ${API.demo ? `<div class="demo-bar">${U.icon('info')}<span>Modo demo: los cambios se guardan solo en este navegador. Los correos de alerta se simulan.</span></div>` : ''}
      <div class="page-head">
        <div style="flex:1"><h1>Inventario</h1><p id="inv-sub">Cargando…</p></div>
        ${puedeEditar() ? `<button class="btn btn-gold" id="inv-new">${U.icon('plus')} Nuevo producto</button>` : ''}
      </div>
      <div class="kpis" id="inv-kpis">${'<div class="kpi skel" style="height:108px"></div>'.repeat(4)}</div>
      <div class="search">${U.icon('search')}
        <input id="inv-q" type="text" enterkeyhint="search" placeholder="Buscar por nombre, código o marca…" autocomplete="off" value="${U.esc(st.q)}" aria-label="Buscar producto">
        <button class="icon-btn clear ${st.q ? '' : 'hidden'}" id="inv-clear" aria-label="Borrar búsqueda">${U.icon('close')}</button>
      </div>
      <div class="chips" id="inv-chips"></div>
      <div class="plist-head"><span></span><span>Producto</span><span>Categoría</span><span>Ubicación</span><span>Costo</span><span>Precio</span><span>Stock</span></div>
      <div class="plist" id="inv-list">${'<div class="skel" style="height:72px"></div>'.repeat(6)}</div>`;

    const q = U.$('#inv-q', el);
    const pintar = U.debounce(pintarLista, 60);
    q.addEventListener('input', () => { st.q = q.value; U.$('#inv-clear', el).classList.toggle('hidden', !st.q); pintar(); });
    U.$('#inv-clear', el).onclick = () => { st.q = ''; q.value = ''; U.$('#inv-clear', el).classList.add('hidden'); pintarLista(); q.focus(); };
    const nb = U.$('#inv-new', el); if (nb) nb.onclick = () => abrirForm(null);

    st.productos = await API.call('productos.list');
    pintarTodo();

    if (params && params.p) {
      const p = buscar(params.p);
      history.replaceState(null, '', '#/inventario');
      if (p) abrirDetalle(p);
    }
  }

  const buscar = (cod) => st.productos.find((p) => String(p.Codigo).toUpperCase() === String(cod).toUpperCase());

  function pintarTodo() { pintarKpis(); pintarChips(); pintarLista(); }

  function pintarKpis() {
    const ps = st.productos;
    const valor = ps.reduce((s, p) => s + Math.max(0, U.num(p.Stock)) * U.num(p.Costo), 0);
    const venta = ps.reduce((s, p) => s + Math.max(0, U.num(p.Stock)) * U.num(p.Precio), 0);
    const bajo = ps.filter((p) => U.estadoStock(p).k === 'bajo').length;
    const agot = ps.filter((p) => U.estadoStock(p).k === 'agotado').length;
    U.$('#inv-sub', root).textContent = `${ps.length} productos · ${CATS.length} categorías`;
    U.$('#inv-kpis', root).innerHTML = `
      <button class="kpi ${!st.estado ? 'sel' : ''}" data-e=""><span class="ic blue">${U.icon('box')}</span><span class="lbl">Total de productos</span><span class="val">${ps.length}</span></button>
      <div class="kpi" title="Valor a precio de venta: ${U.money(venta)}"><span class="ic gold">${U.icon('dollar')}</span><span class="lbl">Valor del stock (costo)</span><span class="val">${U.money(valor)}</span></div>
      <button class="kpi ${st.estado === 'bajo' ? 'sel' : ''}" data-e="bajo"><span class="ic warn">${U.icon('alert')}</span><span class="lbl">Stock bajo</span><span class="val">${bajo}</span></button>
      <button class="kpi ${st.estado === 'agotado' ? 'sel' : ''}" data-e="agotado"><span class="ic bad">${U.icon('close')}</span><span class="lbl">Agotados</span><span class="val">${agot}</span></button>`;
    U.$$('button.kpi', root).forEach((b) => b.onclick = () => {
      st.estado = st.estado === b.dataset.e ? '' : b.dataset.e;
      pintarKpis(); pintarLista();
    });
  }

  function pintarChips() {
    const cuenta = (c) => st.productos.filter((p) => p.Categoria === c).length;
    U.$('#inv-chips', root).innerHTML =
      `<button class="chip ${!st.cat ? 'on' : ''}" data-c="">Todas<span class="c">${st.productos.length}</span></button>` +
      CATS.map((c) => `<button class="chip ${st.cat === c ? 'on' : ''}" data-c="${c}">${c}<span class="c">${cuenta(c)}</span></button>`).join('');
    U.$$('.chip', root).forEach((b) => b.onclick = () => { st.cat = b.dataset.c; pintarChips(); pintarLista(); });
  }

  function filtrados() {
    const toks = U.norm(st.q).split(/\s+/).filter(Boolean);
    return st.productos.filter((p) => {
      if (st.cat && p.Categoria !== st.cat) return false;
      if (st.estado && U.estadoStock(p).k !== st.estado) return false;
      if (!toks.length) return true;
      const h = U.norm([p.Nombre, p.Codigo, p.Marca, p.Categoria, p.Ubicacion].join(' '));
      // "gas r410" encuentra "Gas refrigerante R410A"
      return toks.every((t) => h.includes(t));
    }).sort((a, b) => a.Nombre.localeCompare(b.Nombre, 'es'));
  }

  function thumb(p, size) {
    const src = U.fotoProducto(p, size || 200);
    return `<div class="thumb">${src ? `<img src="${U.esc(src)}" alt="" loading="lazy" onerror="this.remove()">` : U.icon(U.CAT_ICON[p.Categoria] || 'box')}</div>`;
  }

  function pintarLista() {
    const lista = filtrados();
    const el = U.$('#inv-list', root);
    if (!lista.length) {
      el.innerHTML = `<div class="card empty">${U.icon('search')}<b>Sin resultados</b>
        ${st.q ? `No hay productos que coincidan con “${U.esc(st.q)}”.` : 'No hay productos en este filtro.'}
        ${puedeEditar() && st.q ? `<p><button class="btn btn-primary" id="inv-new2">${U.icon('plus')} Crear “${U.esc(st.q)}”</button></p>` : ''}</div>`;
      const b = U.$('#inv-new2', el); if (b) b.onclick = () => abrirForm(null, { Nombre: st.q });
      return;
    }
    el.innerHTML = lista.map((p) => {
      const e = U.estadoStock(p);
      return `<button class="prow ${e.k}" data-cod="${U.esc(p.Codigo)}">
        ${thumb(p)}
        <div style="min-width:0"><div class="pname">${U.esc(p.Nombre)}</div>
          <div class="pmeta">${U.esc(p.Codigo)}${p.Marca ? ' · ' + U.esc(p.Marca) : ''}<span class="cat-m"> · ${U.esc(p.Categoria)}</span></div></div>
        <span class="d">${U.esc(p.Categoria)}</span>
        <span class="d">${U.esc(p.Ubicacion || '—')}</span>
        <span class="d muted">${U.money(p.Costo)}</span>
        <div class="pright">
          <div class="pprice">${U.money(p.Precio)}<small>/${U.uni(p.Unidad)}</small></div>
          <span class="badge ${e.k} pstock" title="${e.t}">${U.qtyU(p.Stock, p.Unidad)}</span>
        </div>
      </button>`;
    }).join('');
    U.$$('.prow', el).forEach((b) => b.onclick = () => abrirDetalle(buscar(b.dataset.cod)));
  }

  /** Reemplaza el producto en la lista local tras guardar. */
  function actualizarLocal(p) {
    const i = st.productos.findIndex((x) => x.Codigo === p.Codigo);
    if (i >= 0) st.productos[i] = p; else st.productos.push(p);
    if (root && document.body.contains(root) && App.current === 'inventario') pintarTodo();
  }

  /* ================= Detalle de producto ================= */

  function abrirDetalle(p) {
    if (!p) return;
    const e = U.estadoStock(p);
    const margen = U.num(p.Costo) > 0 ? (U.num(p.Precio) - U.num(p.Costo)) / U.num(p.Costo) * 100 : 0;
    const edit = puedeEditar();
    const m = U.modal({
      title: 'Producto',
      size: 'lg',
      body: `
        <div class="det-top">${thumb(p, 400)}
          <div style="min-width:0"><h4>${U.esc(p.Nombre)}</h4>
          <div class="muted" style="font-size:13px;margin-bottom:6px">${U.esc(p.Codigo)} · ${U.esc(p.Categoria)}${p.Marca ? ' · ' + U.esc(p.Marca) : ''}</div>
          <span class="badge ${e.k}">${e.t}</span></div></div>
        <div class="dgrid">
          <div><small>Stock</small><b>${U.qtyU(p.Stock, p.Unidad)}</b></div>
          <div><small>Stock mínimo</small><b>${U.qtyU(p.StockMin, p.Unidad)}</b></div>
          <div><small>Precio de venta</small><b>${U.money(p.Precio)} / ${U.uni(p.Unidad)}</b></div>
          <div><small>Costo</small><b>${U.money(p.Costo)}</b></div>
          <div><small>Ganancia por ${U.uni(p.Unidad)}</small><b>${U.money(U.num(p.Precio) - U.num(p.Costo))}</b></div>
          <div><small>Margen (sobre costo)</small><b>${U.num(p.Costo) > 0 ? U.pct(margen) : '—'}</b></div>
          <div><small>Ubicación</small><b>${U.esc(p.Ubicacion || '—')}</b></div>
          <div><small>Valor en stock</small><b>${U.money(Math.max(0, p.Stock) * p.Costo)}</b></div>
        </div>
        ${App.puede('ventas') && p.Stock > 0 ? `<button class="btn btn-primary btn-block" data-vender style="margin-bottom:10px">${U.icon('cart')} Vender este producto</button>` : ''}
        ${edit ? `<div class="actions-row">
          <button class="btn in" data-t="Entrada">${U.icon('in')}Entrada</button>
          <button class="btn out" data-t="Salida">${U.icon('out')}Salida</button>
          <button class="btn adj" data-t="Ajuste">${U.icon('adjust')}Ajuste</button>
        </div>` : ''}
        <h4 class="card-title" style="margin-top:4px">${U.icon('history')} Historial de movimientos</h4>
        <div class="movs" id="det-movs"><div class="skel" style="height:48px;margin-bottom:6px"></div><div class="skel" style="height:48px"></div></div>`,
      footer: edit ? `${App.esAdmin() ? `<button class="btn btn-danger" data-del style="flex:0 0 auto">${U.icon('trash')}</button>` : ''}
        <button class="btn btn-ghost" data-edit>${U.icon('edit')} Editar</button>` : '',
      onMount(el, mm) {
        U.$$('[data-t]', el).forEach((b) => b.onclick = () => { mm.close(); abrirMovimiento(p, b.dataset.t); });
        const bv = U.$('[data-vender]', el); if (bv) bv.onclick = () => { mm.close(); App.go('ventas', { add: p.Codigo }); };
        const be = U.$('[data-edit]', el); if (be) be.onclick = () => { mm.close(); abrirForm(p); };
        const bd = U.$('[data-del]', el); if (bd) bd.onclick = async () => {
          if (!await U.confirm(`¿Eliminar "${p.Nombre}" del inventario? Su historial se conserva.`, { titulo: 'Eliminar producto', ok: 'Eliminar', peligro: true })) return;
          try {
            await API.call('productos.delete', { Codigo: p.Codigo });
            st.productos = st.productos.filter((x) => x.Codigo !== p.Codigo);
            pintarTodo(); mm.close(); U.toast('Producto eliminado.');
          } catch (ex) { U.toast(ex.message, 'err'); }
        };
      }
    });
    cargarMovs(p, m.el);
  }

  async function cargarMovs(p, el) {
    const box = U.$('#det-movs', el);
    try {
      const movs = await API.call('movimientos.list', { codigo: p.Codigo, limite: 100 });
      if (!document.body.contains(box)) return;
      if (!movs.length) { box.innerHTML = '<p class="muted">Sin movimientos todavía.</p>'; return; }
      const est = {
        Entrada: ['ok', 'in'], Compra: ['ok', 'truck'], 'Devolución': ['ok', 'in'],
        Salida: ['bad', 'out'], Venta: ['bad', 'cart'], Servicio: ['bad', 'wrench'], Ajuste: ['blue', 'adjust']
      };
      box.innerHTML = movs.map((mv) => {
        const [c, ic] = est[mv.Tipo] || ['blue', 'adjust'];
        const n = U.num(mv.Cantidad);
        return `<div class="mov"><span class="mi ic ${c}">${U.icon(ic)}</span>
          <div class="mt"><b>${U.esc(mv.Tipo)}</b>${mv.Referencia ? ` <span class="muted">· ${U.esc(mv.Referencia)}</span>` : ''}
            <small>${U.fechaHora(mv.Fecha)} · ${U.esc(mv.Usuario || '—')}${mv.Nota ? ' · ' + U.esc(mv.Nota) : ''}</small></div>
          <div class="mq ${n >= 0 ? 'pos' : 'neg'}">${n > 0 ? '+' : ''}${U.qty(n)}<small>${U.qty(mv.StockAntes)} → ${U.qty(mv.StockDespues)}</small></div></div>`;
      }).join('');
    } catch (ex) { box.innerHTML = `<p class="muted">${U.esc(ex.message)}</p>`; }
  }

  /* ================= Entrada / Salida / Ajuste ================= */

  function abrirMovimiento(p, tipoInicial) {
    let tipo = tipoInicial || 'Entrada';
    const u = U.uni(p.Unidad);
    U.modal({
      title: p.Nombre,
      body: `
        <div class="seg" id="mv-seg">
          <button type="button" data-t="Entrada" class="in">${U.icon('in')}Entrada</button>
          <button type="button" data-t="Salida" class="out">${U.icon('out')}Salida</button>
          <button type="button" data-t="Ajuste" class="adj">${U.icon('adjust')}Ajuste</button>
        </div>
        <label class="field"><span id="mv-lbl">Cantidad</span>
          <div class="suffix"><input id="mv-cant" inputmode="decimal" autocomplete="off" placeholder="0" autofocus><i>${u}</i></div></label>
        <div class="stock-preview"><div><small class="muted">Stock actual</small><br><b>${U.qty(p.Stock)}</b></div>
          <span class="arrow" style="font-size:22px">→</span>
          <div><small class="muted">Quedará</small><br><b id="mv-res">${U.qty(p.Stock)}</b></div></div>
        <label class="field"><span>Nota <em>(opcional)</em></span>
          <input id="mv-nota" maxlength="200" placeholder="Ej.: llegó pedido, producto dañado, conteo de fin de mes…"></label>
        <p class="form-error" id="mv-err" style="color:var(--bad)"></p>`,
      footer: `<button class="btn btn-ghost" data-close>Cancelar</button><button class="btn btn-primary" id="mv-ok">Guardar</button>`,
      onMount(el, m) {
        const cant = U.$('#mv-cant', el), res = U.$('#mv-res', el), err = U.$('#mv-err', el);
        const calc = () => {
          const n = U.num(cant.value);
          let r = tipo === 'Entrada' ? p.Stock + n : tipo === 'Salida' ? p.Stock - n : n;
          if (tipo === 'Ajuste' && cant.value === '') r = p.Stock;
          res.textContent = U.qty(r);
          res.style.color = r < 0 ? 'var(--bad)' : r <= p.StockMin ? 'var(--warn)' : 'var(--ok)';
          return r;
        };
        const setTipo = (t) => {
          tipo = t;
          U.$$('#mv-seg button', el).forEach((b) => b.classList.toggle('on', b.dataset.t === t));
          U.$('#mv-lbl', el).textContent = t === 'Ajuste' ? 'Stock contado (nuevo stock real)' : t === 'Entrada' ? 'Cantidad que entra' : 'Cantidad que sale';
          calc();
        };
        U.$$('#mv-seg button', el).forEach((b) => b.onclick = () => setTipo(b.dataset.t));
        cant.addEventListener('input', calc);
        setTipo(tipo);
        const guardar = async () => {
          err.textContent = '';
          const n = U.num(cant.value);
          if (cant.value.trim() === '' || (tipo !== 'Ajuste' && n <= 0) || n < 0) { err.textContent = 'Ingresa una cantidad válida.'; cant.focus(); return; }
          if (calc() < 0) { err.textContent = `No hay suficiente stock. Disponible: ${U.qtyU(p.Stock, p.Unidad)}.`; return; }
          const restore = U.busy(U.$('#mv-ok', el));
          try {
            const r = await API.call('stock.mover', { codigo: p.Codigo, tipo, cantidad: n, nota: U.$('#mv-nota', el).value.trim() });
            actualizarLocal(r.producto);
            m.close();
            U.toast(`${tipo} registrada. Stock de ${r.producto.Nombre}: ${U.qtyU(r.producto.Stock, r.producto.Unidad)}`);
            App.avisarAlerta(r.alerta);
          } catch (ex) { err.textContent = ex.message; restore(); }
        };
        U.$('#mv-ok', el).onclick = guardar;
        cant.addEventListener('keydown', (e) => { if (e.key === 'Enter') guardar(); });
      }
    });
  }

  /* ================= Crear / editar producto ================= */

  function abrirForm(p, pre) {
    const nuevo = !p;
    const d = p || Object.assign({ Codigo: '', Nombre: '', Categoria: st.cat || 'Gases', Marca: '', Unidad: 'unidad', Stock: '', StockMin: 3, Costo: '', Precio: '', Ubicacion: '' }, pre || {});
    let fotoNueva = null, quitarFoto = false;
    const opt = (arr, v) => arr.map((o) => { const [val, lab] = Array.isArray(o) ? o : [o, o]; return `<option value="${val}" ${val === v ? 'selected' : ''}>${lab}</option>`; }).join('');
    const fotoActual = U.fotoProducto(d, 300);

    U.modal({
      title: nuevo ? 'Nuevo producto' : 'Editar producto',
      size: 'lg',
      body: `
        <form id="pf" autocomplete="off" novalidate>
        <label class="field"><span>Nombre *</span><input name="Nombre" value="${U.esc(d.Nombre)}" placeholder="Ej.: Gas refrigerante R410A" required autofocus></label>
        <div class="grid2">
          <label class="field"><span>Categoría</span><select name="Categoria">${opt(CATS, d.Categoria)}</select></label>
          <label class="field"><span>Código ${nuevo ? '<em>(vacío = automático)</em>' : ''}</span>
            <input name="Codigo" value="${U.esc(d.Codigo)}" placeholder="GAS-0005" style="text-transform:uppercase" ${nuevo ? '' : 'disabled'}></label>
        </div>
        <div class="grid2">
          <label class="field"><span>Marca / modelo</span><input name="Marca" value="${U.esc(d.Marca)}" placeholder="Ej.: Genetron"></label>
          <label class="field"><span>Ubicación (estante)</span><input name="Ubicacion" value="${U.esc(d.Ubicacion)}" placeholder="Ej.: A1"></label>
        </div>
        <div class="grid3">
          <label class="field"><span>Unidad</span><select name="Unidad">${opt(UNIDADES, d.Unidad)}</select></label>
          ${nuevo ? `<label class="field"><span>Stock inicial</span><input name="Stock" inputmode="decimal" value="${U.esc(d.Stock)}" placeholder="0"></label>`
                  : `<label class="field"><span>Stock</span><input value="${U.qty(d.Stock)}" disabled title="Usa Entrada, Salida o Ajuste"></label>`}
          <label class="field"><span>Stock mínimo</span><input name="StockMin" inputmode="decimal" value="${U.esc(d.StockMin)}"></label>
        </div>
        <div class="grid2">
          <label class="field"><span>Costo</span><div class="prefix"><i>$</i><input name="Costo" inputmode="decimal" value="${U.moneyInput(d.Costo)}" placeholder="0,00"></div></label>
          <label class="field"><span>Precio de venta</span><div class="prefix"><i>$</i><input name="Precio" inputmode="decimal" value="${U.moneyInput(d.Precio)}" placeholder="0,00"></div></label>
        </div>
        <div class="field"><span>Ganancia rápida sobre el costo</span>
          <div class="quick" id="pf-pct">
            <button type="button" class="btn btn-ghost btn-sm" data-p="20">+20%</button>
            <button type="button" class="btn btn-ghost btn-sm" data-p="30">+30%</button>
            <button type="button" class="btn btn-ghost btn-sm" data-p="40">+40%</button>
          </div></div>
        <div class="calc" id="pf-calc"></div>
        <div class="field"><span>Foto <em>(opcional)</em></span>
          <div class="photo-pick">
            <div class="thumb" id="pf-thumb">${fotoActual ? `<img src="${U.esc(fotoActual)}" alt="">` : U.icon('camera')}</div>
            <label class="btn btn-ghost btn-sm">${U.icon('camera')} Elegir foto<input type="file" accept="image/*" id="pf-foto" hidden></label>
            <button type="button" class="btn btn-ghost btn-sm ${fotoActual ? '' : 'hidden'}" id="pf-quitar">Quitar</button>
          </div></div>
        <p class="form-error" id="pf-err" style="color:var(--bad)"></p>
        </form>`,
      footer: `<button class="btn btn-ghost" data-close>Cancelar</button><button class="btn btn-primary" id="pf-ok">${nuevo ? 'Crear producto' : 'Guardar cambios'}</button>`,
      onMount(el, m) {
        const f = U.$('#pf', el);
        const v = (n) => f.elements[n] ? f.elements[n].value : '';
        const calc = () => {
          const c = U.num(v('Costo')), pr = U.num(v('Precio'));
          const g = pr - c;
          U.$('#pf-calc', el).innerHTML = `<div><small>Ganancia / ${U.uni(v('Unidad'))}</small><b class="${g >= 0 ? 'pos' : 'neg'}">${U.money(g)}</b></div>
            <div><small>Margen (sobre costo)</small><b class="${g >= 0 ? 'pos' : 'neg'}">${c > 0 ? U.pct(g / c * 100) : '—'}</b></div>
            <div><small>Del precio</small><b>${pr > 0 ? U.pct(g / pr * 100) : '—'}</b></div>`;
        };
        ['Costo', 'Precio', 'Unidad'].forEach((n) => f.elements[n].addEventListener('input', calc));
        calc();
        U.$$('#pf-pct button', el).forEach((b) => b.onclick = () => {
          const c = U.num(v('Costo'));
          if (!c) { U.$('#pf-err', el).textContent = 'Primero ingresa el costo.'; return; }
          U.$('#pf-err', el).textContent = '';
          f.elements.Precio.value = U.moneyInput(c * (1 + Number(b.dataset.p) / 100));
          calc();
        });
        U.$('#pf-foto', el).onchange = async (e) => {
          const file = e.target.files[0]; if (!file) return;
          try {
            fotoNueva = await U.comprimirImagen(file, API.demo ? 500 : 1000, 0.75);
            quitarFoto = false;
            U.$('#pf-thumb', el).innerHTML = `<img src="${fotoNueva}" alt="">`;
            U.$('#pf-quitar', el).classList.remove('hidden');
          } catch (ex) { U.toast(ex.message, 'err'); }
        };
        U.$('#pf-quitar', el).onclick = () => {
          fotoNueva = null; quitarFoto = true;
          U.$('#pf-thumb', el).innerHTML = U.icon('camera');
          U.$('#pf-quitar', el).classList.add('hidden');
        };

        U.$('#pf-ok', el).onclick = async () => {
          const err = U.$('#pf-err', el);
          err.textContent = '';
          const data = {
            editar: !nuevo,
            Codigo: nuevo ? v('Codigo').trim().toUpperCase() : d.Codigo,
            Nombre: v('Nombre').trim(), Categoria: v('Categoria'), Marca: v('Marca').trim(),
            Ubicacion: v('Ubicacion').trim(), Unidad: v('Unidad'),
            StockMin: v('StockMin') === '' ? '' : U.num(v('StockMin')),
            Costo: U.num(v('Costo')), Precio: U.num(v('Precio'))
          };
          if (nuevo) data.Stock = U.num(v('Stock'));
          if (fotoNueva) data.FotoBase64 = fotoNueva;
          if (quitarFoto) data.QuitarFoto = true;
          if (!data.Nombre) { err.textContent = 'El nombre es obligatorio.'; f.elements.Nombre.focus(); return; }
          if (data.Precio > 0 && data.Costo > data.Precio &&
              !await U.confirm('El precio de venta es menor que el costo. ¿Guardar igual?', { ok: 'Guardar' })) return;
          const restore = U.busy(U.$('#pf-ok', el));
          try {
            const r = await API.call('productos.save', data);
            actualizarLocal(r.producto);
            m.close();
            U.toast(nuevo ? `Producto creado: ${r.producto.Codigo}` : 'Cambios guardados.');
            App.avisarAlerta(r.alerta);
          } catch (ex) { err.textContent = ex.message; restore(); }
        };
      }
    });
  }

  App.register('inventario', { render });
  // Expuesto para otros módulos (ej. Inicio → "Nuevo producto")
  window.Inventario = { abrirForm, abrirDetalle };
})();
