# TERMOELECTRIC · Sistema de gestión

Sistema web para **TERMOELECTRIC** (servicios y repuestos de línea blanca, Guayaquil — WhatsApp 0968461807 · @termoelectric).
Desarrollado por **Arrow Company**.

- **Frontend:** HTML + CSS + JavaScript puro → GitHub Pages (mobile-first).
- **Backend:** Google Apps Script (Web App) → API JSON.
- **Base de datos:** Google Sheets (una hoja por tabla).
- **Archivos:** Google Drive (`TERMOELECTRIC - Sistema/<Sección>/<AÑO>/<MM-Mes>/`).

---

## Estado: FASES 4 y 5 ✅  (Fases 1 y 2 ✅ · Fase 3 pendiente)

### Fase 4 — Empleados + página para marcar

| Incluido | Detalle |
|---|---|
| Empleados (dueño) | Nombre, cargo, WhatsApp, horario (ej. 08:00 a 18:00), sueldo semanal, valor de la hora extra y PIN para marcar |
| Tabla semanal | Entrada, salida, horas trabajadas, horas extra (todo lo que pase de la hora de salida) y atrasos en **amarillo**; semana anterior / siguiente |
| Pago | Sueldo + horas extra × valor = total (ej. $180 + 4 h × $5 = $200) |
| Rol de pago | PDF con el mismo estilo de la nota (franja oscura, franjas grises) en `Drive/Roles de pago/AÑO/MES`, botón para enviarlo por WhatsApp al empleado. **Entra solo como gasto** (hoja Gastos, categoría Empleados); si se regenera, no se duplica |
| Revisión de marcas | Foto, hora, distancia al local y nota, con **Aprobar / Rechazar**. En **rojo** las marcas a más de 100 m (o sin GPS). Las rechazadas no cuentan en la semana |
| Página `/empleados/` | El empleado toca su nombre → PIN → ENTRADA o SALIDA → **foto con la cámara en vivo** (no hay opción de galería) + nota + GPS → confirmación con la hora, mini mapa y distancia. **La hora la pone el servidor.** 5 PIN errados = 10 min de bloqueo |
| Link para empleados | `https://arrowcompany.github.io/termoelectric/empleados/` (también en *Empleados → pestaña Empleados → Copiar*) |

### Fase 5 — App del técnico + Ingresos y gastos

| Incluido | Detalle |
|---|---|
| Clientes del técnico | Con sus equipos (Split, Central, Ventana, Mini split, Cassette, Otro · BTU 12.000/18.000/24.000/36.000), dirección, referencia y ubicación GPS opcional; historial de visitas |
| Agenda | Próximos mantenimientos, **vencidas en rojo**; botones Avisar por WhatsApp, Mapa y Atender |
| Nueva visita | Cliente y equipo, tipo de servicio (Instalación, Limpieza, Revisión técnica, Fuga de gas, Mantenimiento preventivo, Reparación, Otro), observaciones, hasta 6 fotos, **repuestos del inventario** (se descuentan con `moverStock_` y disparan alertas), mano de obra, método de pago y **firma del cliente** en pantalla |
| Al guardar | N° correlativo S-000001…, PDF del servicio (fotos + firma) en `Drive/Servicios técnicos/AÑO/MES`, botón de WhatsApp al cliente con el link y **próximo mantenimiento** a 3, 4, 5 o 10 meses, o fecha personalizada |
| Ingresos y gastos | En vivo (se actualiza cada 30 s): ingresos automáticos de cada visita, ingresos manuales (ej. flete $10) y gastos (Comida, Gasolina, Repuestos, Agua/bebidas, Implementos de trabajo, Otro) con foto opcional. Totales Ingresos · Gastos · **Balance**, de hoy, del mes y del mes anterior |
| Supervisor | El admin ve los registros de cada técnico (filtro por técnico). Los gastos del técnico **también se suman a Gastos del local** |
| **App aparte del técnico** | `https://arrowcompany.github.io/termoelectric/tecnico/` — entra con su usuario y PIN y **solo** ve: Agenda · Clientes · **+ Servicio** · Servicios · Monedero. No tiene inventario ni ventas (y no ve costos). Si un técnico entra al sistema central, se le manda a su app |
| Agenda de eventos | "Agendar": cliente, equipo, fecha, hora, tipo de servicio y nota. Se agrupa en Vencidas · Hoy · Mañana · Esta semana · Más adelante. "Atender" abre el servicio y al guardarlo el evento queda hecho (hoja **AgendaTec**) |
| Vista del dueño | *Servicio técnico → Resumen*: por técnico, servicios del mes, ingresos, gastos, balance y agenda; enlace para copiar la app |

