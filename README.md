# Planner

Planificador de tareas y proyectos **por horizontes, no por horas**: Hoy · Mañana · días de la semana · Esta semana · Próxima semana · Este mes · Más adelante · Algún día. Lo que no terminas pasa solo al día siguiente y cada mañana te pregunta qué hacer con ello.

Funciona en el ordenador y en el móvil (se instala como app desde el navegador), sin conexión, y se sincroniza entre dispositivos con tu propia base de datos gratuita.

> Este repositorio solo tiene **código**. Tus proyectos y tareas no se guardan aquí: viven en el navegador de cada dispositivo y, si activas la sincronización, en tu Supabase.

---

## Qué hace

**Organización**

- **Dos fechas por tarea**: *cuándo la hago* (flexible, se arrastra) y *cuándo vence* (fecha dura). La app avisa cuando una tarea está planificada después de vencer.
- **Tallas** en vez de horas: XS 15 min · S 1 h · M ½ día · L 1 día. Si algo es más grande, se divide en pasos.
- **Tipos de tarea**:
  - **Hacer**: la haces tú.
  - **Supervisar**: la hace otro y tú lo compruebas, con fecha de seguimiento.
  - **En espera**: bloqueada por alguien o algo. No ocupa tu capacidad.
  - **Durmiente**: se activa sola cuando se completa otra tarea o un hito.
  - **Repetitiva**: al completarla se crea la siguiente.
- **Proyectos** con fechas, continuos o "varios". Cada uno tiene:
  - hitos con dependencias y fecha original guardada, para ver la desviación;
  - entregables con estado (pendiente → borrador → en revisión → aprobado);
  - enlaces a documentos.
- **Plantillas**, como «Campaña de ensayo»: generan tareas, hitos y entregables a partir de una fecha ancla. Se editan en Ajustes, y cualquier proyecto se puede guardar como plantilla.
- **Personas y proveedores**: qué le debes a cada uno y qué te debe.

**Mover sin editar campos**

- Arrastrar tarjetas entre columnas. En el móvil: mantener pulsado.
- En Hoy, deslizar a la derecha manda la tarea a mañana y a la izquierda la marca como hecha.
- **Selección múltiple** para mover, completar o reasignar en bloque.
- **Desplazar proyecto**: todo lo que haya a partir de una fecha, ±N días (laborables o naturales).
- **Roadmap**: arrastras un hito y sus dependientes lo siguen en cascada; arrastras la barra del proyecto y se mueve entero.
- **«He perdido tiempo»**: descuenta horas de hoy y propone qué pasar a mañana sin tocar lo urgente.
- **Deshacer** en todas las acciones (aviso abajo durante 6 s).

**¿Llego?**

- **Capacidad real** = (jornada − reuniones) × (1 − colchón de imprevistos) − tiempo perdido.
- Hoy solo muestra lo que **cabe**; el resto va a «No cabe hoy».
- **Carga**: semanas con barras por proyecto, más la proyección de cuándo terminarías lo comprometido.
- **Plazos**: para cada vencimiento o hito, horas que necesitas frente a las que tienes, y cuántas faltan.
- **Informe** de estado con un clic (hecho, en curso, bloqueos, riesgos, carga), listo para pegar en Teams o en un correo.

**Rutinas**

- **Revisión del día** (al abrir por la mañana): reuniones de hoy, tareas arrastradas y lo que vence pronto.
- **Revisión semanal** guiada:
  1. Bandeja.
  2. Seguimientos.
  3. Tareas atascadas.
  4. Carga.
  5. Hitos.
  6. Informe.

**Captura rápida** (vale con dictado por voz):

```
revisar procedimiento #campaña @Luis viernes M !20/12
```

- `#proyecto` (basta el principio del nombre) y `@persona` (si no existe, se crea).
- Cuándo: `hoy`, `mañana`, `pasado mañana`, un día de la semana, `semana`, `próxima semana`, `mes`, `más adelante`, `algún día` o `18/12`.
- Vence: `!18/12` o `vence 18/12`.
- Tamaño: `XS` / `S` / `M` / `L`, o en tiempo (`30min`, `2h`).
- Tipo: `espera`, `supervisar`. Prioridad: `urgente`. Para marcar que otros esperan por ella: `bloquea`.

