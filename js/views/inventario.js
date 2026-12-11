/**
 * Inventario — el centro del sistema.
 * Lista con buscador instantáneo, indicadores, estados, detalle con
 * historial de movimientos, crear/editar productos y entradas/salidas/ajustes.
 */
(function () {
  const CATS = ['Aires', 'Refrigeradoras', 'Lavadoras', 'Cocinas', 'Microondas', 'Gases', 'Otros'];
  const UNIDADES = [['unidad', 'Unidad'], ['libra', 'Libra (lb)'], ['metro', 'Metro (m)']];
  const st = { productos: [], q: '', cat: '', estado: '' };
  const hoyIso = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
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
        ${App.esAdmin() ? `<button class="btn btn-ghost" id="inv-sel" title="Elegir varios productos para borrarlos">${U.icon('trash')} Borrar varios</button>` : ''}
        ${puedeEditar() ? `<button class="btn btn-ghost" id="inv-foto" title="Pasar al inventario lo anotado en el cuaderno">${U.icon('camera')} Desde foto</button>
          <button class="btn btn-gold" id="inv-new">${U.icon('plus')} Nuevo producto</button>` : ''}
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
    const fb = U.$('#inv-foto', el); if (fb) fb.onclick = importarFoto;
    const sb = U.$('#inv-sel', el); if (sb) sb.onclick = () => sel.iniciar();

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

  const sel = Seleccion({
    singular: 'producto', plural: 'productos', papelera: 'Inventario borrado',
    repintar: () => pintarLista(),
    visibles: () => filtrados().map((p) => p.Codigo),
    async borrar(ids) {
      await API.call('productos.borrar', { codigos: ids });
      const fuera = new Set(ids.map((c) => String(c).toUpperCase()));
      st.productos = st.productos.filter((p) => !fuera.has(String(p.Codigo).toUpperCase()));
      pintarKpis(); pintarChips();
    }
  });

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
      return `<button class="prow ${e.k}" data-cod="${U.esc(p.Codigo)}" data-sel="${U.esc(p.Codigo)}">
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
    U.$$('.prow', el).forEach((b) => b.onclick = () => sel.activo ? sel.toggle(b.dataset.sel, b) : abrirDetalle(buscar(b.dataset.cod)));
    sel.decorar(el);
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
          if (!await U.confirm(`¿Borrar "${p.Nombre}" del inventario? Queda en Ajustes → Inventario borrado, desde donde puedes restaurarlo.`, { titulo: 'Borrar producto', ok: 'Borrar', peligro: true })) return;
          try {
            await API.call('productos.delete', { Codigo: p.Codigo });
            st.productos = st.productos.filter((x) => x.Codigo !== p.Codigo);
            pintarTodo(); mm.close(); U.toast('Producto en Ajustes → Inventario borrado.');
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
        <label class="field" id="mv-fecha-box"><span>Fecha <em>(cámbiala si fue en otro día)</em></span>
          <input type="date" id="mv-fecha" value="${hoyIso()}" max="${hoyIso()}" style="max-width:220px"></label>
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
          U.$('#mv-fecha-box', el).style.display = t === 'Ajuste' ? 'none' : '';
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
          const fecha = U.$('#mv-fecha', el).value;
          if (tipo !== 'Ajuste' && (!fecha || fecha > hoyIso())) { err.textContent = 'Revisa la fecha: no puede estar vacía ni ser futura.'; return; }
          if (calc() < 0) { err.textContent = `No hay suficiente stock. Disponible: ${U.qtyU(p.Stock, p.Unidad)}.`; return; }
          const restore = U.busy(U.$('#mv-ok', el));
          try {
            const r = await API.call('stock.mover', { codigo: p.Codigo, tipo, cantidad: n, fecha: tipo === 'Ajuste' ? '' : fecha, nota: U.$('#mv-nota', el).value.trim() });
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

  /* ================= Importar desde foto del cuaderno ================= */

  const UNIS = [['unidad', 'Unidad'], ['libra', 'Libra'], ['metro', 'Metro']];

  async function importarFoto() {
    if (API.demo) return U.toast('No disponible en modo demo.', 'warn');
    const m = U.modal({ title: 'Inventario desde foto', size: 'lg', body: '<div id="imp"><div class="skel" style="height:160px"></div></div>',
      footer: '<button class="btn btn-ghost" data-close>Cerrar</button><button class="btn btn-gold hidden" id="imp-ok"></button>' });
    const box = U.$('#imp', m.el);
    const ok = U.$('#imp-ok', m.el);
    let ia;
    try { ia = await API.call('ia.estado'); } catch (e) { box.innerHTML = `<p class="form-error">${U.esc(e.message)}</p>`; return; }
    if (!ia.activa) {
      box.innerHTML = `<div class="card empty">${U.icon('camera')}<b>Falta activar la lectura de fotos</b>
        ${App.esAdmin() ? 'Pega la clave de Gemini en <b>Ajustes → Inventario desde foto</b>.' : 'Pide al dueño que active la clave de Gemini en Ajustes.'}
        ${App.esAdmin() ? `<p><a class="btn btn-primary" href="#/ajustes" data-close>${U.icon('settings')} Ir a Ajustes</a></p>` : ''}</div>`;
      return;
    }
    let foto = '', filas = [];

    const paso1 = () => {
      ok.classList.add('hidden');
      box.innerHTML = `
        <p class="muted" style="margin-top:0">Toma la foto de <b>una página</b> del cuaderno, derecha y con buena luz. El sistema la lee y te muestra una tabla para revisar. <b>Nada se guarda hasta que tú confirmes.</b></p>
        <label class="btn btn-gold btn-lg btn-block" style="cursor:pointer">${U.icon('camera')} ${foto ? 'Tomar otra foto' : 'Tomar o elegir foto'}
          <input type="file" accept="image/*" capture="environment" id="imp-file" hidden></label>
        ${foto ? `<img src="${foto}" alt="Foto del cuaderno" style="display:block;max-width:100%;max-height:340px;margin:12px auto;border-radius:12px;border:1px solid var(--line)">
          <button class="btn btn-primary btn-lg btn-block" id="imp-leer">${U.icon('search')} Leer la foto</button>` : ''}
        <p class="form-error" id="imp-err" style="color:var(--bad)"></p>`;
      U.$('#imp-file', box).onchange = async (e) => {
        const f = e.target.files[0]; if (!f) return;
        try { foto = await U.comprimirImagen(f, 1800, 0.85); paso1(); } catch (ex) { U.toast('No se pudo abrir la foto.', 'err'); }
      };
      const b = U.$('#imp-leer', box);
      if (b) b.onclick = async () => {
        const restore = U.busy(b, 'Leyendo el cuaderno… (puede tardar unos segundos)');
        try {
          const r = await API.call('inv.foto.leer', { imagen: foto });
          if (!r.items.length) { restore(); U.$('#imp-err', box).textContent = r.nota || 'No se encontraron productos en la foto.'; return; }
          filas = r.items.map((x) => Object.assign(x, { usar: true, nuevo: !x.existente }));
          paso2(r.nota);
        } catch (ex) { restore(); U.$('#imp-err', box).textContent = ex.message; }
      };
    };

    const paso2 = (nota) => {
      box.innerHTML = `
        <div class="imp-top"><img src="${foto}" alt="" class="imp-mini">
          <div><b>${filas.length} productos leídos</b><small>Revisa y corrige cada fila. Las marcadas con ⚠ no se leyeron bien.</small>
          ${nota ? `<small>📝 ${U.esc(nota)}</small>` : ''}<button class="btn btn-ghost btn-sm" id="imp-otra">${U.icon('camera')} Otra foto</button></div></div>
        <div class="field"><span>¿Qué es lo anotado?</span>
          <div class="chips wrap" id="imp-modo"><button type="button" class="chip on" data-v="sumar">Mercadería que llegó (sumar al stock)</button>
          <button type="button" class="chip" data-v="conteo">Conteo del stock (dejar el stock igual a lo anotado)</button></div></div>
        <label style="display:flex;gap:8px;align-items:center;margin:0 0 12px;font-size:14px"><input type="checkbox" id="imp-precios" style="width:18px;height:18px"> Actualizar costo y precio de los productos que ya existen</label>
        <div class="imp-list">${filas.map((x, i) => `
          <div class="imp-row ${x.dudoso ? 'dudoso' : ''}" data-i="${i}">
            <label class="imp-chk"><input type="checkbox" data-k="usar" ${x.usar ? 'checked' : ''}></label>
            <div class="imp-main">
              <input class="input imp-nom" data-k="nombre" value="${U.esc(x.nombre)}" aria-label="Nombre">
              <div class="imp-est">${x.dudoso ? '<span class="badge bajo">⚠ Revisar</span> ' : ''}${x.existente
                ? `<select class="input" data-k="nuevo"><option value="0" ${x.nuevo ? '' : 'selected'}>Ya existe: ${U.esc(x.existente.codigo)} · ${U.esc(x.existente.nombre)} (stock ${U.qty(x.existente.stock)})</option><option value="1" ${x.nuevo ? 'selected' : ''}>Crear como producto nuevo</option></select>`
                : '<span class="badge blue">Nuevo producto</span>'}</div>
              <div class="imp-grid">
                <label><small>Cantidad</small><input class="input" data-k="cantidad" inputmode="decimal" value="${x.cantidad || ''}"></label>
                <label><small>Unidad</small><select class="input" data-k="unidad">${UNIS.map(([v, l]) => `<option value="${v}" ${v === x.unidad ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
                <label><small>Costo $</small><input class="input" data-k="costo" inputmode="decimal" value="${x.costo || ''}"></label>
                <label><small>Precio $</small><input class="input" data-k="precio" inputmode="decimal" value="${x.precio || ''}"></label>
                <label class="imp-cat"><small>Categoría</small><select class="input" data-k="categoria">${CATS.map((c) => `<option ${c === x.categoria ? 'selected' : ''}>${c}</option>`).join('')}</select></label>
              </div>
            </div>
          </div>`).join('')}</div>
        <p class="form-error" id="imp-err" style="color:var(--bad)"></p>`;
      let modo = 'sumar';
      const contar = () => { const n = filas.filter((x) => x.usar).length; ok.innerHTML = `${U.icon('check')} Guardar ${n} producto${n === 1 ? '' : 's'}`; ok.disabled = !n; };
      ok.classList.remove('hidden'); contar();
      U.$('#imp-otra', box).onclick = () => { foto = ''; paso1(); };
      U.$$('#imp-modo .chip', box).forEach((b) => b.onclick = () => { modo = b.dataset.v; U.$$('#imp-modo .chip', box).forEach((k) => k.classList.toggle('on', k === b)); });
      U.$$('.imp-row', box).forEach((row) => {
        const x = filas[+row.dataset.i];
        U.$$('[data-k]', row).forEach((inp) => {
          const k = inp.dataset.k;
          const leer = () => {
            if (k === 'usar') { x.usar = inp.checked; row.classList.toggle('off', !x.usar); contar(); }
            else if (k === 'nuevo') x.nuevo = inp.value === '1';
            else if (['cantidad', 'costo', 'precio'].includes(k)) x[k] = U.num(inp.value);
            else x[k] = inp.value;
          };
          inp.addEventListener(inp.tagName === 'SELECT' || inp.type === 'checkbox' ? 'change' : 'input', leer);
        });
      });
      ok.onclick = async () => {
        const items = filas.filter((x) => x.usar).map((x) => ({
          codigo: x.existente && !x.nuevo ? x.existente.codigo : '', nombre: String(x.nombre).trim(), categoria: x.categoria,
          unidad: x.unidad, cantidad: U.num(x.cantidad), costo: U.num(x.costo), precio: U.num(x.precio), marca: x.marca || ''
        }));
        const err = U.$('#imp-err', box);
        if (items.some((x) => !x.nombre)) { err.textContent = 'Hay filas sin nombre.'; return; }
        const restore = U.busy(ok, 'Guardando…');
        try {
          const r = await API.call('inv.importar', { items, modo, precios: U.$('#imp-precios', box).checked });
          st.productos = await API.call('productos.list');
          pintarTodo();
          if (r.errores.length) {
            restore();
            err.innerHTML = `Se guardaron ${r.creados + r.actualizados}, pero hubo problemas:<br>${r.errores.map(U.esc).join('<br>')}`;
            return;
          }
          m.close();
          U.toast(`Listo: ${r.creados} nuevos y ${r.actualizados} actualizados.`);
        } catch (ex) { restore(); err.textContent = ex.message; }
      };
    };
    paso1();
  }

  App.register('inventario', { render });
  // Expuesto para otros módulos (ej. Inicio → "Nuevo producto")
  window.Inventario = { abrirForm, abrirDetalle };
})();