**Datos de prueba (se cargan solos):** empleados *Pedro Gómez* y *María Salazar* (PIN **1234**) con marcas de la semana pasada; 3 clientes del técnico con equipos y visitas (una vencida).

### Fase 2 — Ventas + nota de venta PDF + WhatsApp + Clientes

| Incluido | Detalle |
|---|---|
| Punto de venta | Buscar → **Vender** → cantidad × precio → agregar más productos → **Cobrar** |
| Cobro | Billetes rápidos $5 · $10 · $20 · $50 · $100 · Exacto, o monto manual; calcula el vuelto. Efectivo / Transferencia |
| Cliente | Nombre, WhatsApp, cédula/RUC opcional; autocompleta si ya existe; "Consumidor final" con un toque |
| Al guardar | Número correlativo (000001…), descuenta stock (queda en Movimientos como "Venta"), PDF con logo en `Drive/Notas de venta/AÑO/MM-Mes`, botón de WhatsApp con mensaje + link del PDF |
| Notas de venta | Búsqueda por N°, cliente, WhatsApp o cédula; filtros Hoy / 7 días / Mes / fecha exacta; ver detalle, ver PDF, reenviar por WhatsApp, regenerar PDF |
| Clientes | Ficha con historial de compras, total gastado, ticket promedio; ranking de los que más compran; campo de descuento preparado (desactivado) |
| Descuento | En $ o en % sobre el total de la venta; aparece en el PDF y en el mensaje de WhatsApp |
| Transferencia | Banco, N° de transferencia (no se puede repetir) y foto del comprobante en `Drive/Comprobantes/AÑO/MES` |
| Abonos | "Abono (deja saldo)": el cliente paga una parte; en *Notas de venta → Pendientes* se registran los siguientes abonos hasta pagar todo (hoja **Abonos**) |
| Entrega | Entregado o Pendiente; botón "Marcar entregado" en la nota |
| Inicio | Ventas de hoy y del mes, por cobrar y por entregar. Admin y vendedor entran directo a **Ventas** |
| Inventario | Botón "Vender este producto" en la ficha del producto |

### Fase 1

| Incluido | Detalle |
|---|---|
| Estructura del repo | Ver abajo |
| Hojas de Sheets | Todas las tablas del proyecto (fases 1 a 5) se crean con `setup()` |
| API Apps Script | Login con usuario + PIN (cifrado), sesiones, roles, LockService en todas las escrituras |
| Diseño base | Menú lateral oscuro en PC, menú inferior en celular, colores del logo, formato `$8,50` |
| Inventario | Buscador instantáneo, indicadores, estados, fotos, historial de movimientos, entradas/salidas/ajustes |
| Alertas | Correo al dueño (MailApp) + campanita, **una sola vez** hasta que el producto se reponga |
| Ajustes | Datos del negocio, correo de alertas, ubicación del local, usuarios y PIN |
| Modo demo | Si `API_URL` está vacía, funciona con datos de prueba en el navegador |

---

## Estructura del repositorio

