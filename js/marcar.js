/**
 * marcar.js — Página /empleados/: el empleado elige su nombre, pone su PIN y marca
 * ENTRADA o SALIDA con foto de la CÁMARA EN VIVO (no galería), nota y GPS.
 * La hora la pone el servidor (Apps Script).
 */
(function () {
  const root = document.getElementById('mk');
  const s = { lista: [], emp: null, pin: '', tipo: '', foto: '', gps: null, gpsErr: '', stream: null, watch: null, offset: 0 };

  /* ---------- Reloj con la hora del servidor ---------- */
  function iniciarReloj(isoServidor) {
    if (isoServidor) s.offset = new Date(isoServidor) - new Date();
    const pintar = () => {
      const d = new Date(Date.now() + s.offset);
      document.getElementById('mk-clock').textContent = d.toLocaleTimeString('es-EC', { hour: '2-digit', minute: '2-digit', hour12: false });
    };
    pintar(); clearInterval(s.reloj); s.reloj = setInterval(pintar, 10000);
  }

  /* ---------- 1. Elegir nombre ---------- */
  async function pasoNombre() {
    pararCamara();
    root.innerHTML = `<div class="card"><div class="skel" style="height:220px"></div></div>`;
    try {
      const r = await API.call('marca.empleados');
      s.lista = r.empleados; iniciarReloj(r.hora);
    } catch (e) {
      root.innerHTML = `<div class="card empty">${U.icon('alert')}<b>No se pudo conectar</b>${U.esc(e.message)}
        <p><button class="btn btn-primary" id="mk-retry">${U.icon('refresh')} Reintentar</button></p></div>`;
      document.getElementById('mk-retry').onclick = pasoNombre;
      return;
    }
    const recordado = localStorage.getItem('te_emp_id');
    root.innerHTML = `
      <h1 class="mk-h">¿Quién eres?</h1>
      <p class="mk-sub">Toca tu nombre para marcar.</p>
      <div class="mk-names">${s.lista.map((e) => `
        <button class="mk-name ${e.Id === recordado ? 'last' : ''}" data-id="${U.esc(e.Id)}">
          <span class="avatar">${U.esc(U.iniciales(e.Nombre))}</span>
          <span><b>${U.esc(e.Nombre)}</b><small>${U.esc(e.Cargo || 'Empleado')}</small></span>
        </button>`).join('') || `<div class="card empty">${U.icon('users')}<b>Aún no hay empleados</b>El dueño debe registrarlos en el sistema.</div>`}</div>`;
    root.querySelectorAll('.mk-name').forEach((b) => b.onclick = () => {
      s.emp = s.lista.find((e) => e.Id === b.dataset.id); pasoPin();
    });
  }

  /* ---------- 2. PIN ---------- */
  function pasoPin() {
    s.pin = '';
    root.innerHTML = `
      <button class="mk-back" id="mk-back">‹ Cambiar nombre</button>
      <div class="card mk-pincard">
        <span class="avatar lg">${U.esc(U.iniciales(s.emp.Nombre))}</span>
        <h2>${U.esc(s.emp.Nombre)}</h2>
        <p class="muted">Escribe tu PIN</p>
        <div class="mk-dots" id="mk-dots"></div>
        <p class="form-error" id="mk-err" style="color:var(--bad);min-height:20px"></p>
        <div class="mk-pad">${[1, 2, 3, 4, 5, 6, 7, 8, 9, 'borrar', 0, 'ok'].map((k) =>
          `<button type="button" data-k="${k}" class="${k === 'ok' ? 'ok' : k === 'borrar' ? 'del' : ''}">${k === 'borrar' ? '⌫' : k === 'ok' ? 'Entrar' : k}</button>`).join('')}</div>
      </div>`;
    document.getElementById('mk-back').onclick = pasoNombre;
    const dots = () => { document.getElementById('mk-dots').innerHTML = Array.from({ length: Math.max(4, s.pin.length) }, (_, i) => `<i class="${i < s.pin.length ? 'on' : ''}"></i>`).join(''); };
    dots();
    const enviar = async (btn) => {
      const err = document.getElementById('mk-err');
      if (s.pin.length < 4) { err.textContent = 'El PIN tiene de 4 a 6 números.'; return; }
      const restore = U.busy(btn, '…');
      try {
        const r = await API.call('marca.estado', { empleadoId: s.emp.Id, pin: s.pin });
        localStorage.setItem('te_emp_id', s.emp.Id);
        s.tipo = r.siguiente; s.ultima = r.ultima;
        pasoMarcar();
      } catch (e) { restore(); err.textContent = e.message; s.pin = ''; dots(); }
    };
    root.querySelectorAll('.mk-pad button').forEach((b) => b.onclick = () => {
      const k = b.dataset.k;
      if (k === 'borrar') s.pin = s.pin.slice(0, -1);
      else if (k === 'ok') return enviar(b);
      else if (s.pin.length < 6) s.pin += k;
      document.getElementById('mk-err').textContent = '';
      dots();
    });
  }

  /* ---------- 3. Marcar: tipo + cámara + nota + GPS ---------- */
  function pasoMarcar() {
    s.foto = '';
    root.innerHTML = `
      <button class="mk-back" id="mk-back">‹ Salir</button>
      <div class="card">
        <div class="mk-hi">Hola, <b>${U.esc(s.emp.Nombre.split(' ')[0])}</b>
          ${s.ultima ? `<small>Tu última marca de hoy: ${U.esc(s.ultima.tipo)} a las ${U.esc(s.ultima.hora)}</small>` : '<small>Aún no has marcado hoy.</small>'}</div>
        <button type="button" class="mk-aviso-btn" id="mk-aviso">${U.icon('bell')}<span><b>Avisar atraso o falta</b><small>¿Llegarás tarde o no puedes venir? Avísale al dueño aquí</small></span></button>
        <div class="mk-tipos">
          <button type="button" data-t="Entrada" class="in ${s.tipo === 'Entrada' ? 'on' : ''}">${U.icon('in')}ENTRADA</button>
          <button type="button" data-t="Salida" class="out ${s.tipo === 'Salida' ? 'on' : ''}">${U.icon('out')}SALIDA</button>
        </div>
        <div class="mk-cam" id="mk-cam">
          <video id="mk-video" playsinline autoplay muted></video>
          <img id="mk-shot" alt="Tu foto" class="hidden">
          <div class="mk-cam-msg" id="mk-cam-msg">${U.icon('camera')}<span>Activando cámara…</span></div>
        </div>
        <div class="mk-cam-act">
          <button type="button" class="btn btn-dark btn-block" id="mk-snap" disabled>${U.icon('camera')} Tomar foto</button>
          <button type="button" class="btn btn-ghost btn-block hidden" id="mk-retake">${U.icon('refresh')} Repetir foto</button>
        </div>
        <label class="field" style="margin-top:12px"><span>Nota</span>
          <textarea id="mk-nota" maxlength="300" placeholder="Ej.: Llegué al local / Salgo a almorzar / Voy donde un cliente"></textarea></label>
        <div class="mk-gps" id="mk-gps">${U.icon('pin')}<span>Buscando tu ubicación…</span></div>
        <p class="form-error" id="mk-err" style="color:var(--bad)"></p>
        <button type="button" class="btn btn-gold btn-lg btn-block" id="mk-ok">${U.icon('check')} Registrar <span id="mk-ok-t">${s.tipo.toUpperCase()}</span></button>
      </div>`;
    document.getElementById('mk-back').onclick = () => { s.emp = null; pasoNombre(); };
    root.querySelectorAll('.mk-tipos button').forEach((b) => b.onclick = () => {
      s.tipo = b.dataset.t;
      root.querySelectorAll('.mk-tipos button').forEach((x) => x.classList.toggle('on', x === b));
      document.getElementById('mk-ok-t').textContent = s.tipo.toUpperCase();
    });
    document.getElementById('mk-snap').onclick = tomarFoto;
    document.getElementById('mk-retake').onclick = () => { s.foto = ''; mostrarVideo(true); };
    document.getElementById('mk-ok').onclick = registrar;
    document.getElementById('mk-aviso').onclick = pasoAviso;
    iniciarCamara();
    iniciarGps();
  }

  /* ---------- Avisar atraso o falta (queda pendiente para el dueño) ---------- */
  function pasoAviso() {
    pararCamara();
    const iso = (n) => { const d = new Date(Date.now() + s.offset); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
    const v = { tipo: 'tarde', fecha: iso(0), motivo: '', foto: '' };
    const pintar = () => {
      root.innerHTML = `
        <button class="mk-back" id="mk-back">‹ Volver a marcar</button>
        <div class="card">
          <h2 style="margin:0 0 4px">Avisar al dueño</h2>
          <p class="muted" style="margin:0 0 14px">Tu aviso queda pendiente hasta que el dueño lo apruebe.</p>
          <div class="mk-tipos">
            <button type="button" data-t="tarde" class="in ${v.tipo === 'tarde' ? 'on' : ''}">${U.icon('clock')}LLEGARÉ TARDE</button>
            <button type="button" data-t="falta" class="out ${v.tipo === 'falta' ? 'on' : ''}">${U.icon('close')}NO PUEDO IR</button>
          </div>
          <div class="field" style="margin-top:12px"><span>¿Qué día?</span>
            <div class="seg" id="av-dia"><button type="button" data-f="${iso(0)}" class="${v.fecha === iso(0) ? 'on' : ''}">Hoy</button>
              <button type="button" data-f="${iso(1)}" class="${v.fecha === iso(1) ? 'on' : ''}">Mañana</button>
              <input type="date" id="av-fecha" value="${v.fecha}" min="${iso(-1)}" max="${iso(14)}" aria-label="Otra fecha"></div></div>
          <label class="field"><span>Motivo</span><textarea id="av-mot" maxlength="300" placeholder="Ej.: Amaneció lloviendo fuerte / Estoy enfermo / Cita médica">${U.esc(v.motivo)}</textarea></label>
          <label class="btn btn-ghost btn-block" style="cursor:pointer">${U.icon('camera')} ${v.foto ? 'Cambiar foto' : 'Adjuntar foto (opcional)'}
            <input type="file" accept="image/*" id="av-foto" hidden></label>
          ${v.foto ? `<img src="${v.foto}" alt="" style="max-width:100%;max-height:200px;display:block;margin:10px auto;border-radius:10px">` : ''}
          <p class="form-error" id="mk-err" style="color:var(--bad)"></p>
          <button type="button" class="btn btn-gold btn-lg btn-block" id="av-ok">${U.icon('check')} Enviar aviso</button>
        </div>`;
      const leer = () => { v.motivo = document.getElementById('av-mot').value; v.fecha = document.getElementById('av-fecha').value || v.fecha; };
      document.getElementById('mk-back').onclick = pasoMarcar;
      root.querySelectorAll('.mk-tipos button').forEach((b) => b.onclick = () => { leer(); v.tipo = b.dataset.t; pintar(); });
      root.querySelectorAll('#av-dia button').forEach((b) => b.onclick = () => { leer(); v.fecha = b.dataset.f; pintar(); });
      document.getElementById('av-fecha').onchange = () => { leer(); pintar(); };
      document.getElementById('av-foto').onchange = async (e) => {
        const f = e.target.files[0]; if (!f) return;
        leer();
        try { v.foto = await U.comprimirImagen(f, 1000, 0.75); } catch (x) { U.toast('No se pudo abrir la foto.', 'err'); }
        pintar();
      };
      document.getElementById('av-ok').onclick = async (e) => {
        leer();
        const err = document.getElementById('mk-err');
        if (v.motivo.trim().length < 3) { err.textContent = 'Escribe el motivo.'; return; }
        const restore = U.busy(e.currentTarget, 'Enviando…');
        try {
          const r = await API.call('marca.aviso', { empleadoId: s.emp.Id, pin: s.pin, tipo: v.tipo, fecha: v.fecha, motivo: v.motivo, foto: v.foto });
          root.innerHTML = `<div class="card mk-ok"><div class="exito-ic">${U.icon('check')}</div>
            <h2>Aviso enviado</h2><p><b>${U.esc(r.aviso)}</b> · ${U.fecha(r.fecha + 'T12:00')}</p>
            <p class="muted">El dueño lo revisará. Si llegas, igual marca tu ENTRADA con foto.</p>
            <button class="btn btn-primary btn-block" id="mk-fin">Listo</button></div>`;
          document.getElementById('mk-fin').onclick = () => { s.emp = null; pasoNombre(); };
        } catch (x) { restore(); err.textContent = x.message; }
      };
    };
    pintar();
  }

  async function iniciarCamara() {
    const msg = document.getElementById('mk-cam-msg');
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      msg.innerHTML = `${U.icon('alert')}<span>Este navegador no permite usar la cámara. Abre la página en Chrome o Safari actualizado.</span>`;
      return;
    }
    try {
      pararCamara();
      s.stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 960 }, height: { ideal: 960 } }, audio: false });
      const v = document.getElementById('mk-video');
      if (!v) return pararCamara();
      v.srcObject = s.stream;
      await v.play().catch(() => {});
      msg.classList.add('hidden');
      document.getElementById('mk-snap').disabled = false;
    } catch (e) {
      msg.innerHTML = `${U.icon('alert')}<span>${e && e.name === 'NotAllowedError'
        ? 'Debes permitir el uso de la cámara para marcar. Toca el candado de la barra de direcciones y permite la cámara.'
        : 'No se pudo abrir la cámara.'}</span><button class="btn btn-sm btn-primary" id="mk-cam-retry">Reintentar</button>`;
      const r = document.getElementById('mk-cam-retry'); if (r) r.onclick = iniciarCamara;
    }
  }

  function pararCamara() {
    if (s.stream) { s.stream.getTracks().forEach((t) => t.stop()); s.stream = null; }
    if (s.watch != null && navigator.geolocation) { navigator.geolocation.clearWatch(s.watch); s.watch = null; }
  }

  function mostrarVideo(si) {
    document.getElementById('mk-video').classList.toggle('hidden', !si);
    document.getElementById('mk-shot').classList.toggle('hidden', si);
    document.getElementById('mk-snap').classList.toggle('hidden', !si);
    document.getElementById('mk-retake').classList.toggle('hidden', si);
  }

  function tomarFoto() {
    const v = document.getElementById('mk-video');
    if (!v.videoWidth) { U.toast('La cámara aún no está lista.', 'warn'); return; }
    const max = 900, esc = Math.min(1, max / Math.max(v.videoWidth, v.videoHeight));
    const c = document.createElement('canvas');
    c.width = Math.round(v.videoWidth * esc); c.height = Math.round(v.videoHeight * esc);
    const ctx = c.getContext('2d');
    ctx.drawImage(v, 0, 0, c.width, c.height);
    s.foto = c.toDataURL('image/jpeg', 0.75);
    document.getElementById('mk-shot').src = s.foto;
    mostrarVideo(false);
  }

  function iniciarGps() {
    const box = document.getElementById('mk-gps');
    s.gps = null; s.gpsErr = '';
    if (!navigator.geolocation) { s.gpsErr = 'Tu navegador no da la ubicación.'; box.innerHTML = `${U.icon('alert')}<span>${s.gpsErr}</span>`; return; }
    s.watch = navigator.geolocation.watchPosition((p) => {
      s.gps = { lat: p.coords.latitude, lng: p.coords.longitude, precision: p.coords.accuracy };
      const b = document.getElementById('mk-gps');
      if (b) { b.className = 'mk-gps ok'; b.innerHTML = `${U.icon('pin')}<span>Ubicación lista (precisión ±${Math.round(p.coords.accuracy)} m)</span>`; }
    }, (e) => {
      s.gpsErr = e.code === 1 ? 'Permite la ubicación para marcar.' : 'No se pudo obtener tu ubicación.';
      const b = document.getElementById('mk-gps');
      if (b && !s.gps) { b.className = 'mk-gps bad'; b.innerHTML = `${U.icon('alert')}<span>${s.gpsErr}</span>`; }
    }, { enableHighAccuracy: true, maximumAge: 15000, timeout: 20000 });
  }

  async function registrar(ev) {
    const err = document.getElementById('mk-err');
    err.textContent = '';
    const nota = document.getElementById('mk-nota').value.trim();
    if (!s.tipo) { err.textContent = 'Elige ENTRADA o SALIDA.'; return; }
    if (!s.foto) { err.textContent = 'Toma tu foto con la cámara.'; return; }
    if (nota.length < 2) { err.textContent = 'Escribe una nota corta.'; return; }
    if (!s.gps && !(await U.confirm('Aún no tenemos tu ubicación. Si marcas sin GPS, el dueño lo verá en rojo. ¿Marcar igual?', { titulo: 'Sin ubicación', ok: 'Marcar sin GPS' }))) return;
    const btn = ev.currentTarget || document.getElementById('mk-ok');
    const restore = U.busy(btn, 'Registrando…');
    try {
      const r = await API.call('marca.registrar', { empleadoId: s.emp.Id, pin: s.pin, tipo: s.tipo, foto: s.foto, nota,
        lat: s.gps ? s.gps.lat : '', lng: s.gps ? s.gps.lng : '', precision: s.gps ? s.gps.precision : '' });
      pararCamara();
      confirmacion(r);
    } catch (e) { restore(); err.textContent = e.message; }
  }

  /* ---------- 4. Confirmación ---------- */
  function confirmacion(r) {
    const lat = r.lat != null ? r.lat : r.localLat, lng = r.lat != null ? r.lng : r.localLng;
    const d = 0.004;
    const mapa = lat != null && (lat || lng) ? `https://www.openstreetmap.org/export/embed.html?bbox=${lng - d},${lat - d},${lng + d},${lat + d}&layer=mapnik&marker=${lat},${lng}` : '';
    const dist = r.distanciaM === '' || r.distanciaM == null ? null : Number(r.distanciaM);
    root.innerHTML = `
      <div class="card mk-done ${r.tipo === 'Entrada' ? 'in' : 'out'}">
        <div class="exito-ic">${U.icon('check')}</div>
        <p class="mk-done-t">${U.esc(r.tipo.toUpperCase())} registrada</p>
        <div class="mk-done-h">${U.esc(r.hora)}</div>
        <p class="muted" style="margin:0">${U.esc(r.empleado)} · ${U.fecha(r.fecha + 'T12:00')}</p>
        <div class="mk-dist ${r.dentro ? 'ok' : 'bad'}">${U.icon('pin')}
          ${!r.conGps ? 'Marcado sin ubicación GPS' : dist == null ? 'Ubicación guardada' : `A <b>${dist >= 1000 ? U.qty(U.round(dist / 1000, 1)) + ' km' : dist + ' m'}</b> del local${r.dentro ? ' ✓' : ` (fuera de los ${r.radioM} m)`}`}</div>
        ${mapa ? `<iframe class="mk-map" title="Mapa" src="${mapa}" loading="lazy"></iframe>` : ''}
        <button class="btn btn-primary btn-block btn-lg" id="mk-fin" style="margin-top:14px">Listo</button>
      </div>`;
    document.getElementById('mk-fin').onclick = () => { s.emp = null; s.pin = ''; pasoNombre(); };
  }

  window.addEventListener('pagehide', pararCamara);
  pasoNombre();
})();
