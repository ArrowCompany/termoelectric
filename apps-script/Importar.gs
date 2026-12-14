/**
 * Importar.gs — Pasar a inventario lo anotado en un cuaderno, desde una foto.
 *
 * La foto se lee con Gemini (Google AI Studio, plan gratis). La clave se guarda en las
 * propiedades privadas del script (PropertiesService), nunca en la hoja ni en la página.
 * Nada entra al stock sin que el usuario revise la tabla y toque "Guardar".
 */

const IA_PROP_CLAVE = 'GEMINI_API_KEY';
const IA_PROP_MODELO = 'GEMINI_MODELO';
const IA_MODELOS = ['gemini-2.5-flash', 'gemini-flash-latest', 'gemini-2.0-flash'];

function iaClave_() { return PropertiesService.getScriptProperties().getProperty(IA_PROP_CLAVE) || ''; }

/** ¿Está activa la lectura de fotos? (no devuelve la clave) */
function iaEstado_() {
  const k = iaClave_();
  return { activa: !!k, termina: k ? k.slice(-4) : '' };
}

/** Guarda (o quita, si viene vacía) la clave de Gemini. Solo admin. */
function iaClaveSave_(d) {
  const k = String(d.clave || '').trim();
  const props = PropertiesService.getScriptProperties();
  if (!k) { props.deleteProperty(IA_PROP_CLAVE); return iaEstado_(); }
  // Google entrega claves "AIza…" (AI Studio) y claves nuevas "AQ.…"; Gemini decide si sirve en la prueba de abajo
  if (!/^[0-9A-Za-z._\-]{20,300}$/.test(k)) throw new Error('La clave no parece válida: cópiala completa, sin espacios.');
  // Probar la clave antes de guardarla
  // Prueba mínima y rápida (sin "pensar"), con tiempo límite por modelo
  const r = iaLlamar_(k, { contents: [{ parts: [{ text: 'Responde solo: ok' }] }], generationConfig: { maxOutputTokens: 5, thinkingConfig: { thinkingBudget: 0 } } });
  if (!r.ok) throw new Error(r.error);
  props.setProperty(IA_PROP_CLAVE, k);
  props.setProperty(IA_PROP_MODELO, r.modelo);
  return iaEstado_();
}

/** Llama a Gemini probando modelos hasta que uno responda. {ok, data, modelo} | {ok:false, error} */
function iaLlamar_(clave, cuerpo) {
  const guardado = PropertiesService.getScriptProperties().getProperty(IA_PROP_MODELO);
  const modelos = guardado ? [guardado].concat(IA_MODELOS.filter(function (m) { return m !== guardado; })) : IA_MODELOS;
  let ultimo = 'No se pudo conectar con Gemini.';
  for (let i = 0; i < modelos.length; i++) {
    let res;
    try {
      res = UrlFetchApp.fetch('https://generativelanguage.googleapis.com/v1beta/models/' + modelos[i] + ':generateContent', {
        method: 'post', contentType: 'application/json', muteHttpExceptions: true,
        headers: { 'x-goog-api-key': clave }, payload: JSON.stringify(cuerpo)
      });
    } catch (err) {
      const m = String(err && err.message || err);
      if (/permis|autoriz|authoriz|UrlFetchApp/i.test(m)) {
        return { ok: false, error: 'Falta autorizar el sistema para usar internet. El dueño debe abrir Apps Script y ejecutar la función "autorizarIA" una vez.' };
      }
      return { ok: false, error: 'No se pudo conectar con Gemini: ' + m };
    }
    const code = res.getResponseCode();
    let j = {};
    try { j = JSON.parse(res.getContentText() || '{}'); } catch (e) { j = {}; }
    if (code === 200) return { ok: true, data: j, modelo: modelos[i] };
    const msg = (j.error && j.error.message) || ('HTTP ' + code);
    if (code === 404) { ultimo = msg; continue; }                 // modelo no disponible: probar el siguiente
    if ((code === 400 && /API key/i.test(msg)) || code === 401) return { ok: false, error: 'La clave de Gemini no es válida. Cópiala completa otra vez desde AI Studio.' };
    if (code === 400 && /thinking/i.test(msg) && cuerpo.generationConfig && cuerpo.generationConfig.thinkingConfig) {
      // Modelo que no acepta thinkingConfig: reintentar sin él
      delete cuerpo.generationConfig.thinkingConfig; i--; continue;
    }
    if (code === 403) return { ok: false, error: 'Gemini rechazó la clave (403). Revisa que esté activa en Google AI Studio.' };
    if (code === 429) return { ok: false, error: 'Se alcanzó el límite gratis de Gemini por ahora. Intenta en unos minutos o mañana.' };
    return { ok: false, error: 'Gemini respondió con error: ' + msg };
  }
  return { ok: false, error: 'Ningún modelo de Gemini disponible: ' + ultimo };
}