```
/
├── index.html              ← sistema principal (login + app)
├── .nojekyll
├── assets/
│   ├── logo.png            ← logo original en alta (para los PDF de las próximas fases)
│   ├── logo-web.jpg        ← logo liviano para las pantallas (41 KB)
│   ├── icon-192.jpg        ← ícono de la pestaña / pantalla de inicio del celular
│   └── logo.svg            ← respaldo si falta el logo
├── css/
│   └── styles.css
├── js/
│   ├── config.js           ← ⚙ aquí va la URL del Web App
│   ├── utils.js            ← dinero, fechas, íconos, modales
│   ├── api.js              ← conexión con Apps Script
│   ├── mock.js             ← modo demo (datos de prueba)
│   ├── app.js              ← login, menú, rutas, campanita
│   ├── marcar.js           ← página /empleados/ (cámara, GPS, PIN)
│   ├── tecnico-app.js      ← app aparte del técnico (/tecnico/)
│   └── views/
│       ├── inicio.js
│       ├── inventario.js
│       ├── ventas.js       ← punto de venta + registro de notas (fase 2)
│       ├── clientes.js     ← clientes y ranking (fase 2)
│       ├── empleados.js    ← semana, marcas, rol de pago (fase 4)
│       ├── tecnico.js      ← app del técnico (fase 5)
│       ├── caja-tecnico.js ← ingresos y gastos del técnico (fase 5)
│       └── ajustes.js
│   └── nota-template.js    ← copia de NotaVenta.gs para la vista previa del modo demo
├── apps-script/            ← código del backend (se copia a Apps Script, NO se ejecuta en GitHub)
│   ├── appsscript.json
│   ├── Code.gs             ← doGet/doPost y rutas
│   ├── Db.gs               ← lectura/escritura de hojas + LockService
│   ├── Auth.gs             ← login, PIN, usuarios
│   ├── Drive.gs            ← carpetas por año/mes
│   ├── Inventario.gs       ← productos, movimientos, alertas
│   ├── Ajustes.gs
│   ├── Ventas.gs           ← nota de venta, correlativo, PDF, registro (fase 2)
│   ├── Clientes.gs         ← clientes, WhatsApp, ranking (fase 2)
│   ├── NotaVenta.gs        ← diseño del PDF de la nota de venta (fase 2)
│   ├── Pdf.gs              ← piezas comunes de los PDF (rol de pago, servicio)
│   ├── Empleados.gs        ← empleados, marcas, semana, rol de pago (fase 4)
│   ├── Tecnico.gs          ← clientes/equipos, agenda, visitas, caja del técnico (fase 5)
│   └── Setup.gs            ← crea hojas y datos de prueba
├── empleados/index.html   ← página para marcar (fase 4)
└── tecnico/index.html     ← app del técnico (fase 5)
```

### Hojas de Google Sheets

| Hoja | Fase | Para qué |
|---|---|---|
| Config | 1 | Datos del negocio, correo de alertas, coordenadas del local, correlativos |
| Usuarios | 1 | Usuario, nombre, rol, hash del PIN |
| Productos | 1 | Inventario (stock, mínimo, costo, precio, foto, estado de alerta) |
| Movimientos | 1 | Historial: entradas, salidas, ajustes, ventas, compras, servicios |
| Alertas | 1 | Avisos de la campanita |
| Clientes, Ventas, VentaDetalle | 2 | Notas de venta |
| Proveedores, ProveedorPrecios, Compras, Gastos | 3 | Compras y gastos |
| Empleados, Marcas, RolesPago | 4 | Asistencia y pagos |
| ClientesTec, Equipos, Visitas, VisitaRepuestos, TecnicoMovs | 5 | App del técnico |

> No cambies los nombres de las hojas ni de los encabezados (fila 1). Puedes ver y corregir datos directamente en la hoja si hace falta.

---

## Proyecto publicado (cuenta sistematermoelectric)

| Qué | Dónde |
|---|---|
| Hoja de cálculo | https://docs.google.com/spreadsheets/d/1HlapoxvzndfvvyEdwAA66df8cO4ktJMnK4uyDq7SBp4/edit |
| Apps Script | https://script.google.com/d/1L2xnUKSiW194YdvX_543VMK0eojZX07tsWNgNnQn985_Jyw7lpDwQpn5/edit |
| Web App (API) | https://script.google.com/macros/s/AKfycbwxLa7zte9vS2NIaUPWU3FmhAuqIjS7e3jv1zr_80kXNJ4xH9fFGGlX9HosSKhyh3Jj-g/exec |

