/**
 * utils.js — Utilidades compartidas: formato de dinero, fechas, íconos,
 * modales, toasts, imágenes.
 */
(function () {
  const U = {};

  U.$ = (s, r = document) => r.querySelector(s);
  U.$$ = (s, r = document) => Array.from(r.querySelectorAll(s));

  U.esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  /* ---------- Números y dinero ---------- */

  /** Acepta "8,50", "8.50", "$1.234,50", 8.5 */
  U.num = (v) => {
    if (typeof v === 'number') return isFinite(v) ? v : 0;
    let s = String(v == null ? '' : v).trim().replace(/[$\s]/g, '');
    if (!s) return 0;
    if (s.includes(',') && s.includes('.')) s = s.replace(/\./g, '').replace(',', '.');
    else s = s.replace(',', '.');
    const n = parseFloat(s);
    return isFinite(n) ? n : 0;
  };

  U.round = (n, d = 2) => { const f = Math.pow(10, d); return Math.round(U.num(n) * f) / f; };

  /** $8,50 · $1.234,00 · -$3,20 */
  U.money = (n) => {
    const v = U.round(n, 2);
    const [i, d] = Math.abs(v).toFixed(2).split('.');
    return (v < 0 ? '-' : '') + '$' + i.replace(/\B(?=(\d{3})+(?!\d))/g, '.') + ',' + d;
  };

  /** Valor para un input de dinero: 8.5 → "8,50" */
  U.moneyInput = (n) => (n === '' || n == null) ? '' : U.round(n, 2).toFixed(2).replace('.', ',');

  /** 5 → "5" · 2.5 → "2,5" */
  U.qty = (n) => {
    const v = U.round(n, 3);
    const [i, d] = String(Math.abs(v)).split('.');
    return (v < 0 ? '-' : '') + i.replace(/\B(?=(\d{3})+(?!\d))/g, '.') + (d ? ',' + d : '');
  };

  U.UNIDADES = { unidad: 'u', libra: 'lb', metro: 'm' };
  U.uni = (u) => U.UNIDADES[u] || u || '';
  U.qtyU = (n, u) => U.qty(n) + ' ' + U.uni(u);

  U.pct = (n) => U.round(n, 1).toFixed(1).replace('.', ',') + '%';

  /* ---------- Fechas ---------- */

  U.date = (s) => (s instanceof Date ? s : new Date(String(s || '').replace(' ', 'T')));
  const pad = (n) => String(n).padStart(2, '0');
  U.fecha = (s) => { const d = U.date(s); return isNaN(d) ? '' : `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`; };
  U.hora = (s) => { const d = U.date(s); return isNaN(d) ? '' : `${pad(d.getHours())}:${pad(d.getMinutes())}`; };
  U.fechaHora = (s) => U.fecha(s) + ' ' + U.hora(s);
  U.hace = (s) => {
    const d = U.date(s); if (isNaN(d)) return '';
    const seg = Math.round((Date.now() - d.getTime()) / 1000);
    if (seg < 60) return 'hace un momento';
    if (seg < 3600) return `hace ${Math.floor(seg / 60)} min`;
    if (seg < 86400) return `hace ${Math.floor(seg / 3600)} h`;
    if (seg < 172800) return 'ayer ' + U.hora(d);
    return U.fechaHora(d);
  };

  /* ---------- Texto ---------- */

  U.norm = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  U.debounce = (fn, ms = 200) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };
  U.iniciales = (s) => String(s || '?').trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase();

  /* ---------- WhatsApp ---------- */

  /** 0991234567 → 593991234567 (Ecuador). Igual que waNorm_ en Clientes.gs */
  U.waNorm = (s) => {
    const d = String(s || '').replace(/\D/g, '');
    if (!d) return '';
    if (d.startsWith('593') && d.length >= 11) return d;
    if (d[0] === '0' && d.length === 10) return '593' + d.slice(1);
    if (d[0] === '9' && d.length === 9) return '593' + d;
    return d;
  };
  U.waValido = (s) => { const n = U.waNorm(s); return n.length >= 11 && n.length <= 15; };
  U.waLink = (numero, texto) => `https://wa.me/${U.waNorm(numero)}?text=${encodeURIComponent(texto || '')}`;

  /** Mensaje de WhatsApp para una nota de venta. */
  U.msgNota = (v) => {
    const neg = (window.CONFIG.NEGOCIO && window.CONFIG.NEGOCIO.nombre) || 'TERMOELECTRIC';
    const nombre = v.Cliente && v.Cliente !== 'Consumidor final' ? ' ' + v.Cliente.split(' ')[0] : '';
    return `Hola${nombre} 👋\nGracias por su compra en *${neg}* ⚡\n\n` +
      `🧾 Nota de venta N° ${v.Numero}\n💵 Total: ${U.money(v.Total)}\n` +
      (v.Descuento > 0 ? `🏷️ Descuento aplicado: ${U.money(v.Descuento)}\n` : '') +
      (v.Saldo > 0 ? `✅ Abonado: ${U.money(v.Pagado)}\n⏳ Saldo pendiente: ${U.money(v.Saldo)}\n` : '') +
      (v.Entrega === 'Pendiente' ? `📦 Su producto queda pendiente de entrega.\n` : '') +
      (v.PdfUrl ? `\nPuede ver y descargar su nota aquí:\n${v.PdfUrl}\n` : '') +
      `\nCualquier consulta, estamos para servirle.`;
  };

  /** Abre el PDF (o la vista previa en modo demo). */
  U.verPdfNota = (v, detalle) => {
    if (v.PdfUrl) { window.open(v.PdfUrl, '_blank'); return; }
    if (window.API && API.demo && window.notaVentaHtml_) {
      const n = window.CONFIG.NEGOCIO;
      const html = window.notaVentaHtml_(v, detalle || [], {
        nombre: n.nombre, descripcion: n.descripcion, whatsapp: n.whatsapp, instagram: n.instagram,
        direccion: '', ciudad: n.ciudad, ruc: '', pie: 'Gracias por su preferencia. Revise su producto antes de salir del local.'
      }, new URL('assets/logo-web.jpg', location.href).href);
      const w = window.open('', '_blank');
      if (w) { w.document.write(html); w.document.close(); }
      return;
    }
    U.toast('Esta nota todavía no tiene PDF.', 'warn');
  };

  /* ---------- Inventario ---------- */

  U.estadoStock = (p) => {
    const s = U.num(p.Stock), m = U.num(p.StockMin);
    if (s <= 0) return { k: 'agotado', t: 'Agotado' };
    if (s <= m) return { k: 'bajo', t: 'Stock bajo' };
    return { k: 'ok', t: 'Disponible' };
  };

  U.fotoProducto = (p, size = 300) => {
    if (p.FotoId) return `https://drive.google.com/thumbnail?id=${encodeURIComponent(p.FotoId)}&sz=w${size}`;
    if (p.FotoUrl && p.FotoUrl.startsWith('data:')) return p.FotoUrl;
    return '';
  };

  U.CAT_ICON = { Aires: 'snow', Refrigeradoras: 'fridge', Lavadoras: 'washer', Cocinas: 'flame', Microondas: 'microwave', Gases: 'tank', Otros: 'box' };

  /* ---------- Íconos (SVG en línea) ---------- */

  const P = {
    home: '<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V21h14V9.5"/><path d="M9.5 21v-6h5v6"/>',
    box: '<path d="M21 8 12 3 3 8v8l9 5 9-5z"/><path d="m3 8 9 5 9-5"/><path d="M12 13v8"/>',
    cart: '<circle cx="9" cy="20" r="1.5"/><circle cx="18" cy="20" r="1.5"/><path d="M2 3h3l2.6 12.2a2 2 0 0 0 2 1.6h7.8a2 2 0 0 0 2-1.5L21 8H6"/>',
    users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><path d="M16 4.6a3.5 3.5 0 0 1 0 6.8"/><path d="M18 14.2a6.5 6.5 0 0 1 3.5 5.8"/>',
    truck: '<path d="M2 6h12v10H2z"/><path d="M14 9h4l4 4v3h-8"/><circle cx="6" cy="18" r="2"/><circle cx="18" cy="18" r="2"/>',
    wallet: '<path d="M19 7V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-3"/><path d="M21 9h-5a3 3 0 0 0 0 6h5z"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    wrench: '<path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94z"/>',
    bell: '<path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.7 21a2 2 0 0 1-3.4 0"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>',
    trash: '<path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="m19 6-1 14H6L5 6"/>',
    logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="m16 17 5-5-5-5"/><path d="M21 12H9"/>',
    menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
    close: '<path d="M18 6 6 18M6 6l12 12"/>',
    in: '<path d="M12 4v14"/><path d="m6 12 6 6 6-6"/>',
    out: '<path d="M12 20V6"/><path d="m6 12 6-6 6 6"/>',
    adjust: '<path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6"/>',
    camera: '<path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/>',
    grid: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
    settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>',
    receipt: '<path d="M5 3h14v18l-3-2-2 2-2-2-2 2-2-2-3 2z"/><path d="M9 8h6M9 12h6M9 16h3"/>',
    chart: '<path d="M3 3v18h18"/><path d="m7 15 4-4 3 3 5-6"/>',
    alert: '<path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/><path d="M12 9v4M12 17h.01"/>',
    check: '<path d="M20 6 9 17l-5-5"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 16v-4M12 8h.01"/>',
    dollar: '<path d="M12 2v20"/><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/>',
    bolt: '<path d="M13 2 3 14h9l-1 8 10-12h-9z"/>',
    pin: '<path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
    history: '<path d="M3 3v5h5"/><path d="M3.05 13A9 9 0 1 0 6 5.3L3 8"/><path d="M12 7v5l4 2"/>',
    snow: '<path d="M12 2v20M4.9 4.9l14.2 14.2M2 12h20M4.9 19.1 19.1 4.9"/><path d="m9 4 3 3 3-3M9 20l3-3 3 3M4 9l3 3-3 3M20 9l-3 3 3 3"/>',
    fridge: '<rect x="5" y="2" width="14" height="20" rx="2"/><path d="M5 10h14M9 5v2M9 13v3"/>',
    washer: '<rect x="3" y="2" width="18" height="20" rx="2"/><circle cx="12" cy="13" r="5"/><path d="M7 6h.01M11 6h.01"/>',
    flame: '<path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.07-2.14-.22-4.05 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.15.43-2.29 1-3a2.5 2.5 0 0 0 2.5 2.5z"/>',
    microwave: '<rect x="2" y="4" width="20" height="15" rx="2"/><rect x="5" y="7" width="10" height="9" rx="1"/><path d="M18 8v.01M18 12v.01M6 19v2M18 19v2"/>',
    tank: '<path d="M8 6V4h8v2"/><rect x="5" y="6" width="14" height="16" rx="4"/><path d="M5 12h14"/>',
    whatsapp: '<path d="M3 21l1.65-3.8a9 9 0 1 1 3.4 2.9z"/><path d="M9 10a.5.5 0 0 0 1 0V9a.5.5 0 0 0-1 0v1a5 5 0 0 0 5 5h1a.5.5 0 0 0 0-1h-1a.5.5 0 0 0 0 1"/>',
    refresh: '<path d="M21 12a9 9 0 0 1-15.5 6.2L3 16"/><path d="M3 12A9 9 0 0 1 18.5 5.8L21 8"/><path d="M21 3v5h-5M3 21v-5h5"/>'
  };
  U.icon = (name, cls = '') => `<svg class="i ${cls}" viewBox="0 0 24 24" aria-hidden="true">${P[name] || P.box}</svg>`;

  /* ---------- Toasts ---------- */

  U.toast = (msg, type = 'ok', ms = 3200) => {
    const box = document.getElementById('toasts');
    const t = document.createElement('div');
    t.className = 'toast ' + type;
    const ic = { ok: 'check', warn: 'alert', err: 'alert', info: 'info' }[type] || 'info';
    t.innerHTML = U.icon(ic) + '<span>' + U.esc(msg) + '</span>';
    box.appendChild(t);
    setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 300); }, ms);
  };

  /* ---------- Modales ---------- */

  /**
   * U.modal({ title, body, footer, size: 'lg', onMount(el, m) })
   * Devuelve { el, close() }. Los elementos con [data-close] cierran.
   */
  U.modal = ({ title, body = '', footer = '', size = '', onMount }) => {
    const wrap = document.createElement('div');
    wrap.className = 'modal-wrap';
    wrap.innerHTML = `<div class="modal ${size}" role="dialog" aria-modal="true" aria-label="${U.esc(title)}">
      <div class="modal-head"><h3>${U.esc(title)}</h3>
        <button class="icon-btn" data-close aria-label="Cerrar">${U.icon('close')}</button></div>
      <div class="modal-body">${body}</div>
      ${footer ? `<div class="modal-foot">${footer}</div>` : ''}</div>`;
    document.getElementById('modal-root').appendChild(wrap);
    document.body.classList.add('noscroll');
    const m = {
      el: wrap.querySelector('.modal'),
      close() {
        wrap.remove();
        if (!document.querySelector('.modal-wrap')) document.body.classList.remove('noscroll');
        if (m.onClose) m.onClose();
      }
    };
    wrap.addEventListener('mousedown', (e) => { if (e.target === wrap) m.close(); });
    wrap.addEventListener('click', (e) => { if (e.target.closest('[data-close]')) m.close(); });
    if (onMount) onMount(m.el, m);
    const first = m.el.querySelector('[autofocus]');
    if (first && window.matchMedia('(min-width: 700px)').matches) setTimeout(() => first.focus(), 60);
    return m;
  };

  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    const all = U.$$('.modal-wrap');
    if (all.length) all[all.length - 1].querySelector('[data-close]').click();
  });

  U.confirm = (msg, { titulo = 'Confirmar', ok = 'Aceptar', peligro = false } = {}) => new Promise((resolve) => {
    let r = false;
    const m = U.modal({
      title: titulo,
      body: `<p style="margin:0">${U.esc(msg)}</p>`,
      footer: `<button class="btn btn-ghost" data-close>Cancelar</button>
               <button class="btn ${peligro ? 'btn-danger' : 'btn-primary'}" data-ok>${U.esc(ok)}</button>`,
      onMount(el, mm) { el.querySelector('[data-ok]').onclick = () => { r = true; mm.close(); }; }
    });
    m.onClose = () => resolve(r);
  });

  /** Pone un botón en estado "cargando". Devuelve función para restaurarlo. */
  U.busy = (btn, texto = 'Guardando…') => {
    const html = btn.innerHTML;
    btn.disabled = true;
    btn.innerHTML = `<span class="spin"></span>${U.esc(texto)}`;
    return () => { btn.disabled = false; btn.innerHTML = html; };
  };

  /* ---------- Imágenes ---------- */

  /** Reduce una foto a máx. 1000 px en JPEG → dataURL (para subir rápido desde el celular). */
  U.comprimirImagen = (file, max = 1000, calidad = 0.75) => new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      let w = img.naturalWidth, h = img.naturalHeight;
      const s = Math.min(1, max / Math.max(w, h));
      w = Math.round(w * s); h = Math.round(h * s);
      const c = document.createElement('canvas');
      c.width = w; c.height = h;
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, w, h);
      ctx.drawImage(img, 0, 0, w, h);
      URL.revokeObjectURL(url);
      resolve(c.toDataURL('image/jpeg', calidad));
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('No se pudo leer la imagen.')); };
    img.src = url;
  });

  window.U = U;
})();