Atajos en el ordenador: `N` nueva tarea · `1`–`8` cambiar de vista · `Esc` cerrar · Ctrl/Cmd+clic para seleccionar varias.

---

## 1. Publicarla (una vez)

### Opción recomendada: Vercel (gratis, funciona con repos privados)

1. Entra en <https://vercel.com> → *Sign up* con tu cuenta de GitHub.
2. *Add New… → Project* → importa **App-Planner**. Si no aparece, pulsa *Adjust GitHub App Permissions* y dale acceso a ese repo.
3. Vercel detecta **Vite** solo. Pulsa **Deploy**.
4. Te da una URL tipo `app-planner-xxxx.vercel.app`. Cada vez que se suba código nuevo al repo, se actualiza sola.

(Netlify o Cloudflare Pages funcionan igual: comando de build `npm run build`, carpeta de salida `dist`.)

### Alternativa: GitHub Pages

Solo si tienes GitHub Pro o el Student Pack (Pages no es gratis en repos privados). Ve a *Settings → Pages → Source: GitHub Actions*; el flujo `.github/workflows/pages.yml` ya está incluido. Si usas Vercel, puedes borrar ese archivo.

## Dónde se guardan los datos

- **Ahora mismo (modo local)**: solo en el navegador del dispositivo donde uses la app. No sale nada a internet. Vercel solo sirve el código: quien abra la URL ve una app vacía.
- **Copias**: Ajustes → Copia de seguridad → *Exportar copia*. Guárdala en tu OneDrive y restáurala con *Importar*. Si pasan 7 días sin copia, la pantalla Hoy te lo recuerda.
- **Más adelante**: sincronización a través del SharePoint/OneDrive de la empresa (requiere IT), o con Supabase cifrado de extremo a extremo si se aprueba.

## 2. (Opcional, no usar con datos sensibles) Sincronización con Supabase

1. Crea una cuenta gratis en <https://supabase.com> → *New project* (región *West EU*, contraseña cualquiera, apúntala).
2. *SQL Editor → New query*, pega el contenido de [`supabase/setup.sql`](supabase/setup.sql) y pulsa **Run**.
3. *Authentication → Users → Add user → Create new user*: tu email y una contraseña, con **Auto Confirm User** marcado.
4. *Authentication → Sign In / Providers*: **desactiva «Allow new users to sign up»**, para que nadie más pueda crearse cuenta.
5. *Project Settings → API* (o *Connect*): copia la **Project URL** y la clave **anon / publishable** (nunca la *service_role* / *secret*).
6. En la app: **Ajustes → Sincronización**. Pega la URL y la clave → *Guardar conexión* → email y contraseña → *Entrar y sincronizar*.
7. Repite el paso 6 en el otro dispositivo. Los cambios aparecen en tiempo real; sin conexión sigue funcionando y sincroniza al volver.

La URL y la clave se guardan solo en cada dispositivo, nunca en el repositorio. La seguridad la dan el login y la regla de fila por usuario (RLS) del SQL.

## 3. Instalarla

- **Android (Chrome)**: abre la URL → menú ⋮ → *Añadir a pantalla de inicio / Instalar app*.
- **iPhone (Safari)**: compartir → *Añadir a pantalla de inicio*.
- **Ordenador (Chrome / Edge)**: icono de instalar en la barra de direcciones. Se abre en su propia ventana.

## Desarrollo

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # genera dist/
```

Stack: Vite + Preact + SortableJS (arrastrar, también táctil) + supabase-js (opcional), PWA con service worker para funcionar sin conexión. Los datos son una lista de "items" (tareas, proyectos, hitos, personas, plantillas, días) con marca de tiempo; en cada item gana el cambio más reciente.

Código: `src/logic.js` (reglas: columnas, capacidad, arrastre automático, plantillas, viabilidad, captura rápida, informe), `src/store.js` (almacenamiento, deshacer), `src/sync.js` (Supabase) y `src/views/` (pantallas).

### Pendiente para más adelante

- Sincronización guardando los datos en el OneDrive/SharePoint corporativo (Microsoft Graph; requiere que IT registre la app).
- Cifrado de extremo a extremo para la sincronización con Supabase.
- Integración con el calendario de Outlook/Teams (leer reuniones para descontar capacidad automáticamente) y con Planner. Necesita registrar la app en el Entra ID de la empresa (IT).