El código se sube con **clasp** (`.clasp.json` en la raíz apunta a la carpeta `apps-script/`):

```bash
clasp push --force                                   # sube los .gs
clasp redeploy AKfycbwxLa7zte9vS2NIaUPWU3FmhAuqIjS7e3jv1zr_80kXNJ4xH9fFGGlX9HosSKhyh3Jj-g --description "Fase N"   # nueva versión, misma URL
```

---

## Actualizar a la Fase 2 (si ya publicaste la Fase 1)

**Apps Script** (en el editor de tu hoja: Extensiones → Apps Script):

1. Reemplaza el contenido de estos archivos por la nueva versión: `Code.gs`, `Inventario.gs`, `Ajustes.gs`, `Setup.gs`.
2. Crea 3 archivos nuevos (**+ → Secuencia de comandos**) y pega su contenido: `Ventas`, `Clientes`, `NotaVenta`.
3. Guarda (Ctrl + S), elige la función **`setup`** y pulsa **▶ Ejecutar**.
   - Agrega a Config `NOTA_PIE` y `LOGO_ID`, y carga 5 clientes de ejemplo (solo si la hoja Clientes está vacía). No borra nada.
   - Si Google pide permisos otra vez, acéptalos (el PDF usa Drive).
4. **Implementar → Administrar implementaciones → ✏ Editar → Versión: Nueva versión → Implementar.** (La URL no cambia.)

**GitHub:** sube los archivos nuevos y modificados: `index.html`, `css/styles.css`, toda la carpeta `js/` (incluye `views/ventas.js`, `views/clientes.js` y `nota-template.js`).

**Logo en los PDF:** la primera vez que entres como **admin**, el sistema sube solo `assets/logo-web.jpg` a Drive (`TERMOELECTRIC - Sistema/Sistema/`) y lo usa en las notas. Si cambias el logo: **Ajustes → Volver a subir el logo de los PDF**.

**Prueba completa:** vende 5 lb de "gas r410" a $8,50, cobra con $50, pon tu propio WhatsApp como cliente y guarda. Debe:
- aparecer la nota **000001** en *Ventas → Notas de venta*,
- bajar el stock y quedar el movimiento "Venta · Nota 000001" en la ficha del producto,
- crearse el PDF en `Drive/TERMOELECTRIC - Sistema/Notas de venta/2026/12-Diciembre/`,
- abrirse WhatsApp con el mensaje y el link del PDF al tocar el botón verde.

> **Nota sobre el SRI:** este PDF es la nota de venta interna del negocio (comprobante para el cliente). No reemplaza un comprobante electrónico autorizado por el SRI. Si TERMOELECTRIC necesita facturación electrónica, eso es un módulo aparte.

---

## Cómo publicar (paso a paso)

### Parte A — Backend (Google Sheets + Apps Script)

Usa la cuenta de Google **del negocio** (será la que envíe los correos y guarde los archivos en Drive).

1. Ve a <https://sheets.new> y crea una hoja nueva. Ponle de nombre **TERMOELECTRIC - Base de datos**.
2. Menú **Extensiones → Apps Script**. Se abre el editor.
3. Ponle de nombre al proyecto **TERMOELECTRIC API** (arriba a la izquierda).
4. Activa el archivo de manifiesto: **⚙ Configuración del proyecto** → marca **"Mostrar el archivo de manifiesto appsscript.json en el editor"**.
5. Vuelve a **Editor** (`< >`):
   - Abre `appsscript.json` y reemplaza todo su contenido por el de `apps-script/appsscript.json`.
   - Borra todo el contenido de `Código.gs` y pega el de `apps-script/Code.gs`.
   - Con el botón **+ → Secuencia de comandos** crea los archivos `Db`, `Auth`, `Drive`, `Inventario`, `Ajustes`, `Setup`, `Ventas`, `Clientes` y `NotaVenta`, y pega en cada uno el contenido del `.gs` con el mismo nombre.
   - Guarda (Ctrl + S).
