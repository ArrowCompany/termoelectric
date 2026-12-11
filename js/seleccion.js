/**
 * Seleccion — modo "elegir varios" para borrar en lote (inventario y clientes).
 * Lo borrado va a la papelera de Ajustes, desde donde se restaura.
 *
 * o = { repintar(), visibles() → ids, borrar(ids) → Promise, singular, plural, papelera }
 * Las filas llevan data-sel="<id>" y el contenedor recibe la clase .sel-mode.
 */
window.Seleccion = function (o) {
  const s = { activo: false, ids: new Set() };
  let bar = null;

  s.iniciar = () => { s.activo = true; s.ids.clear(); o.repintar(); barra(); };
  s.salir = () => {
    s.activo = false; s.ids.clear();
    if (bar) { bar.remove(); bar = null; }
    o.repintar();
  };
  s.toggle = (id, row) => {
    if (s.ids.has(id)) s.ids.delete(id); else s.ids.add(id);
    if (row) row.classList.toggle('picked', s.ids.has(id));
    barra();
  };
  /** Llamar después de pintar la lista. */
  s.decorar = (cont) => {
    if (!cont) return;
    cont.classList.toggle('sel-mode', s.activo);
    U.$$('[data-sel]', cont).forEach((r) => r.classList.toggle('picked', s.activo && s.ids.has(r.dataset.sel)));
  };

  function barra() {
    if (!bar) {
      bar = document.createElement('div');
      bar.className = 'selbar';
      document.body.appendChild(bar);
      const fuera = () => { window.removeEventListener('hashchange', fuera); if (bar) { bar.remove(); bar = null; } s.activo = false; s.ids.clear(); };
      window.addEventListener('hashchange', fuera);
    }
    const n = s.ids.size;
    bar.innerHTML = `<div class="selbar-in">
      <b class="selbar-n">${n} ${n === 1 ? o.singular : o.plural}</b>
      <button class="btn btn-sm btn-ghost" data-a="todos">Todos</button>
      <button class="btn btn-sm btn-ghost" data-a="ninguno">Ninguno</button>
      <span class="sp"></span>
      <button class="btn btn-sm btn-ghost" data-a="cancelar">Cancelar</button>
      <button class="btn btn-sm btn-danger" data-a="borrar">${U.icon('trash')} Borrar</button>
    </div>`;
    U.$$('[data-a]', bar).forEach((b) => b.onclick = () => accion(b.dataset.a, b));
  }

  async function accion(a, btn) {
    if (a === 'todos') { o.visibles().forEach((id) => s.ids.add(String(id))); o.repintar(); barra(); return; }
    if (a === 'ninguno') { s.ids.clear(); o.repintar(); barra(); return; }
    if (a === 'cancelar') return s.salir();
    const n = s.ids.size;
    if (!n) return U.toast(`Toca los ${o.plural} que quieres borrar.`, 'err');
    const msg = `¿Borrar ${n} ${n === 1 ? o.singular : o.plural}? No se pierde nada: quedan en Ajustes → ${o.papelera}, desde donde puedes restaurarlos.`;
    if (!await U.confirm(msg, { titulo: 'Borrar', ok: `Borrar ${n}`, peligro: true })) return;
    const stop = U.busy(btn, 'Borrando…');
    try {
      await o.borrar([...s.ids]);
      U.toast(`${n} ${n === 1 ? o.singular : o.plural} en Ajustes → ${o.papelera}.`);
      s.salir();
    } catch (ex) { stop(); U.toast(ex.message, 'err'); }
  }
  return s;
};