function normalizarNombre_(s) {
  return String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, ' ').trim();
}

/** Lee la foto del cuaderno y devuelve las filas para revisar. */
function invFotoLeer_(d) {
  const clave = iaClave_();
  if (!clave) throw new Error('La lectura de fotos no está activada. El dueño debe pegar la clave de Gemini en Ajustes.');
  const m = String(d.imagen || '').match(/^data:(image\/[a-z+]+);base64,(.+)$/);
  if (!m) throw new Error('Falta la foto.');
  if (m[2].length > 7000000) throw new Error('La foto es muy pesada.');

  const productos = leerTabla_('Productos').filter(function (p) { return bool_(p.Activo, true); });
  const catalogo = productos.slice(0, 600).map(function (p) { return p.Codigo + ' | ' + p.Nombre + (p.Marca ? ' | ' + p.Marca : ''); }).join('\n');

  const prompt =
    'Eres asistente de inventario de un taller de línea blanca (aires acondicionados, refrigeradoras, lavadoras, cocinas, microondas, gases refrigerantes y repuestos) en Ecuador.\n' +
    'La imagen es una foto de un cuaderno (puede ser letra a mano) con productos anotados. Extrae CADA producto anotado, uno por fila, en el mismo orden.\n' +
    'Reglas:\n' +
    '- nombre: como está escrito, corrigiendo solo ortografía evidente. No inventes productos.\n' +
    '- cantidad: el número de unidades/libras/metros anotado; 0 si no hay.\n' +
    '- unidad: "unidad", "libra" o "metro" (lb, lbs, libras = libra; m, mts = metro; si no se sabe, unidad).\n' +
    '- costo y precio: en dólares, número sin símbolo; 0 si no está. Si hay un solo valor y no se sabe si es costo o precio, ponlo en precio.\n' +
    '- categoria: una de ' + CATEGORIAS.join(', ') + '.\n' +
    '- marca: si aparece; si no, vacío.\n' +
    '- codigo: si el producto es claramente uno de esta lista de productos existentes, pon su código; si no, vacío.\n' +
    '- dudoso: true si alguna parte de la fila no se lee bien.\n' +
    'Si la foto no es una lista de productos, devuelve items vacío y explica en nota.\n\n' +
    'Productos existentes (código | nombre | marca):\n' + (catalogo || '(ninguno)');

  const cuerpo = {
    contents: [{ parts: [{ inline_data: { mime_type: m[1], data: m[2] } }, { text: prompt }] }],
    generationConfig: {
      temperature: 0,
      responseMimeType: 'application/json',
      responseSchema: {
        type: 'OBJECT',
        properties: {
          nota: { type: 'STRING' },
          items: {
            type: 'ARRAY',
            items: {
              type: 'OBJECT',
              properties: {
                nombre: { type: 'STRING' }, cantidad: { type: 'NUMBER' }, unidad: { type: 'STRING' },
                costo: { type: 'NUMBER' }, precio: { type: 'NUMBER' }, categoria: { type: 'STRING' },
                marca: { type: 'STRING' }, codigo: { type: 'STRING' }, dudoso: { type: 'BOOLEAN' }
              },
              required: ['nombre', 'cantidad']
            }
          }
        },
        required: ['items']
      }
    }
  };
  const r = iaLlamar_(clave, cuerpo);
  if (!r.ok) throw new Error(r.error);

  let salida = {};
  try {
    const parts = r.data.candidates[0].content.parts;
    salida = JSON.parse(parts.map(function (p) { return p.text || ''; }).join(''));
  } catch (err) {
    throw new Error('No se pudo leer la foto. Toma otra con buena luz y el cuaderno derecho.');
  }
  return { items: emparejarFilas_(salida.items || [], productos), nota: String(salida.nota || '') };
}