6. Arriba, en el selector de funciones, elige **`setup`** y pulsa **▶ Ejecutar**.
   - Google pedirá permisos: **Revisar permisos → elige la cuenta → Configuración avanzada → Ir a TERMOELECTRIC API (no seguro) → Permitir**. (Es normal: el script es tuyo.)
   - Al terminar, la hoja tendrá todas las pestañas, la configuración, 3 usuarios y 23 productos de prueba. En Drive aparecerá la carpeta **TERMOELECTRIC - Sistema**.
7. (Opcional) Ejecuta **`probarCorreoAlerta`** para confirmar que llega el correo de alerta.
8. Publica el Web App: **Implementar → Nueva implementación**.
   - Tipo (⚙): **Aplicación web**.
   - Descripción: `Fase 1`.
   - Ejecutar como: **Yo**.
   - Quién tiene acceso: **Cualquier usuario** (o "Cualquiera").
   - **Implementar** → copia la **URL de la aplicación web** (termina en `/exec`).
9. Prueba la URL en el navegador: debe mostrar `{"ok":true,"app":"TERMOELECTRIC API",...}`.

> **Cuando cambies el código de Apps Script** (en las próximas fases): **Implementar → Administrar implementaciones → ✏ Editar → Versión: Nueva versión → Implementar**. Así la URL **no cambia**. No crees una implementación nueva cada vez.

### Parte B — Frontend (GitHub Pages)

1. Abre `js/config.js` y pega la URL del paso A-8:
   ```js
   API_URL: 'https://script.google.com/macros/s/XXXXXXXX/exec',
   ```
2. El logo ya está en `assets/` (no hay que hacer nada).
3. En <https://github.com/new> crea un repositorio, por ejemplo **termoelectric** (puede ser público o privado si tienes GitHub Pro).
4. Sube los archivos (sin la carpeta `apps-script` si no quieres; no hace daño dejarla):
   - **Opción fácil (web):** en el repositorio → **Add file → Upload files** → arrastra `index.html`, `.nojekyll` y las carpetas `assets`, `css`, `js` → **Commit changes**.
   - **Opción con Git:**
     ```bash
     git init
     git add .
     git commit -m "Fase 1: inventario y alertas"
     git branch -M main
     git remote add origin https://github.com/USUARIO/termoelectric.git
     git push -u origin main
     ```
5. En el repositorio: **Settings → Pages → Source: Deploy from a branch → Branch: `main` / `(root)` → Save**.
6. En 1–2 minutos el sistema estará en `https://USUARIO.github.io/termoelectric/`.
7. Entra con **admin / 1234** y ve a **Ajustes**:
   - Cambia los PIN de `admin`, `vendedor` y `tecnico`.
   - Escribe el correo que recibirá las alertas (si lo dejas vacío, llegan a la cuenta dueña del script).
   - Pega el link de GitHub Pages en "Link del sistema" (aparece como botón en el correo de alerta).
8. En el celular: abre el link en Chrome → menú ⋮ → **Agregar a pantalla principal**.

### Probar sin publicar (modo demo)

Con `API_URL: ''` el sistema funciona solo en el navegador con datos de prueba (usuarios `admin`/1234, `vendedor`/1111, `tecnico`/2222).
Para abrirlo en la PC sin GitHub hace falta un servidor local, por ejemplo: `python -m http.server 8000` dentro de la carpeta y abrir `http://localhost:8000`.
Para reiniciar los datos demo: abre la consola del navegador (F12) y escribe `Mock.reset()`.
> El modo demo cubre las fases 1 y 2. Empleados, la página de marcar y la app del técnico funcionan con el backend real (ya publicado).

---

## Reglas importantes (para las próximas fases)

