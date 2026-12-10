/**
 * Drive.gs — Archivos (fotos, PDFs) en Google Drive.
 * Estructura:  TERMOELECTRIC - Sistema / <Sección> / <AÑO> / <MM-Mes> / archivo
 */

const MESES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio',
  'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];

function carpetaRaiz_() {
  const props = PropertiesService.getScriptProperties();
  const id = props.getProperty('DRIVE_ROOT_ID');
  if (id) {
    try { return DriveApp.getFolderById(id); } catch (e) { /* se recrea abajo */ }
  }
  const f = DriveApp.createFolder('TERMOELECTRIC - Sistema');
  props.setProperty('DRIVE_ROOT_ID', f.getId());
  return f;
}

/** Devuelve (creando si hace falta) la carpeta raíz/partes[0]/partes[1]/... */
function carpeta_(partes) {
  let f = carpetaRaiz_();
  (partes || []).forEach(function (nombre) {
    const it = f.getFoldersByName(nombre);
    f = it.hasNext() ? it.next() : f.createFolder(nombre);
  });
  return f;
}

/** ['Notas de venta','2026','12-Diciembre'] para la fecha dada. */
function rutaPorFecha_(seccion, fecha) {
  const d = fecha || new Date();
  const anio = Utilities.formatDate(d, TZ, 'yyyy');
  const mes = Number(Utilities.formatDate(d, TZ, 'M'));
  return [seccion, anio, ('0' + mes).slice(-2) + '-' + MESES[mes - 1]];
}

function compartir_(file) {
  try {
    file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  } catch (e) {
    console.warn('No se pudo compartir por enlace: ' + e);
  }
}

function infoArchivo_(file) {
  const id = file.getId();
  return {
    id: id,
    url: file.getUrl(),
    thumb: 'https://drive.google.com/thumbnail?id=' + id + '&sz=w800'
  };
}

/** Guarda un dataURL (data:image/jpeg;base64,...) en Drive. */
function guardarBase64_(dataUrl, partes, nombreArchivo) {
  const m = String(dataUrl || '').match(/^data:([^;]+);base64,(.+)$/);
  if (!m) throw new Error('Archivo no válido.');
  const bytes = Utilities.base64Decode(m[2]);
  if (bytes.length > 8 * 1024 * 1024) throw new Error('El archivo supera 8 MB.');
  const blob = Utilities.newBlob(bytes, m[1], nombreArchivo);
  const file = carpeta_(partes).createFile(blob);
  compartir_(file);
  return infoArchivo_(file);
}

/** Guarda un Blob (ej. PDF generado) en Drive. */
function guardarBlob_(blob, partes, nombreArchivo) {
  if (nombreArchivo) blob.setName(nombreArchivo);
  const file = carpeta_(partes).createFile(blob);
  compartir_(file);
  return infoArchivo_(file);
}