/** Limpia lo que devolvió la IA y lo une con los productos existentes. */
function emparejarFilas_(items, productos) {
  const porCodigo = {}, porNombre = {};
  productos.forEach(function (p) {
    porCodigo[String(p.Codigo).toUpperCase()] = p;
    porNombre[normalizarNombre_(p.Nombre)] = p;
  });
  return items.filter(function (x) { return x && String(x.nombre || '').trim(); }).slice(0, 150).map(function (x) {
    const p = porCodigo[String(x.codigo || '').trim().toUpperCase()] || porNombre[normalizarNombre_(x.nombre)] || null;
    const unidad = UNIDADES.indexOf(x.unidad) >= 0 ? x.unidad : (p ? p.Unidad : 'unidad');
    return {
      nombre: String(x.nombre).trim().slice(0, 120),
      cantidad: Math.max(0, redondear_(x.cantidad, 3) || 0),
      unidad: unidad,
      costo: Math.max(0, redondear_(x.costo, 4) || 0),
      precio: Math.max(0, redondear_(x.precio, 2) || 0),
      categoria: CATEGORIAS.indexOf(x.categoria) >= 0 ? x.categoria : (p ? p.Categoria : 'Otros'),
      marca: String(x.marca || '').trim().slice(0, 60),
      dudoso: !!x.dudoso,
      existente: p ? { codigo: String(p.Codigo), nombre: p.Nombre, stock: num_(p.Stock), unidad: p.Unidad } : null
    };
  });
}

/**
 * Guarda las filas revisadas.
 * d.modo: 'sumar' (entrada al stock) | 'conteo' (el stock queda igual a lo anotado).
 * d.precios: true = actualizar costo/precio de los existentes cuando vengan > 0.
 * d.items: [{codigo?, nombre, categoria, unidad, cantidad, costo, precio, marca}]
 */
function invImportar_(d, u) {
  const filas = Array.isArray(d.items) ? d.items : [];
  if (!filas.length) throw new Error('No hay productos para guardar.');
  if (filas.length > 150) throw new Error('Máximo 150 productos por vez.');
  const conteo = d.modo === 'conteo';
  return conLock_(function () {
    const res = { creados: 0, actualizados: 0, errores: [], alertas: [] };
    filas.forEach(function (x, i) {
      try {
        const cant = redondear_(x.cantidad, 3) || 0;
        if (cant < 0) throw new Error('cantidad negativa');
        const codigo = String(x.codigo || '').trim().toUpperCase();
        if (codigo) {
          const p = buscarProducto_(codigo);
          if (!p) throw new Error('el producto ' + codigo + ' ya no existe');
          if (d.precios) {
            const cambios = {};
            if (num_(x.costo) > 0) cambios.Costo = redondear_(x.costo, 4);
            if (num_(x.precio) > 0) cambios.Precio = redondear_(x.precio, 2);
            if (Object.keys(cambios).length) { cambios.Actualizado = new Date(); actualizarFila_('Productos', p._row, cambios); }
          }
          let mov = null;
          if (conteo) mov = moverStock_({ codigo: codigo, tipo: 'Ajuste', cantidad: cant, nota: 'Conteo desde foto del cuaderno', usuario: u.nombre });
          else if (cant > 0) mov = moverStock_({ codigo: codigo, tipo: 'Entrada', cantidad: cant, nota: 'Importado desde foto del cuaderno', usuario: u.nombre });
          if (mov && mov.alerta) res.alertas.push(mov.alerta);
          res.actualizados++;
        } else {
          const r = productoSave_({
            Nombre: x.nombre, Categoria: x.categoria, Unidad: x.unidad, Marca: x.marca,
            Costo: x.costo, Precio: x.precio, Stock: cant, StockMin: ''
          }, u);
          if (r.alerta) res.alertas.push(r.alerta);
          res.creados++;
        }
      } catch (err) {
        res.errores.push('Fila ' + (i + 1) + ' (' + String(x.nombre || '') + '): ' + (err && err.message || err));
      }
    });
    return res;
  });
}

/**
 * Ejecutar UNA VEZ desde el editor de Apps Script (botón ▶ Ejecutar) para dar permiso
 * al sistema de conectarse a Gemini. Google pedirá autorizar "conectarse a un servicio externo".
 */
function autorizarIA() {
  UrlFetchApp.fetch('https://generativelanguage.googleapis.com/', { muteHttpExceptions: true });
  Logger.log('Listo: el sistema ya puede usar Gemini. Ahora pega la clave en Ajustes del sistema.');
}

/* ---------------- Ventas: buscar producto por foto ---------------- */