- **Todo cambio de stock pasa por `moverStock_()`** (Inventario.gs): queda en Movimientos y revisa la alerta. Ventas, compras y visitas técnicas la usarán.
- **Alertas:** cuando `Stock ≤ StockMin` y `AlertaEnviada = FALSE` → correo + campanita + `AlertaEnviada = TRUE`. Cuando el stock vuelve a superar el mínimo → `AlertaEnviada = FALSE`.
- **Margen** = (venta − costo) ÷ costo. Ej.: $6,00 → $8,50 = $2,50 de ganancia = 41,7%.
- **Ajuste** = conteo físico: se escribe el stock real y el sistema registra la diferencia.
- **Ventas:** el stock de todos los productos se valida ANTES de descontar; si falta uno, no se descuenta nada. El PDF se crea después de guardar: si falla, la venta queda guardada y se puede regenerar desde la nota.
- **Clientes:** se identifican por WhatsApp o cédula/RUC, así no se duplican. Los números de Ecuador se convierten solos al formato de WhatsApp (0991234567 → 593991234567).
- **Roles:** admin ve todo · vendedor: inventario y ventas · técnico: app del técnico · empleado: solo marcar.
- Sesión de 6 horas; 5 intentos de PIN fallidos bloquean ese usuario 10 minutos.

### Inventario desde foto del cuaderno (Gemini)
- *Inventario → Desde foto*: se toma la foto de una página del cuaderno, Gemini la lee y arma una tabla (nombre, cantidad, unidad, costo, precio, categoría). Las filas dudosas salen en amarillo. **Nada se guarda hasta revisar y tocar Guardar.**
- Si el producto ya existe se suma al stock (o, en modo *Conteo*, el stock queda igual a lo anotado); si no, se crea con código nuevo. Todo queda en Movimientos.
- Activación (una vez): 1) en el editor de Apps Script ejecutar la función `autorizarIA` y aceptar el permiso; 2) en *Ajustes → Inventario desde foto* pegar la clave de Google AI Studio (`AIza…`). La clave se guarda en las propiedades privadas del script, no en la hoja ni en GitHub.

### Fase 3: Compras, Gastos y Ganancia real
- **Compras** (*Administración → Compras*): registrar compra con proveedor, varios productos, cantidad, costo unitario y foto de la factura (Drive `Facturas de compra/año/mes`). Al guardar sube el stock, actualiza el costo del producto y el precio de ese proveedor. Precio de venta con botones **+20 / +30 / +40 %** sobre el costo o manual; muestra costo, venta, ganancia por unidad, ganancia total y margen (ej. 10 lb a $6,00 vendidas a $8,50 → $2,50/lb = $25,00, 41,7 %). Historial con filtro por proveedor.
- **Proveedores**: nombre, contacto, WhatsApp, notas y el precio de cada producto. **Comparar precios** marca el más barato y cuánto se ahorra.
- **Gastos del local**: Luz, Alquiler, Empleados, Comida, Internet, Gasolina, Otro; monto, fecha, descripción, foto del comprobante y **repetir cada mes** (se crea solo cada mes). Los roles de pago y los gastos del técnico entran solos.
- **Ganancia real**: Ventas + servicios técnicos − costo de lo vendido (y repuestos usados) − gastos = ganancia real; comparación con el mes anterior, últimos 6 meses, gastos por categoría y productos que más ganancia dejaron.

### Atrasos, permisos y avisos (empleados)
- **Tolerancia** de entrada (Ajustes, 5 min por defecto). Pasada la tolerancia se **descuenta el tiempo tarde** al valor de la hora normal (sueldo ÷ días × horas sin almuerzo, o el valor que ponga el dueño en la ficha).
- **Falta**: día laborable ya pasado sin marca ni permiso → se descuenta el valor del día (sueldo ÷ días de trabajo).
- En *Empleados → Semana* se toca un día para: **justificar atraso**, **cambiar la hora de entrada** de ese día o **dar permiso** (pagado o no). *Día especial para todos* aplica a todos (lluvia, feriado).
- En la página de marcar el empleado tiene **Avisar atraso o falta** (motivo + foto opcional). Queda pendiente en *Empleados → Avisos* para aprobar o rechazar.
- El rol de pago en PDF muestra la novedad de cada día y los descuentos.

### App instalable (iPhone y Android)
- Las tres páginas se instalan como app, cada una con su ícono: **Termoelectric** (sistema, rayo), **Técnico** (técnico con casco) y **Marcar** (reloj).
- iPhone: abrir el enlace en **Safari → Compartir → Agregar a pantalla de inicio**. Android: **Chrome → ⋮ → Instalar app**.
- Se abre en pantalla completa con pantalla de carga. No guarda copias: siempre carga la versión más nueva.

### Borrar y papelera
- *Inventario* y *Clientes* (solo el dueño): **Borrar varios** → tocar los que se van (o **Todos** y quitar los que se quedan) → **Borrar**. También se borra uno desde su ficha.
- Nada se pierde: queda en **Ajustes → Inventario borrado / Clientes borrados**, con fecha y quién lo borró, y se puede **Restaurar**. Las ventas, compras y movimientos antiguos no cambian.
- Para quitarlos del todo, en la papelera usa el tacho de cada uno o **Eliminar todos para siempre**. Pide confirmación y no se puede deshacer; el historial (ventas, compras, movimientos) guarda su propio nombre y no cambia.
- Si un cliente borrado vuelve a comprar con su mismo WhatsApp o cédula, vuelve solo a la lista.

### Empezar de cero (borrar datos de prueba)
- **Ajustes → Empezar de cero → Dejar todo en cero…** (solo el dueño). Muestra cuántos registros hay y pide escribir **BORRAR**.
- Borra para siempre ventas, abonos, compras, gastos (también los recurrentes), diezmos, pedidos del link, todo lo del técnico (ingresos, gastos, visitas, agenda), marcas, permisos, roles de pago, movimientos de stock y avisos. Pone el stock de todos los productos en 0 y la numeración vuelve a 0001.
- Se quedan productos (con precios), clientes, proveedores, empleados, clientes y equipos del técnico, usuarios y ajustes. Las fotos y PDF en Drive no se tocan.
- No se puede deshacer: antes conviene hacer **Archivo → Crear una copia** de la hoja.

### Ventas: buscar producto con una foto
- En *Ventas → Vender*, el botón 📷 del buscador abre la cámara. Gemini reconoce el producto (etiqueta, marca, medidas) y muestra los más parecidos del inventario: **Muy parecido / Parecido / Poco parecido**. Al tocar uno se abre la cantidad para agregarlo al carrito.
- Si no hay uno parecido, ofrece buscar con las palabras que reconoció o tomar otra foto. Usa la misma clave de Gemini de *Ajustes*.


### Diezmo
- En *Ganancia real* hay una tarjeta **Diezmo**: el % configurado (10 % por defecto, en *Ajustes*) de la **ganancia del mes**: lo que entró (ventas del local + trabajos del técnico) menos lo que costaron los productos y repuestos vendidos. Ej.: vendes gas a $25 que te costó $20 → ganancia $5 → diezmo $0,50. Los gastos del local no se restan. Si no hubo ganancia, el diezmo es $0.
- Muestra entregado, por entregar y la ganancia real después del diezmo. **Registrar diezmo entregado** guarda monto, fecha y nota (hoja `Diezmos`); se puede quitar un registro equivocado.

### Link de pedidos (retiro en el local)
- Link para clientes: `https://arrowcompany.github.io/termoelectric/pedido/` (también está en **Pedidos → Copiar / Compartir**). No pide usuario ni PIN.
- Muestra solo productos activos **con stock y precio**; nunca el costo ni el stock exacto (máximo 99 por producto).
- El cliente pone nombre, WhatsApp y si paga en **efectivo o transferencia**. Los datos de la cuenta se escriben en **Ajustes → Cuenta para transferencias**.
- Al enviar: el pedido queda en **Pedidos** con aviso en la campana, y el cliente tiene un botón para mandarlo por WhatsApp al negocio. **El pedido no descuenta stock.**
- En **Pedidos**: *Listo* (avisa al cliente por WhatsApp) → *Pasar a venta* (carga el carrito de Ventas con el cliente y el pago) → al guardar la nota, el pedido queda **Entregado** con su número de nota. También se puede cancelar y reabrir.
- Frenos: el precio lo pone el servidor, máximo 3 pedidos pendientes por WhatsApp, 40 pedidos por hora en total y una trampa para robots.