/**
 * d = { imagen: dataURL } → { descripcion, busqueda, productos: [{ codigo, confianza }] }
 * Gemini mira la foto (etiqueta, marca, forma) y elige los productos más parecidos del inventario.
 * Solo se devuelven códigos que existen y están activos; si no hay ninguno, se sugiere un texto para buscar.
 */
function ventaFotoBuscar_(d) {
  const clave = iaClave_();
  if (!clave) throw new Error('La búsqueda por foto no está activada. El dueño debe pegar la clave de Gemini en Ajustes.');
  const m = String(d.imagen || '').match(/^data:(image\/[a-z+]+);base64,(.+)$/);
  if (!m) throw new Error('Falta la foto.');
  if (m[2].length > 7000000) throw new Error('La foto es muy pesada.');

  const productos = leerTabla_('Productos').filter(function (p) { return bool_(p.Activo, true); });
  if (!productos.length) throw new Error('El inventario está vacío.');
  const catalogo = productos.slice(0, 800).map(function (p) {
    return p.Codigo + ' | ' + p.Nombre + (p.Marca ? ' | ' + p.Marca : '') + ' | ' + (p.Categoria || '');
  }).join('\n');

  const prompt =
    'Eres vendedor de un local de repuestos y servicio de línea blanca (aires acondicionados, refrigeradoras, lavadoras, cocinas, microondas, gases refrigerantes) en Ecuador.\n' +
    'La foto muestra UN producto que un cliente quiere comprar. Lee etiquetas, marca, modelo, medidas (BTU, µF, voltios, pulgadas, HP, tipo de gas) y forma.\n' +
    'Luego elige de la lista de inventario los productos que más se parecen, del más probable al menos probable (máximo 5).\n' +
    'Reglas:\n' +
    '- descripcion: qué es el producto en pocas palabras, con las medidas que se lean (ej. "Capacitor 35+5 µF 440 V").\n' +
    '- busqueda: 1 a 3 palabras clave para buscarlo en el inventario (ej. "capacitor 35").\n' +
    '- candidatos: solo códigos que estén EXACTAMENTE en la lista. confianza de 0 a 100. Si nada se parece, lista vacía. No inventes códigos.\n' +
    '- Si la medida de la foto no coincide con la del producto, baja la confianza.\n\n' +
    'Inventario (código | nombre | marca | categoría):\n' + catalogo;

  const cuerpo = {
    contents: [{ parts: [{ inline_data: { mime_type: m[1], data: m[2] } }, { text: prompt }] }],
    generationConfig: {
      temperature: 0,
      responseMimeType: 'application/json',
      responseSchema: {
        type: 'OBJECT',
        properties: {
          descripcion: { type: 'STRING' },
          busqueda: { type: 'STRING' },
          candidatos: { type: 'ARRAY', items: { type: 'OBJECT', properties: { codigo: { type: 'STRING' }, confianza: { type: 'NUMBER' } }, required: ['codigo'] } }
        },
        required: ['descripcion', 'candidatos']
      }
    }
  };
  const r = iaLlamar_(clave, cuerpo);
  if (!r.ok) throw new Error(r.error);
  let salida = {};
  try {
    salida = JSON.parse(r.data.candidates[0].content.parts.map(function (p) { return p.text || ''; }).join(''));
  } catch (err) {
    throw new Error('No se pudo reconocer la foto. Toma otra con buena luz y que se vea la etiqueta.');
  }
  return ventaFotoResultado_(salida, productos);
}

/** Valida lo que respondió Gemini contra el inventario (separado para poder probarlo). */
function ventaFotoResultado_(salida, productos) {
  const activos = {};
  productos.forEach(function (p) { activos[String(p.Codigo).trim().toUpperCase()] = String(p.Codigo); });
  const vistos = {};
  const lista = [];
  (salida.candidatos || []).forEach(function (c) {
    const k = String(c && c.codigo || '').trim().toUpperCase();
    if (!activos[k] || vistos[k]) return;
    vistos[k] = true;
    lista.push({ codigo: activos[k], confianza: Math.max(0, Math.min(100, Math.round(num_(c.confianza)))) });
  });
  lista.sort(function (a, b) { return b.confianza - a.confianza; });
  return {
    descripcion: String(salida.descripcion || '').trim().slice(0, 140),
    busqueda: String(salida.busqueda || '').trim().slice(0, 60),
    productos: lista.slice(0, 5)
  };
}
