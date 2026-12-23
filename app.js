import { CONFIG } from './config.js';
import * as L from './logic.js';
import { S, iniciar, entrar, entrarDemo, salir, guardar, actualizar, borrar, lote, leerPrivado, guardarPrivado, publicar, configurado, escucharFotos, guardarFoto, borrarFoto, actualizarFoto, tokenSesion } from './data.js';
const { ymd, parseD, addDays, hoy, toMin, fromMin, fmt12, esc, uid, fechaLarga, DIAS, DIAS3, MESES } = L;

/* ================= Utilidades ================= */
const $ = s => document.querySelector(s);
const arr = c => [...S.data[c].values()];
const bandejaArr = () => arr('bandeja').filter(b => b.clase !== 'starlink'); // los servicios Starlink se guardan aparte (solo admin)
let verTec = (() => { try { return sessionStorage.getItem('ips-ver-tec') === '1'; } catch (e) { return false; } })();
const esAdmin = () => S.rol === 'admin' && !verTec;
const ORD = { persona: 0, equipo: 1, vehiculo: 2, herramienta: 3 };
/* Orden: por tipo; dentro del tipo, por número del nombre (Equipo 1, 2, 3, 4…) y luego alfabético. Así un recurso nuevo cae en su lugar. */
const numNombre = n => { const m = String(n || '').match(/(\d+)\s*$/); return m ? Number(m[1]) : null; };
const ordenRec = (a, b) => (ORD[a.tipo] - ORD[b.tipo]) || String(a.nombre || '').replace(/\s*\d+\s*$/, '').localeCompare(String(b.nombre || '').replace(/\s*\d+\s*$/, ''), 'es', { sensitivity: 'base' }) || (numNombre(a.nombre) ?? 0) - (numNombre(b.nombre) ?? 0) || String(a.nombre).localeCompare(String(b.nombre), 'es');
const recursos = (todos) => arr('recursos').filter(r => todos || r.activo !== false).sort(ordenRec);
const recNombre = id => (S.data.recursos.get(id) || {}).nombre || id;
const recTipo = id => (S.data.recursos.get(id) || {}).tipo;
const clientes = () => Object.fromEntries(arr('clientes').map(c => [c.sigla, c]));
const cliNombre = s => { const c = S.data.clientes.get(s); return c ? (c.nombre && c.nombre !== c.sigla ? c.sigla + ' · ' + c.nombre : c.sigla) : (s || ''); };
const usuarios = () => arr('usuarios').filter(u => u.activo !== false).sort((a, b) => (a.nombre || a.id).localeCompare(b.nombre || b.id));
const persona = e => { const u = S.data.usuarios.get(e); return u ? (u.nombre || e) : (e === S.email ? 'Tú' : (e || '')); };
const cfg = id => S.data.config.get(id) || {};
const actsDia = f => arr('actividades').filter(a => a.fecha === f && a.estado !== 'cancelada').sort((a, b) => L.rangoAct(a)[0] - L.rangoAct(b)[0]);
const proy = id => S.data.proyectos.get(id);
const ahoraMin = () => { const n = new Date(); return n.getHours() * 60 + n.getMinutes(); };
const mesStr = d => d.getFullYear() + '-' + L.pad(d.getMonth() + 1);
const tiempoRel = iso => { if (!iso) return ''; const m = Math.round((Date.now() - new Date(iso)) / 60000); if (m < 1) return 'ahora'; if (m < 60) return 'hace ' + m + ' min'; const h = Math.round(m / 60); if (h < 24) return 'hace ' + h + ' h'; return 'hace ' + Math.round(h / 24) + ' d'; };
const fechaCorta = s => { const d = parseD(s); return DIAS3[d.getDay()] + ' ' + d.getDate() + ' ' + MESES[d.getMonth()].slice(0, 3); };
const icon = n => `<svg class="ic" aria-hidden="true"><use href="#i-${n}"/></svg>`;
function toast(t, tipo) { const el = $('#toast'); el.textContent = t; el.className = 'toast on ' + (tipo || ''); clearTimeout(toast.t); toast.t = setTimeout(() => el.className = 'toast', 3200); }
async function seguro(fn, okMsg) { try { await fn(); if (okMsg) toast(okMsg); } catch (e) { console.error(e); toast(e && e.code === 'permission-denied' ? 'No tienes permiso para hacer eso.' : 'No se pudo guardar. Si estás sin señal se enviará al reconectar.', 'mal'); } }

/* ================= Estado de navegación ================= */
const st = { vista: 'hoy', fecha: hoy(), modoDesp: 'dia', mes: mesStr(new Date()), proyecto: null, filtro: 'activos', tipoF: '', q: '', herr: true };
function leerHash() {
  const [v, a] = (location.hash.replace('#', '') || '').split('/');
  const permitidas = esAdmin() ? ['hoy', 'agenda', 'despacho', 'calendario', 'proyectos', 'proyecto', 'reporte', 'starlink', 'empresas', 'maletas', 'bandeja', 'programacion', 'ajustes'] : ['proyectos', 'proyecto', 'maletas', 'programacion'];
  st.vista = permitidas.includes(v) ? v : (esAdmin() ? 'hoy' : 'proyectos');
  if (st.vista === 'despacho' && a) st.fecha = a;
  if (st.vista === 'calendario' && a) st.mes = a;
  if (st.vista === 'agenda') st.agDia = a || st.agDia || hoy();
  if (st.vista === 'proyecto') st.proyecto = a;
  if (st.vista === 'programacion') st.fechaProg = a || st.fechaProg || L.siguienteLaborable(hoy());
}
function ir(h) { if (location.hash === '#' + h) render(); else location.hash = h; }
let hashPrevio = location.hash;
window.addEventListener('hashchange', () => {
  if (modalSucio()) { history.pushState(null, '', hashPrevio || '#'); toast('Tienes texto sin guardar. Pulsa Guardar o Cancelar antes de salir.', 'mal'); return; }
  if (!esAdmin() && st.vista === 'proyecto' && st.proyecto && hayCambios(st.proyecto) && !confirm('Tienes cambios sin guardar en este proyecto. ¿Salir sin guardar?')) { history.pushState(null, '', hashPrevio || '#'); return; }
  if (st.vista === 'proyecto' && PEND.pid === st.proyecto) { PEND.pid = null; PEND.ck = new Map(); }
  hashPrevio = location.hash; closeModal(); leerHash(); render(); window.scrollTo(0, 0);
});
window.addEventListener('beforeunload', e => { if (modalSucio() || (fase === 'app' && !esAdmin() && st.vista === 'proyecto' && hayCambios(st.proyecto))) { e.preventDefault(); e.returnValue = ''; } });

/* ================= Arranque ================= */
let fase = 'cargando';
iniciar(col => { if (fase === 'app') { programarRender(); if (['actividades', 'proyectos', 'lote'].includes(col)) programarSync(); if (col === 'eventos') avisarNuevos(); } }, ev => {
  fase = ev === 'entrada' ? 'app' : ev === 'no-autorizado' ? 'noaut' : 'login';
  leerHash(); render();
  if (fase === 'app') { registrarEntrada(); iniciarRelojJor(); }
}).catch(e => { console.error(e); fase = 'error'; render(); });
let rT = null; function programarRender() { clearTimeout(rT); rT = setTimeout(render, 60); }
/* Acceso por asignación: cada proyecto guarda en "asignados" los correos de las personas programadas en él.
   Lo mantiene al día el administrador (automático); las reglas de la base de datos lo usan para mostrar a cada técnico solo sus proyectos. */
let sT = null; function programarSync() { if (!esAdmin()) return; clearTimeout(sT); sT = setTimeout(sincronizarAsignados, 1500); }
let calHecho = false;
function sincronizarAsignados() {
  if (!esAdmin() || !S.listo) return;
  if (!calHecho && S.data.actividades.size + S.data.proyectos.size > 0) { calHecho = true; // una vez por sesión: proyectos con días que aún no tienen bloque
    const ops = [], dels = []; arr('proyectos').filter(p => p.estado === 'activo').forEach(p => { const c = opsCalendario(p); ops.push(...c.ops); dels.push(...c.borrar); });
    arr('actividades').filter(a => a.auto && a.tipo === 'obra' && sinEquipo(a) && arr('actividades').some(o => o.id !== a.id && !o.auto && o.estado !== 'cancelada' && o.proyectoId === a.proyectoId && o.fecha === a.fecha)).forEach(a => { if (!dels.includes(a)) dels.push(a); });
    if (ops.length) lote(ops).catch(e => console.warn('calendario', e)); dels.forEach(a => borrar('actividades', a.id).catch(() => {}));
    [1, 2, 3].forEach(n => { const m = S.data.recursos.get('maleta' + n); if (m && !cfg('general').maletasPeq && !S.data.recursos.get('maleta' + n + '_1')) ops.push({ col: 'recursos', obj: { id: 'maleta' + n + '_1', nombre: 'Maleta de herramienta ' + n + '.1', tipo: 'herramienta', activo: true, de: 'maleta' + n, contenido: [] } }); });
    { const yo = S.data.recursos.get('yo'); if (yo && /^Yo\b/.test(yo.nombre || '')) ops.push({ col: 'recursos', obj: { ...yo, nombre: 'Cesar Ricaurte (coordinador)' } }); }
    const ms = ops.filter(o => o.col === 'recursos'); if (!cfg('general').maletasPeq) actualizar('config', 'general', { maletasPeq: true }).catch(() => {}); if (ms.length) lote(ms).catch(e => console.warn('maletas', e));
  }
  const m = new Map();
  arr('actividades').forEach(a => { if (!a.proyectoId || a.estado === 'cancelada') return; const s = m.get(a.proyectoId) || new Set(); (a.personas || []).forEach(e => e && s.add(String(e).toLowerCase())); m.set(a.proyectoId, s); });
  arr('proyectos').forEach(p => { const nuevo = [...(m.get(p.id) || [])].sort(), viejo = [...(p.asignados || [])].sort(); if (nuevo.join('|') !== viejo.join('|')) actualizar('proyectos', p.id, { asignados: nuevo }).catch(e => console.warn('asignados', e)); });
}
setInterval(() => { if (fase === 'app' && !$('#modal').classList.contains('on') && ['hoy', 'despacho'].includes(st.vista)) render(); }, 60000);
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});

/* ================= Render ================= */
function render() {
  document.title = CONFIG.nombreCorto;
  const red = $('#red'); red.hidden = S.online;
  if (fase === 'cargando') { $('#app').innerHTML = '<div class="centro"><div class="pulso"></div><p class="muted">Cargando…</p></div>'; return; }
  if (fase === 'error') { $('#app').innerHTML = '<div class="centro"><h2>No se pudo iniciar</h2><p class="muted">Revisa tu conexión y la configuración de Firebase en config.js.</p></div>'; return; }
  if (fase === 'login') return vLogin();
  if (fase === 'noaut') return vNoAut();
  const tabs = esAdmin()
    ? [['hoy', 'Mi día', 'sun'], ['agenda', 'Agenda', 'cal'], ['proyectos', 'Proyectos', 'box'], ['calendario', 'Calendario Proyectos', 'cal'], ['programacion', 'Planeador', 'send'], ['despacho', 'En ejecución', 'grid'], ['starlink', 'Starlink', 'grid'], ['reporte', 'Reporte', 'chart'], ['empresas', 'Operación', 'case'], ['bandeja', 'Bandeja', 'inbox'], ['ajustes', 'Ajustes', 'gear']]
    : [['proyectos', 'Mis proyectos', 'box'], ['maletas', 'Maletas', 'case'], ['programacion', 'Programación', 'send']];
  const pend = bandejaArr().filter(b => b.estado === 'pendiente' && b.clase !== 'tarea').length;
  $('#nav').innerHTML = tabs.map(([k, t, i]) => `<a href="#${k}" class="${st.vista === k || (k === 'proyectos' && st.vista === 'proyecto') || (k === 'empresas' && esAdmin() && st.vista === 'maletas') ? 'on' : ''}">${icon(i)}<span>${t}</span>${k === 'bandeja' && pend ? `<b class="badge">${pend}</b>` : ''}</a>`).join('');
  const nNov = esAdmin() ? novedadesSinVer().length : 0;
  $('#usuario').innerHTML = `${esAdmin() ? `<button class="campana" data-on="verNovedades" aria-label="Novedades del equipo${nNov ? ': ' + nNov + ' sin ver' : ''}">${icon('bell')}${nNov ? `<b>${nNov > 99 ? '99+' : nNov}</b>` : ''}</button>` : ''}<span>${esc((S.data.usuarios.get(S.email) || {}).nombre || S.email)}</span>${S.rol === 'admin' ? `<button class="lnk" data-on="verComoTec">${verTec ? 'Volver a administrador' : 'Ver como técnico'}</button>` : ''}<button class="lnk" data-on="salirApp">Salir</button>`;
  $('#demo').hidden = S.modo !== 'demo';
  $('#fab').hidden = !esAdmin();
  const V = { hoy: vMiDia, agenda: vAgenda, despacho: vDespacho, calendario: vCalendario, proyectos: vProyectos, proyecto: vProyecto, reporte: vReporte, starlink: vStarlink, empresas: () => subOp('empresas'), maletas: () => esAdmin() ? subOp('maletas') : vMaletas(), bandeja: vBandeja, programacion: vProgramacion, ajustes: vAjustes }[st.vista];
  const y = window.scrollY, tw = document.querySelector('.track-wrap'), sx = tw ? tw.scrollLeft : null;
  // Lo que se está escribiendo en la página no se pierde cuando llegan datos nuevos.
  const keep = {}, foco = document.activeElement && $('#app').contains(document.activeElement) ? document.activeElement.id : '';
  document.querySelectorAll('#app input[id]:not([type=checkbox]):not([type=file]):not([type=date]),#app textarea[id]').forEach(el => { if (el.value) keep[el.id] = el.value; });
  $('#app').innerHTML = (verTec ? '<div class="aviso warn">Vista previa como técnico: así lo ven ellos, pero aquí aparecen todos los proyectos (cada técnico ve solo los suyos) y la jornada no se registra.</div>' : '') + (bloqueoJor() || V());
  for (const [id, v] of Object.entries(keep)) { const el = document.getElementById(id); if (el && !el.value && $('#app').contains(el)) el.value = v; }
  if (foco) { const f = document.getElementById(foco); if (f) f.focus({ preventScroll: true }); }
  latido();
  window.scrollTo(0, y); const tw2 = document.querySelector('.track-wrap'); if (tw2 && sx != null) tw2.scrollLeft = sx;
}

function vLogin() {
  $('#nav').innerHTML = ''; $('#usuario').innerHTML = ''; $('#fab').hidden = true; $('#demo').hidden = true;
  $('#app').innerHTML = `<div class="login card">
    <div class="eyebrow">${esc(CONFIG.nombreApp)}</div><h1>Operaciones</h1>
    <p class="muted">Agenda, trabajos en ejecución y seguimiento de proyectos.</p>
    ${configurado()
      ? `<button class="btn p grande" data-on="entrarGoogle">${icon('google')} Entrar con Google</button><p class="small muted">Usa el Gmail que el administrador registró. Solo se pide la primera vez en cada celular.</p>`
      : `<div class="aviso warn">Modo demostración: Firebase aún no está configurado. Los datos quedan solo en este navegador.</div><label>Tu correo</label><input id="demoMail" type="email" value="${esc(CONFIG.administradorInicial)}"><button class="btn p grande" data-on="entrarDemoBtn">Entrar en modo demostración</button>`}
  </div>`;
}
function vNoAut() {
  $('#nav').innerHTML = ''; $('#fab').hidden = true;
  $('#app').innerHTML = `<div class="login card"><h1>Acceso pendiente</h1><p>La cuenta <b>${esc(S.email)}</b> aún no está autorizada.</p><p class="muted">Pide al administrador que te agregue en Ajustes → Usuarios y vuelve a entrar.</p><button class="btn" data-on="salirApp">Usar otra cuenta</button></div>`;
}

/* ================= HOY ================= */
function alertas() {
  const out = [], h = ahoraMin(), t = hoy();
  const pend = bandejaArr().filter(b => b.estado === 'pendiente' && b.clase !== 'tarea');
  if (pend.length) {
    const viejos = pend.filter(b => (Date.now() - new Date(b.creado)) > 864e5).length;
    const nivel = h >= 13 * 60 + 30 ? 'mal' : h >= 12 * 60 || viejos ? 'warn' : 'info';
    out.push([nivel, `${pend.length} pendiente(s) en la bandeja sin programar${viejos ? ` (${viejos} de más de un día)` : ''}.`, 'bandeja', 'Revisar']);
  }
  const prov = arr('actividades').filter(a => a.estado === 'provisional' && a.fecha >= t);
  prov.filter(a => a.venceProvisional && a.venceProvisional <= t).forEach(a => out.push(['warn', `Reserva provisional sin confirmar: ${esc(a.titulo)} (${fechaCorta(a.fecha)}).`, 'despacho/' + a.fecha, 'Confirmar o liberar']));
  const pf = L.siguienteLaborable(t), pub = (cfg('publicacion').dias || {})[pf];
  const cambios = pub && actsDia(pf).some(a => a.actualizado && a.actualizado > pub.publicado);
  if (!pub && h >= 14 * 60) out.push([h >= 15 * 60 ? 'mal' : 'warn', `La programación del ${fechaLarga(pf)} aún no está publicada${h >= 15 * 60 ? ' y ya pasaron las 3:00 pm' : '. Meta: 3:00 pm'}.`, 'programacion/' + pf, 'Publicar']);
  else if (cambios) out.push(['warn', `Hay cambios en la programación del ${fechaLarga(pf)} que el equipo no ha visto.`, 'programacion/' + pf, 'Actualizar']);
  for (const p of arr('proyectos').filter(p => p.estado === 'activo')) {
    const compra = (p.etapas || []).find(e => e.n.startsWith('Compra material'));
    if (p.fechaInicio && p.fechaInicio >= t && L.dentroDe(p.fechaInicio, 2) && compra && compra.estado === 'pendiente') out.push(['warn', `${esc(p.codigo)} inicia el ${fechaCorta(p.fechaInicio)} y el material de tecnología no está comprado.`, 'proyecto/' + p.id, 'Ver']);
    const at = atraso(p); if (at) out.push(['mal', `${esc(p.codigo)}: ${at}.`, 'proyecto/' + p.id, 'Ver']);
  }
  const vistos = new Set();
  for (let i = 0; i < 14; i++) { const f = ymd(addDays(new Date(), i)); for (const a of actsDia(f)) { const c = L.conflictos(a, actsDia(f)); if (c.length && !vistos.has(a.id)) { c.forEach(x => vistos.add(x.act.id)); vistos.add(a.id); out.push(['mal', `Cruce el ${fechaCorta(f)}: ${esc(a.titulo)} y ${esc(c[0].act.titulo)}.`, 'despacho/' + f, 'Resolver']); } } }
  { const n = sugerencias(semanaDe(t).filter(f => f >= t)).length; if (n) out.push(['info', `El planeador tiene ${n} sugerencia(s) para revisar (equipos sin asignar o personal con novedad).`, 'programacion/' + t, 'Revisar']); }
  return out;
}
function vHoy() {
  const t = hoy(), d = new Date(), j = L.jornada(t), fest = L.esFestivo(t);
  const vacio = !arr('recursos').length && !arr('clientes').length;
  const mias = actsDia(t).filter(a => (a.recursos || []).includes('yo') || (a.personas || []).includes(S.email));
  const al = alertas();
  const equipos = recursos().filter(r => r.tipo === 'equipo' || r.tipo === 'vehiculo');
  const sig = L.siguienteLaborable(t);
  return `
  ${vacio ? `<div class="card destacada"><h2>Primer uso</h2><p>Carga las siglas de clientes, los equipos, el carro, las escaleras y las maletas para empezar. Luego podrás editarlos en Ajustes.</p><button class="btn p" data-on="sembrar">Cargar datos iniciales</button></div>` : ''}
  <section class="hero">
    <div class="hero-d"><span class="dn">${L.pad(d.getDate())}</span><span><b>${DIAS[d.getDay()]}</b><br><span class="muted">${MESES[d.getMonth()]} ${d.getFullYear()}</span></span></div>
    <div class="hero-j">${fest ? `<span class="tag mal">Festivo · ${esc(fest)}</span>` : j ? `Jornada <b>${fmt12(j[0])} – ${fmt12(j[1])}</b>` : '<span class="tag">Domingo · sin jornada</span>'}</div>
    <div class="acciones">
      <button class="btn p" data-on="libre">${icon('search')} ¿Estoy libre?</button>
      <button class="btn" data-on="capturar">${icon('plus')} Nota rápida</button>
      <button class="btn" data-on="nuevaAct" data-arg="provisional">${icon('hold')} Reserva provisional</button>
    </div>
  </section>
  ${al.length ? `<section class="alertas">${al.map(([n, t, h, b]) => `<div class="aviso ${n}"><span>${t}</span><a class="btn s" href="#${h}">${b}</a></div>`).join('')}</section>` : `<div class="aviso ok">Todo al día. Sin alertas.</div>`}
  <div class="cols">
    <section class="card"><h2>Tu día</h2>${mias.length ? `<div class="linea">${mias.map(itemLinea).join('')}</div>` : '<p class="vacio">No tienes actividades asignadas hoy.</p>'}
      <div class="pie"><a class="lnk" href="#despacho/${t}">Ver trabajos en ejecución →</a></div></section>
    ${cardJornadaEquipo()}
    <section class="card mini-ag"><h2>Agenda <a class="lnk small" href="#agenda/${t}">Abrir →</a></h2>${calAgenda(t.slice(0, 7), t, true)}</section>
    <section class="card"><h2>Equipos y carro hoy</h2>${equipos.map(r => { const a = actsDia(t).filter(x => (x.recursos || []).includes(r.id)); return `<div class="eq"><b>${esc(r.nombre)}</b>${a.length ? a.map(x => `<span class="chip t-${x.tipo}${x.estado === 'provisional' ? ' prov' : ''}" data-on="editAct" data-arg="${x.id}">${x.inicio && !x.jornadaCompleta ? fmt12(x.inicio) + ' · ' : ''}${esc(x.titulo)}</span>`).join('') : '<span class="muted small">Libre</span>'}</div>`; }).join('') || '<p class="vacio">Sin equipos registrados.</p>'}
      <div class="pie"><a class="lnk" href="#programacion/${sig}">Programación de ${fechaCorta(sig)} →</a></div></section>
  </div>
  ${(() => { const ev = novedades().slice(0, 6), pr = arr('presencia').filter(x => Date.now() - Date.parse(x.ts) < 6 * 60000); return `<section class="card"><h2>Novedades del equipo ${pr.length ? `<span class="tag ok">${pr.length} en la app ahora</span>` : ''}</h2>${ev.length ? ev.map(e => `<div class="nov${/falt|nov/.test(e.tipo) ? ' alerta' : ''}"${e.proyectoId ? ` data-on="irProyNov" data-arg="${e.proyectoId}"` : ''}><span class="nov-i">${ICO_EV[e.tipo] || '•'}</span><div><b>${esc(e.nombre || persona(e.por))}</b> ${esc(e.texto)}<small>${e.codigo ? esc(e.codigo) + ' · ' : ''}${tiempoRel(e.ts)}</small></div></div>`).join('') : '<p class="vacio">Todavía no hay actividad del equipo.</p>'}<div class="pie"><button class="lnk" data-on="verNovedades">Ver todo →</button></div></section>`; })()}`;
}
function itemLinea(a) {
  const p = a.proyectoId && proy(a.proyectoId);
  return `<div class="nodo t-${a.tipo}${a.estado === 'provisional' ? ' prov' : ''}${a.estado === 'hecha' ? ' hecha' : ''}" data-on="editAct" data-arg="${a.id}">
    <div class="hora">${a.jornadaCompleta ? 'Jornada' : fmt12(a.inicio)}${a.fin && !a.jornadaCompleta ? `<small>${fmt12(a.fin)}</small>` : ''}</div>
    <div><div class="tit">${esc(a.titulo)}</div><div class="meta">${L.TIPOS_ACT[a.tipo] || ''}${p ? ' · ' + esc(p.codigo) : ''}${a.clienteSigla ? ' · ' + esc(a.clienteSigla) : ''}${a.estado === 'provisional' ? ' · <b>Por confirmar</b>' : ''}${a.fueraHorario ? ' · Fuera de horario' : ''}</div></div></div>`;
}

/* ================= DESPACHO ================= */
function vDespacho() {
  const f = st.fecha, fest = L.esFestivo(f), j = L.jornada(f);
  const nav = `<div class="barra"><div class="grupo"><button class="btn" data-on="despNav" data-arg="-1" aria-label="Anterior">‹</button><button class="btn" data-on="despNav" data-arg="0">Hoy</button><button class="btn" data-on="despNav" data-arg="1" aria-label="Siguiente">›</button></div>
    <h1 class="tit-v">${st.modoDesp === 'dia' ? fechaLarga(f) : 'Semana del ' + fechaCorta(ymd(L.addDays(parseD(f), -((parseD(f).getDay() + 6) % 7))))}</h1>
    <input type="date" value="${f}" data-change="despFecha" aria-label="Ir a fecha">
    <div class="seg"><button class="${st.modoDesp === 'dia' ? 'on' : ''}" data-on="despModo" data-arg="dia">Día</button><button class="${st.modoDesp === 'semana' ? 'on' : ''}" data-on="despModo" data-arg="semana">Semana</button></div>
    <button class="btn p" data-on="nuevaAct">${icon('plus')} Actividad</button></div>`;
  return nav + (st.modoDesp === 'semana' ? despSemana() : despDia(f, fest, j));
}
function despDia(f, fest, j) {
  const acts = actsDia(f);
  let r0 = 6 * 60, r1 = 15 * 60;
  acts.forEach(a => { const [s, e] = L.rangoAct(a); r0 = Math.min(r0, Math.floor(s / 60) * 60); r1 = Math.max(r1, Math.ceil(e / 60) * 60); });
  const span = r1 - r0, pos = m => ((m - r0) / span * 100).toFixed(3) + '%';
  const horas = []; for (let m = r0; m <= r1; m += 60) horas.push(m);
  const recs = recursos().filter(r => st.herr || r.tipo !== 'herramienta');
  const sinRec = acts.filter(a => !(a.recursos || []).length);
  const jor = j ? `<div class="jor-b" style="left:${pos(toMin(j[0]))};width:calc(${pos(toMin(j[1]))} - ${pos(toMin(j[0]))})"></div>` : '';
  const ahora = f === hoy() && ahoraMin() > r0 && ahoraMin() < r1 ? `<div class="ahora" style="left:${pos(ahoraMin())}"></div>` : '';
  const fila = (id, nombre, tipo, lista) => `<div class="fila"><div class="rot ${tipo}">${esc(nombre)}</div><div class="pista" data-on="pista" data-arg="${id}" data-r0="${r0}" data-span="${span}" data-fecha="${f}">${jor}${ahora}${lista.map(a => { const [s, e] = L.rangoAct(a); const c = L.conflictos(a, acts).length; return `<div class="blk t-${a.tipo}${a.estado === 'provisional' ? ' prov' : ''}${c ? ' cruce' : ''}${a.estado === 'hecha' ? ' hecha' : ''}" style="left:${pos(s)};width:calc(${pos(e)} - ${pos(s)} - 3px)" data-on="editAct" data-arg="${a.id}" title="${esc(a.titulo)}"><b>${esc(a.titulo)}</b><span>${fmt12(fromMin(s))}–${fmt12(fromMin(e))}${a.clienteSigla ? ' · ' + esc(a.clienteSigla) : ''}</span></div>`; }).join('')}</div></div>`;
  let grupo = '', html = '';
  for (const r of recs) {
    if (r.tipo !== grupo) { grupo = r.tipo; html += `<div class="sep">${L.TIPO_RECURSO[grupo]}</div>`; }
    html += fila(r.id, r.nombre, r.tipo, acts.filter(a => (a.recursos || []).includes(r.id)));
  }
  if (sinRec.length) html += `<div class="sep">Sin recurso asignado</div>` + fila('', 'Sin recurso', 'otro', sinRec);
  return `${fest ? `<div class="aviso mal">Festivo: ${esc(fest)}. Todo lo que se agende queda como fuera de horario.</div>` : !j ? '<div class="aviso warn">Domingo: no es día laboral.</div>' : ''}
  <div class="tablero"><div class="track-wrap"><div class="tabla" style="--cols:${horas.length - 1}">
    <div class="fila cab"><div class="rot"></div><div class="pista horas">${horas.map(m => `<span style="left:${pos(m)}">${fmt12(fromMin(m)).replace(':00', '')}</span>`).join('')}</div></div>
    ${html || '<p class="vacio">Registra recursos en Ajustes.</p>'}
  </div></div></div>
  <div class="barra pie2"><label class="chk"><input type="checkbox" ${st.herr ? 'checked' : ''} data-change="toggleHerr"> Mostrar herramientas</label><span class="muted small">Toca un espacio vacío de una fila para agendar en ese recurso y hora.</span></div>`;
}
function despSemana() {
  const lunes = L.addDays(parseD(st.fecha), -((parseD(st.fecha).getDay() + 6) % 7));
  const dias = [...Array(6)].map((_, i) => ymd(L.addDays(lunes, i)));
  const recs = recursos().filter(r => r.tipo !== 'herramienta' || st.herr);
  return `<div class="tablero"><div class="track-wrap"><table class="semana"><thead><tr><th></th>${dias.map(d => `<th class="${d === hoy() ? 'hoy' : ''}${L.esFestivo(d) ? ' fest' : ''}" data-on="irDia" data-arg="${d}">${fechaCorta(d)}${L.esFestivo(d) ? `<small>${esc(L.esFestivo(d))}</small>` : ''}</th>`).join('')}</tr></thead>
  <tbody>${recs.map(r => `<tr><th class="rot ${r.tipo}">${esc(r.nombre)}</th>${dias.map(d => { const a = actsDia(d).filter(x => (x.recursos || []).includes(r.id)); return `<td data-on="celdaSemana" data-arg="${r.id}|${d}">${a.map(x => `<span class="chip t-${x.tipo}${x.estado === 'provisional' ? ' prov' : ''}" data-on="editAct" data-arg="${x.id}">${esc(x.proyectoId && proy(x.proyectoId) ? proy(x.proyectoId).codigo : x.titulo)}</span>`).join('')}</td>`; }).join('')}</tr>`).join('')}</tbody></table></div></div>
  <div class="barra pie2"><label class="chk"><input type="checkbox" ${st.herr ? 'checked' : ''} data-change="toggleHerr"> Mostrar herramientas</label><span class="muted small">Toca una celda vacía para agendar ese recurso ese día.</span></div>`;
}

/* ================= CALENDARIO ================= */
/* ================= MI DÍA (centro de mando) =================
   Captura rápida en lenguaje natural · tareas con prioridad · día en bloques de tiempo · bandeja de entrada. */
const sinTildes = x => String(x || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
function parseCaptura(txt) {
  let t = ' ' + (txt || '') + ' ', out = { prioridad: 0, personas: [], tipo: '', fecha: '', inicio: '', cliente: '' };
  t = t.replace(/\s!(alta|1|urgente)\b/i, () => { out.prioridad = 1; return ' '; }).replace(/\s!(media|2)\b/i, () => { out.prioridad = 2; return ' '; }).replace(/\s!(baja|3)\b/i, () => { out.prioridad = 3; return ' '; });
  t = t.replace(/\s#([\wáéíóúñ]+)/gi, (m, w) => { const k = Object.keys(L.TIPOS_ACT).find(x => sinTildes(x).startsWith(sinTildes(w)) || sinTildes(L.TIPOS_ACT[x]).startsWith(sinTildes(w))); if (k) out.tipo = k; return ' '; });
  t = t.replace(/\s@([\wáéíóúñ.]+)/gi, (m, w) => { const u = usuarios().find(x => sinTildes(x.nombre || x.id).split(/\s+/).some(p => p.startsWith(sinTildes(w)))); if (u) out.personas.push(u.id); else if (/^(yo|cesar)/i.test(sinTildes(w))) out.yo = true; return ' '; });
  const base = new Date(), dias = ['domingo', 'lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado'];
  t = t.replace(/\s(pasado manana|manana|hoy)\b/i, (m, w) => { const k = sinTildes(w); out.fecha = ymd(addDays(base, k === 'hoy' ? 0 : k === 'manana' ? 1 : 2)); return ' '; });
  if (!out.fecha) t = t.replace(/\s(?:el\s)?(lunes|martes|mi[eé]rcoles|jueves|viernes|s[aá]bado|domingo)\b/i, (m, w) => { const n = dias.indexOf(sinTildes(w)); let k = (n - base.getDay() + 7) % 7 || 7; out.fecha = ymd(addDays(base, k)); return ' '; });
  if (!out.fecha) t = t.replace(/\s(\d{1,2})\/(\d{1,2})\b/, (m, d, mo) => { let y = base.getFullYear(); const f = `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`; out.fecha = f < hoy() ? `${y + 1}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}` : f; return ' '; });
  t = t.replace(/\s(?:a las\s)?(\d{1,2})(?::(\d{2}))?\s?(am|pm|a\.m\.|p\.m\.)(?=\s)/i, (m, h, mi, ap) => { h = Number(h) % 12 + (/p/i.test(ap) ? 12 : 0); out.inicio = String(h).padStart(2, '0') + ':' + (mi || '00'); return ' '; });
  if (!out.inicio) t = t.replace(/\s(?:a las\s)?([01]?\d|2[0-3]):([0-5]\d)(?=\s)/, (m, h, mi) => { out.inicio = String(h).padStart(2, '0') + ':' + mi; return ' '; });
  const cl = clientes(); t = t.replace(/\s([A-Z][A-Z0-9]{1,9})(?=\s)/g, (m, w) => { if (!out.cliente && cl[w]) { out.cliente = w; } return m; });
  out.texto = t.replace(/\s+/g, ' ').trim();
  if (out.inicio && !out.fecha) out.fecha = hoy();
  return out;
}
function chipsCaptura(p) {
  if (!p.texto && !p.fecha && !p.inicio) return '<span class="small muted">Ej.: Reunión con QFC mañana 9am @Carlos #visita !alta</span>';
  const c = [];
  c.push(p.inicio ? `<span class="cp ag">Agendar · ${fechaCorta(p.fecha)} ${fmt12(p.inicio)}</span>` : p.fecha ? `<span class="cp ta">Tarea · ${fechaCorta(p.fecha)}</span>` : '<span class="cp">A la bandeja</span>');
  if (p.tipo) c.push(`<span class="cp">${esc(L.TIPOS_ACT[p.tipo])}</span>`);
  if (p.cliente) c.push(`<span class="cp">${esc(cliNombre(p.cliente))}</span>`);
  p.personas.forEach(e => c.push(`<span class="cp">${esc(persona(e))}</span>`));
  if (p.prioridad) c.push(`<span class="cp p${p.prioridad}">P${p.prioridad}</span>`);
  return c.join('');
}
async function capturaRapida() {
  const el = $('#cap_t'), txt = (el ? el.value : '').trim(); if (!txt) return;
  const p = parseCaptura(txt); st.cap = ''; if (el) el.value = '';
  if (p.inicio) {
    const fin = Math.min(L.toMin(p.inicio) + 60, 23 * 60 + 59), ff = String(Math.floor(fin / 60)).padStart(2, '0') + ':' + String(fin % 60).padStart(2, '0');
    return editAct(null, { titulo: p.texto, fecha: p.fecha, inicio: p.inicio, fin: ff, jornadaCompleta: false, tipo: p.tipo || 'reunion', personas: p.personas, recursos: ['yo'], clienteSigla: p.cliente, instrucciones: p.texto });
  }
  const o = { id: uid('bd'), texto: p.texto || txt, solicitante: 'personal', clienteSigla: p.cliente, estado: 'pendiente', canal: 'nota', creado: new Date().toISOString(), creadoPor: S.email, prioridad: p.prioridad || 2 };
  if (p.fecha) Object.assign(o, { clase: 'tarea', fecha: p.fecha });
  await seguro(() => guardar('bandeja', o), p.fecha ? 'Tarea agregada para ' + fechaCorta(p.fecha) : 'Guardado en la bandeja');
}
function aProyecto(id) {
  const b = S.data.bandeja.get(id); if (!b) return;
  openModal(`<h2>Pasar a un proyecto</h2><p class="small muted">${esc(b.texto)}</p><label for="ap_p">Proyecto</label><select id="ap_p">${arr('proyectos').filter(p => p.estado === 'activo').sort((x, y) => x.codigo.localeCompare(y.codigo)).map(p => `<option value="${p.id}">${esc(p.codigo)} · ${esc(p.descripcion || p.tipo)}</option>`).join('')}</select>
  <label class="chk"><input type="checkbox" id="ap_ck" checked> Agregarlo también al checklist del proyecto</label>
  <div class="fila-btn"><span class="sp"></span><button class="btn" data-on="cerrar">Cancelar</button><button class="btn p" data-on="guardarAProyecto" data-arg="${id}">Pasar</button></div>`);
}
async function guardarAProyecto(id) {
  const b = S.data.bandeja.get(id), p = proy($('#ap_p').value); if (!b || !p) return;
  const ck = $('#ap_ck').checked; closeModal();
  await seguro(async () => {
    if (ck) await actualizar('proyectos', p.id, { checklist: [...(p.checklist || []), { id: uid('ck'), texto: b.texto.slice(0, 200), hecho: false }] });
    await actualizar('bandeja', id, { clase: 'tarea', proyectoId: p.id, fecha: b.fecha || hoy() });
  }, 'Asignado a ' + p.codigo);
}
function bloquesDia(t) {
  const acts = actsDia(t).filter(a => a.estado !== 'cancelada'), j = L.jornada(t) || ['06:30', '14:30'];
  const rango = a => a.jornadaCompleta ? j : [a.inicio || j[0], a.fin || j[1]];
  let ini = Math.min(L.toMin(j[0]), ...acts.map(a => L.toMin(rango(a)[0]))), fin = Math.max(L.toMin(j[1]), ...acts.map(a => L.toMin(rango(a)[1])));
  ini = Math.floor(ini / 60) * 60; fin = Math.ceil(fin / 60) * 60; const tot = Math.max(fin - ini, 60);
  const obras = acts.filter(a => a.tipo === 'obra'), ag = acts.filter(a => a.tipo !== 'obra'), nObra = Math.max(obras.length, 0), lanes = nObra + (ag.length ? 1 : 0) || 1;
  const pos = (a, i) => { const [x, y] = rango(a).map(L.toMin); return `top:${((x - ini) / tot * 100).toFixed(2)}%;height:${Math.max((y - x) / tot * 100, 4).toFixed(2)}%;left:calc(${(i / lanes * 100).toFixed(2)}% + 2px);width:calc(${(100 / lanes).toFixed(2)}% - 4px)`; };
  const blq = (a, i) => { const p = a.proyectoId && proy(a.proyectoId); return `<button class="bq t-${a.tipo}${a.estado === 'provisional' ? ' prov' : ''}${a.estado === 'hecha' ? ' hecha' : ''}" style="${pos(a, i)}" data-on="editAct" data-arg="${a.id}"><b>${esc(a.tipo === 'obra' ? eqCorto(a) + ' · ' + (p ? p.codigo : a.titulo) : a.titulo)}</b><span>${a.jornadaCompleta ? 'Jornada' : fmt12(a.inicio) + '–' + fmt12(a.fin)}${(a.personas || []).length ? ' · ' + esc((a.personas || []).map(e => persona(e).split(' ')[0]).join(', ')) : ''}</span></button>`; };
  const horas = []; for (let m = ini; m <= fin; m += 60) horas.push(`<div class="bh" style="top:${((m - ini) / tot * 100).toFixed(2)}%"><span>${fmt12(String(m / 60).padStart(2, '0') + ':00').replace(':00', '')}</span></div>`);
  const now = ahoraMin(), linea = t === hoy() && now >= ini && now <= fin ? `<div class="bnow" style="top:${((now - ini) / tot * 100).toFixed(2)}%"></div>` : '';
  return `<div class="bloques" style="height:${Math.max(tot / 60 * 56, 420)}px">${horas.join('')}<div class="bcarril">${obras.map((a, i) => blq(a, i)).join('')}${ag.map(a => blq(a, nObra)).join('')}${linea}</div></div>`;
}
function vMiDia() {
  const t = hoy(), d = new Date(), j = L.jornada(t), fest = L.esFestivo(t), h = d.getHours();
  if (!arr('recursos').length && !arr('clientes').length) return vHoy();
  const al = alertas(), bd = bandejaArr();
  const tareas = bd.filter(b => b.clase === 'tarea' && (b.fecha || t) <= t && (b.estado === 'pendiente' || (b.estado === 'hecho' && (b.hechoEn || '').slice(0, 10) === t))).sort((a, b) => (a.estado === 'hecho') - (b.estado === 'hecho') || (a.prioridad || 2) - (b.prioridad || 2));
  const entrada = bd.filter(b => b.estado === 'pendiente' && b.clase !== 'tarea').sort((a, b) => (b.creado || '').localeCompare(a.creado || ''));
  const faltas = arr('eventos').filter(e => e.tipo === 'faltante' && Date.now() - Date.parse(e.ts) < 2 * 864e5).slice(0, 4);
  const CAN = { nota: 'Nota', correo: 'Correo', whatsapp: 'WhatsApp', campo: 'Campo', voz: 'Voz' };
  const equipos = recursos().filter(r => r.tipo === 'equipo' || r.tipo === 'vehiculo');
  const pend = tareas.filter(x => x.estado === 'pendiente').length, mias = actsDia(t).filter(a => a.estado !== 'cancelada' && a.tipo !== 'obra').length, campo = actsDia(t).filter(a => a.tipo === 'obra' && a.estado !== 'cancelada').length;
  return `<form class="captura" onsubmit="return false"><label for="cap_t" class="sr">Captura rápida</label><input id="cap_t" autocomplete="off" placeholder="Escribe y presiona Enter: Reunión con QFC mañana 9am @Carlos #visita !alta" value="${esc(st.cap || '')}"><button class="btn p" data-on="capturaRapida">Agregar</button><div id="cap_prev" class="cap-prev">${chipsCaptura(parseCaptura(st.cap || ''))}</div></form>
  <div class="midia">
    <div class="md-col">
      <div class="md-hola"><div class="mono">${DIAS[d.getDay()]} ${d.getDate()} ${MESES[d.getMonth()].slice(0, 3)}${fest ? ' · Festivo' : j ? ' · ' + fmt12(j[0]) + '–' + fmt12(j[1]) : ''}</div><h1>${h < 12 ? 'Buenos días' : h < 19 ? 'Buenas tardes' : 'Buenas noches'}, ${esc(((S.user && S.user.displayName) || 'Cesar').split(' ')[0])}</h1><p class="muted small">${campo} trabajo(s) en campo · ${mias} de agenda · ${pend} tarea(s)</p></div>
      <section class="card"><h2>Tareas de hoy <span class="small muted">${tareas.length - pend} de ${tareas.length}</span></h2>
        ${tareas.length ? tareas.map(b => `<div class="tarea${b.estado === 'hecho' ? ' ok' : ''}"><label><input type="checkbox"${b.estado === 'hecho' ? ' checked' : ''} data-on="tareaHecha" data-arg="${b.id}"> <span>${esc(b.texto)}${b.proyectoId && proy(b.proyectoId) ? `<small>${esc(proy(b.proyectoId).codigo)}</small>` : b.fecha && b.fecha < t ? `<small class="txt-mal">Vencía ${fechaCorta(b.fecha)}</small>` : ''}</span></label><button class="prio p${b.prioridad || 2}" data-on="prioTarea" data-arg="${b.id}" aria-label="Cambiar prioridad">P${b.prioridad || 2}</button></div>`).join('') : '<p class="vacio">Sin tareas. Escribe arriba con una fecha (ej. "hoy") para crear una.</p>'}
      </section>
      <section class="card"><h2>Para decidir hoy</h2>${al.length ? al.map(([n, tx, hh, b]) => `<div class="dec ${n}"><span>${tx}</span><a class="lnk small" href="#${hh}">${b}</a></div>`).join('') : '<p class="vacio">Todo al día.</p>'}</section>
    </div>
    <section class="card md-centro"><h2>Bloques de hoy <span class="sp"></span><button class="btn s" data-on="nuevaAct">${icon('plus')} Agendar</button><a class="btn s" href="#despacho/${t}">En ejecución</a></h2>${bloquesDia(t)}</section>
    <div class="md-col">
      <section class="card"><h2>Bandeja de entrada <span class="small muted">${entrada.length} sin clasificar</span></h2>
        ${entrada.length ? entrada.slice(0, 8).map(b => `<div class="ent"><div class="ent-m"><span class="can c-${b.canal || 'nota'}">${CAN[b.canal] || 'Nota'}</span>${tiempoRel(b.creado)}${b.clienteSigla ? ' · ' + esc(b.clienteSigla) : ''}</div><div class="ent-t">${esc(b.texto)}</div><div class="ent-b"><button class="btn s p" data-on="programarNota" data-arg="${b.id}">Agendar</button><button class="btn s" data-on="aTarea" data-arg="${b.id}">Tarea</button><button class="btn s" data-on="aProyecto" data-arg="${b.id}">A proyecto</button><button class="btn s" data-on="estadoNota" data-arg="${b.id}|descartado" aria-label="Descartar">✕</button></div></div>`).join('') : '<p class="vacio">Bandeja en cero.</p>'}
        ${entrada.length > 8 ? `<div class="pie"><a class="lnk" href="#bandeja">Ver las ${entrada.length}</a></div>` : ''}
        ${faltas.length ? `<h3>Reportes de campo</h3>${faltas.map(e => `<div class="ent"><div class="ent-m"><span class="can c-campo">Campo</span>${esc(e.nombre || '')} · ${tiempoRel(e.ts)}</div><div class="ent-t">${esc(e.codigo ? e.codigo + ': ' : '')}${esc(e.texto)}</div></div>`).join('')}` : ''}
      </section>
      <section class="card oscura"><h2>Equipos ahora</h2><div class="eq-g">${equipos.map(r => { const a = actsDia(t).filter(x => (x.recursos || []).includes(r.id) && x.estado !== 'cancelada'); const p = a[0] && a[0].proyectoId && proy(a[0].proyectoId); return `<div><b>${esc(r.nombre)}</b><span>${a.length ? esc(p ? p.codigo : a[0].titulo) + (a[0].personas && a[0].personas.length ? ' · ' + a[0].personas.length + ' pers.' : '') : '<em>Libre</em>'}</span></div>`; }).join('')}</div></section>
      ${cardJornadaEquipo()}
      <section class="card mini-ag"><h2>Agenda <a class="lnk small" href="#agenda/${t}">Abrir →</a></h2>${calAgenda(t.slice(0, 7), t, true)}</section>
    </div>
  </div>`;
}

/* ================= JORNADA LABORAL (inicio y fin con hora del servidor y ubicación) =================
   La ventana del día sale de la programación: si tiene un trabajo de 4 pm a 11 pm, esa es su jornada.
   Sin trabajos asignados aplica el horario normal (L–V 6:30–2:30, sáb 7–11). El tiempo después del fin solo
   cuenta si el administrador lo autoriza. Sin señal se guarda con la hora del celular corregida y se sube después. */
const JOR = { off: Number((() => { try { return localStorage.getItem('ips-off'); } catch (e) { return 0; } })()) || 0, pos: null, err: null, watch: null, ultUbi: 0, avisos: {}, tick: null };
const ahoraSrv = () => new Date(Date.now() + JOR.off);
const hhmm = d => String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
async function sincHora() {
  if (!navigator.onLine) return;
  try { const t0 = Date.now(), r = await fetch(location.pathname + '?hora=' + t0, { method: 'HEAD', cache: 'no-store' }), d = Date.parse(r.headers.get('date')); if (d) { JOR.off = d - (t0 + Date.now()) / 2; try { localStorage.setItem('ips-off', String(JOR.off)); } catch (e) {} } } catch (e) {}
}
function ventanaJor(email, f) {
  const acts = actsDia(f).filter(a => a.estado !== 'cancelada' && (a.personas || []).includes(email));
  if (acts.length) { const r = acts.map(a => a.jornadaCompleta ? (L.jornada(f) || ['06:30', '14:30']) : [a.inicio, a.fin]); return { ini: r.map(x => x[0]).sort()[0], fin: r.map(x => x[1]).sort().pop(), acts }; }
  const j = L.jornada(f); return j ? { ini: j[0], fin: j[1], acts } : null;
}
const claveJor = f => 'ips-jor-' + S.email + '-' + f;
const jorEstado = f => { try { return JSON.parse(localStorage.getItem(claveJor(f)) || '{}'); } catch (e) { return {}; } };
const extraAut = (email, f) => ((cfg('jornadas').extra || {})[email + '|' + f]) || null;
function sospechas() {
  const out = [], tz = (Intl.DateTimeFormat().resolvedOptions().timeZone || '');
  if (tz && tz !== 'America/Bogota') out.push('zona horaria ' + tz + ' (posible VPN)');
  if (Math.abs(JOR.off) > 3 * 60000) out.push('la hora del celular difiere ' + Math.round(Math.abs(JOR.off) / 60000) + ' min');
  return out;
}
function alertaAdmin(clave, texto, extra) { // una vez cada 30 min por tipo: queda en Novedades y llega por correo
  if (verTec) return;
  const t = Date.now(); if (JOR.avisos[clave] && t - JOR.avisos[clave] < 30 * 60000) return; JOR.avisos[clave] = t;
  guardar('eventos', { id: uid('ev'), tipo: 'alerta', texto, clave, fecha: ymd(ahoraSrv()), por: S.email, nombre: persona(S.email), ts: new Date().toISOString(), ...(extra || {}) }).catch(() => {});
  drive('alerta', { asunto: 'IPSUPPORT · ' + persona(S.email) + ': ' + texto, texto: texto + (JOR.pos ? '\nUbicación: https://maps.google.com/?q=' + JOR.pos.lat + ',' + JOR.pos.lng : '') }).catch(() => {});
}
function vigilarUbi(forzar) {
  if (!navigator.geolocation) { JOR.err = 'Este celular no permite ubicación'; return; }
  if (JOR.watch != null && !forzar) return; if (JOR.watch != null) navigator.geolocation.clearWatch(JOR.watch);
  JOR.watch = navigator.geolocation.watchPosition(p => {
    const habia = JOR.err; JOR.err = null; JOR.pos = { lat: +p.coords.latitude.toFixed(6), lng: +p.coords.longitude.toFixed(6), acc: Math.round(p.coords.accuracy) };
    const f = ymd(ahoraSrv()), e = jorEstado(f);
    if (e.inicio && !e.fin && Date.now() - JOR.ultUbi > 15 * 60000) { JOR.ultUbi = Date.now(); guardar('eventos', { id: uid('ev'), tipo: 'ubicacion', texto: 'ubicación en jornada', fecha: f, por: S.email, nombre: persona(S.email), ts: ahoraSrv().toISOString(), ...JOR.pos }).catch(() => {}); }
    if (habia) render();
  }, err => {
    JOR.err = err.code === 1 ? 'La ubicación está desactivada o sin permiso' : 'No se pudo obtener la ubicación';
    const f = ymd(ahoraSrv()), e = jorEstado(f); if (e.inicio && !e.fin) alertaAdmin('ubi', 'apagó o bloqueó la ubicación durante la jornada');
    render();
  }, { enableHighAccuracy: true, maximumAge: 60000, timeout: 30000 });
}
function iniciarRelojJor() {
  if (esAdmin() || S.modo !== 'firebase' && S.modo !== 'demo') return;
  sincHora(); vigilarUbi();
  window.addEventListener('online', sincHora);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { sincHora(); vigilarUbi(true); } });
  clearInterval(JOR.tick); JOR.tick = setInterval(() => { if (st.vista === 'proyectos' && !document.querySelector('#modal.on')) render(); }, 30000);
}
function bloqueoJor() {
  if (esAdmin() || !JOR.err) return '';
  const e = jorEstado(ymd(ahoraSrv())); if (!e.inicio || e.fin) return '';
  return `<div class="centro bloqueo"><h2>Activa la ubicación para continuar</h2><p class="muted">Durante la jornada la app necesita tu ubicación. ${esc(JOR.err)}. Tu jefe ya recibió el aviso.</p><button class="btn p" data-on="reintentarUbi">Ya la activé</button></div>`;
}
function cardJornada() {
  const now = ahoraSrv(), f = ymd(now), h = hhmm(now), v = ventanaJor(S.email, f), e = jorEstado(f), aut = extraAut(S.email, f), sos = sospechas();
  if (!v) return `<section class="card jor"><h2>Jornada</h2><p class="muted">Hoy no tienes jornada programada.</p></section>`;
  const faltan = L.toMin(v.ini) - L.toMin(h), finDe = aut ? aut.hasta : v.fin;
  let cuerpo;
  if (!e.inicio && L.toMin(h) >= L.toMin(v.fin)) cuerpo = `<p>Tu jornada de hoy (${fmt12(v.ini)} – ${fmt12(v.fin)}) ya terminó y no registraste inicio.</p>`;
  else if (!e.inicio) cuerpo = faltan > 0
    ? `<div class="jor-reloj">${fmt12(h)}</div><p>Faltan ${faltan >= 60 ? Math.floor(faltan / 60) + ' h ' : ''}${faltan % 60} min para iniciar.</p><button class="btn grande" disabled>Iniciar jornada · disponible a las ${fmt12(v.ini)}</button>`
    : `<div class="jor-reloj">${fmt12(h)}</div>${faltan < -15 ? `<p class="txt-mal">Vas ${-faltan} min tarde.</p>` : ''}<button class="btn p grande" data-on="iniciarJor"${JOR.pos ? '' : ' disabled'}>Iniciar jornada</button>${JOR.pos ? '' : '<p class="small muted">Esperando tu ubicación…</p>'}`;
  else if (!e.fin) {
    const pasado = L.toMin(h) > L.toMin(v.fin);
    cuerpo = `<p>En jornada desde <b>${fmt12(e.inicioH)}</b>. Termina a las <b>${fmt12(finDe)}</b>${aut ? ' (tiempo extra autorizado)' : ''}.</p>
      ${pasado && !aut ? `<p class="aviso warn"><span>Tu horario terminó a las ${fmt12(v.fin)}. El tiempo de más no se cuenta sin autorización.</span></p>${e.pidioExtra ? '<p class="small muted">Solicitud de tiempo extra enviada.</p>' : '<button class="btn" data-on="pedirExtra">Solicitar tiempo extra</button>'}` : ''}
      <button class="btn p grande" data-on="finalizarJor"${JOR.pos ? '' : ' disabled'}>Finalizar jornada</button>`;
  } else cuerpo = `<p>Jornada registrada: <b>${fmt12(e.inicioH)} – ${fmt12(e.finH)}</b>.${e.sinSubir ? ' Se subirá al volver la señal.' : ''}</p>`;
  return `<section class="card jor"><h2>Jornada de hoy <span class="small muted">${fmt12(v.ini)} – ${fmt12(v.fin)}${v.acts.length && !v.acts.every(a => a.jornadaCompleta) ? ' · horario especial' : ''}</span></h2>${cuerpo}
    <div class="jor-chk"><span class="${JOR.pos ? 'ok' : 'mal'}">Ubicación: ${JOR.pos ? 'activa (±' + JOR.pos.acc + ' m)' : esc(JOR.err || 'buscando…')}</span><span class="${sos.length ? 'mal' : 'ok'}">Red y hora: ${sos.length ? esc(sos.join(' · ')) : 'correctas'}</span><span class="${navigator.onLine ? 'ok' : 'warn'}">${navigator.onLine ? 'En línea' : 'Sin señal: se guarda y se sube después'}</span></div></section>`;
}
async function marcarJor(accion) {
  if (verTec) return toast('Vista previa: la jornada no se registra');
  await sincHora();
  const now = ahoraSrv(), f = ymd(now), h = hhmm(now), v = ventanaJor(S.email, f), e = jorEstado(f);
  if (!v) return toast('Hoy no tienes jornada programada', 'mal');
  if (!JOR.pos) return toast('Activa la ubicación para continuar', 'mal');
  if (accion === 'inicio' && L.toMin(h) >= L.toMin(v.fin)) return toast('Tu jornada de hoy ya terminó', 'mal');
  if (accion === 'inicio' && L.toMin(h) < L.toMin(v.ini)) return toast('Todavía no es la hora de inicio (' + fmt12(v.ini) + ')', 'mal');
  const sos = sospechas(); if (sos.length) alertaAdmin('red', 'marcó ' + accion + ' con ' + sos.join(' y '));
  e[accion] = now.toISOString(); e[accion + 'H'] = h; e.sinSubir = !navigator.onLine;
  try { localStorage.setItem(claveJor(f), JSON.stringify(e)); } catch (x) {}
  const ini = e.inicioH || v.ini;
  const extra = accion === 'fin' ? jorCuenta(v, ini, h, extraAut(S.email, f)) : null;
  guardar('eventos', { id: uid('ev'), tipo: 'jornada', accion, fecha: f, hora: h, texto: (accion === 'inicio' ? 'inició jornada' : 'finalizó jornada') + ' a las ' + fmt12(h), ventana: v.ini + '-' + v.fin, por: S.email, nombre: persona(S.email), ts: now.toISOString(), disp: new Date().toISOString(), sospechas: sos, ...(extra || {}), ...JOR.pos }).catch(() => {});
  if (accion === 'inicio' && L.toMin(h) - L.toMin(v.ini) > 15) alertaAdmin('tarde', 'inició jornada tarde, a las ' + fmt12(h));
  if (accion === 'fin' && L.toMin(h) < L.toMin(v.fin) - 15) alertaAdmin('temprano', 'finalizó jornada antes de tiempo, a las ' + fmt12(h));
  toast(accion === 'inicio' ? 'Jornada iniciada' : 'Jornada finalizada' + (extra ? ` · ${extra.horasNormales} h normales${extra.horasExtra ? ' + ' + extra.horasExtra + ' h extra' : ''}` : ''));
  render();
}
function jorCuenta(v, ini, fin, aut) { // horas que cuentan: dentro de la ventana; las extra solo hasta lo autorizado
  const a = Math.max(L.toMin(ini), L.toMin(v.ini)), b = Math.min(L.toMin(fin), L.toMin(v.fin));
  const ex = aut ? Math.max(0, Math.min(L.toMin(fin), L.toMin(aut.hasta)) - L.toMin(v.fin)) : 0;
  return { horasNormales: Math.max(0, Math.round((b - a) / 6) / 10), horasExtra: Math.round(ex / 6) / 10, extraAutorizado: aut ? aut.hasta : '' };
}
function pedirExtra() {
  if (verTec) return toast("Vista previa: no se envía la solicitud");
  const f = ymd(ahoraSrv()), e = jorEstado(f); e.pidioExtra = true; try { localStorage.setItem(claveJor(f), JSON.stringify(e)); } catch (x) {}
  guardar('eventos', { id: uid('ev'), tipo: 'extra', fecha: f, texto: 'solicita tiempo extra', por: S.email, nombre: persona(S.email), ts: ahoraSrv().toISOString() }).catch(() => {});
  drive('alerta', { asunto: 'IPSUPPORT · ' + persona(S.email) + ' solicita tiempo extra', texto: 'Entra a la app (Hoy → Jornada del equipo) para autorizarlo o negarlo.' }).catch(() => {});
  toast('Solicitud enviada a tu jefe'); render();
}
async function autorizarExtra(k) {
  const hasta = prompt('¿Hasta qué hora autorizas el tiempo extra? (formato 24 h, ej. 16:00)', '16:00'); if (!hasta) return;
  if (!/^\d{1,2}:\d{2}$/.test(hasta)) return toast('Escribe la hora como 16:00', 'mal');
  const j = cfg('jornadas'), extra = { ...(j.extra || {}), [k]: { hasta: hasta.padStart(5, '0'), por: S.email, ts: new Date().toISOString() } };
  await seguro(() => guardar('config', { ...j, id: 'jornadas', extra }), 'Tiempo extra autorizado hasta ' + fmt12(hasta.padStart(5, '0')));
}
function cardJornadaEquipo() {
  const f = hoy(), ev = arr('eventos').filter(x => x.fecha === f);
  const gente = [...new Set(actsDia(f).filter(a => a.estado !== 'cancelada').flatMap(a => a.personas || []))];
  ev.filter(x => x.tipo === 'jornada' || x.tipo === 'extra').forEach(x => { if (!gente.includes(x.por)) gente.push(x.por); });
  if (!gente.length) return '';
  const filas = gente.map(email => {
    const v = ventanaJor(email, f), mio = ev.filter(x => x.por === email), ini = mio.find(x => x.tipo === 'jornada' && x.accion === 'inicio'), fin = mio.find(x => x.tipo === 'jornada' && x.accion === 'fin');
    const pide = mio.find(x => x.tipo === 'extra'), aut = extraAut(email, f), alertas = mio.filter(x => x.tipo === 'alerta').length, ubi = [...mio].reverse().find(x => x.lat);
    const tarde = !ini && v && hhmm(new Date()) > v.ini;
    const estado = fin ? `Terminó ${fmt12(fin.hora)}${fin.horasExtra ? ` · +${fin.horasExtra} h extra` : ''}` : ini ? `En jornada desde ${fmt12(ini.hora)}` : tarde ? '<span class="txt-mal">Sin iniciar</span>' : 'Aún no inicia';
    return `<div class="fila-r"><div><b>${esc(persona(email))}</b><div class="small muted">${v ? fmt12(v.ini) + ' – ' + fmt12(v.fin) : 'sin jornada'}</div></div><div class="small">${estado}${alertas ? ` · <span class="txt-mal">${alertas} alerta(s)</span>` : ''}${ubi ? ` · <a class="lnk" href="https://maps.google.com/?q=${ubi.lat},${ubi.lng}" target="_blank" rel="noopener">ver ubicación</a>` : ''}</div>${pide && !aut ? `<button class="btn s p" data-on="autorizarExtra" data-arg="${esc(email + '|' + f)}">Autorizar extra</button>` : aut ? `<span class="tag ok">Extra hasta ${fmt12(aut.hasta)}</span>` : ''}</div>`;
  }).join('');
  return `<section class="card"><h2>Jornada del equipo hoy</h2>${filas}<p class="small muted">Inicio y fin con hora del servidor y ubicación. El tiempo extra solo cuenta si lo autorizas.</p></section>`;
}

/* ================= AGENDA (reuniones, visitas, pendientes) ================= */
const esAgenda = a => a.tipo !== 'obra' && a.estado !== 'cancelada';
function calAgenda(mes, sel, mini) {
  const [y, m] = mes.split('-').map(Number), first = new Date(y, m - 1, 1), off = (first.getDay() + 6) % 7;
  const weeks = Math.ceil((off + new Date(y, m, 0).getDate()) / 7), start = addDays(first, -off);
  let h = `<div class="cal ${mini ? 'cal-mini' : 'cal-ag'}"><div class="cab">${['L', 'M', 'X', 'J', 'V', 'S', 'D'].map(x => `<div>${x}</div>`).join('')}</div><div class="cuerpo">`;
  for (let i = 0; i < weeks * 7; i++) {
    const d = addDays(start, i), f = ymd(d), acts = actsDia(f).filter(esAgenda), fest = L.esFestivo(f);
    h += `<div class="dia${d.getMonth() !== m - 1 ? ' fuera' : ''}${f === hoy() ? ' hoy' : ''}${f === sel ? ' sel' : ''}${fest || d.getDay() === 0 ? ' libre' : ''}" data-on="irAg" data-arg="${f}"><div class="num">${d.getDate()}</div>`
      + (mini ? (acts.length ? `<i class="pt">${acts.length}</i>` : '') : acts.slice(0, 3).map(a => `<div class="ag-chip t-${a.tipo}${a.estado === 'provisional' ? ' prov' : ''}${a.estado === 'hecha' ? ' hecha' : ''}">${a.jornadaCompleta ? '' : fmt12(a.inicio).replace(/:00| /g, '') + ' '}${esc(a.titulo)}</div>`).join('') + (acts.length > 3 ? `<div class="mini">+${acts.length - 3} más</div>` : ''))
      + '</div>';
  }
  return h + '</div></div>';
}
function vAgenda() {
  const f = st.agDia || hoy(), d = parseD(f), lista = actsDia(f).filter(esAgenda);
  const pend = bandejaArr().filter(b => b.estado === 'pendiente' && b.clase !== 'tarea');
  return `<div class="barra"><div class="grupo"><button class="btn" data-on="agNav" data-arg="-1" aria-label="Mes anterior">‹</button><button class="btn" data-on="agNav" data-arg="0">Hoy</button><button class="btn" data-on="agNav" data-arg="1" aria-label="Mes siguiente">›</button></div><h1 class="tit-v">Agenda · ${MESES[d.getMonth()]} ${d.getFullYear()}</h1><span class="sp"></span><button class="btn p" data-on="nuevaAg" data-arg="${f}">${icon('plus')} Agendar</button></div>
  <div class="ag-wrap">${calAgenda(f.slice(0, 7), f)}
  <div><section class="card"><h2>${fechaLarga(f)}</h2>${lista.length ? `<div class="linea">${lista.map(itemLinea).join('')}</div>` : '<p class="vacio">Nada agendado este día.</p>'}<div class="pie"><button class="btn s" data-on="nuevaAg" data-arg="${f}">${icon('plus')} Agendar en este día</button></div></section>
  ${pend.length ? `<section class="card"><h2>Pendientes <span class="tag">${pend.length}</span></h2>${pend.slice(0, 6).map(b => `<div class="small">• ${esc(b.texto || b.titulo || '')}</div>`).join('')}<div class="pie"><a class="lnk" href="#bandeja">Ver bandeja →</a></div></section>` : ''}</div></div>
  <p class="small muted">La Agenda reúne reuniones, visitas, entregas, pendientes y demás labores. Los días de ejecución de proyectos van en Calendario Proyectos.</p>`;
}
/* ================= NOVEDADES DE PERSONAL ================= */
const AUS_T = { incapacidad: 'Incapacidad', vacaciones: 'Vacaciones', permiso: 'Permiso', otro: 'Otra asignación' };
const ausencias = () => cfg('personal').lista || [];
const ausente = (email, f) => ausencias().find(x => x.email === email && x.desde <= f && f <= x.hasta);
const ausHoy = () => ausencias().filter(x => x.desde <= hoy() && hoy() <= x.hasta);
const conAusencia = a => (a.personas || []).filter(e => ausente(e, a.fecha)).map(persona);
const eqCorto = a => { const e = (a.recursos || []).find(r => recTipo(r) === 'equipo'); return e ? 'E' + (numNombre(recNombre(e)) ?? '') : (a.personas || []).length ? (a.personas || []).length + ' pers.' : 'sin equipo'; };
const resumenEq = a => [...(a.recursos || []).map(recNombre), ...(a.personas || []).map(persona)].join(', ') || 'sin equipo';
function verNovPer() {
  const l = ausencias().filter(x => x.hasta >= ymd(addDays(new Date(), -30))).sort((a, b) => a.desde.localeCompare(b.desde));
  openModal(`<h2>Novedades de personal</h2><p class="small muted">Incapacidades, vacaciones, permisos u otra asignación. La persona aparece marcada en esos días y el planeador avisa qué proyectos quedan afectados.</p>
  ${l.length ? `<div class="tabla-scroll"><table class="tabla-s"><tr><th>Persona</th><th>Novedad</th><th>Desde</th><th>Hasta</th><th></th></tr>${l.map(x => `<tr><td>${esc(persona(x.email))}</td><td>${esc(AUS_T[x.tipo] || x.tipo)}${x.nota ? `<div class="small muted">${esc(x.nota)}</div>` : ''}</td><td>${fechaCorta(x.desde)}</td><td>${fechaCorta(x.hasta)}</td><td><button class="btn s d" data-on="borrarNovPer" data-arg="${x.id}">Quitar</button></td></tr>`).join('')}</table></div>` : '<p class="vacio">Sin novedades registradas.</p>'}
  <h3>Registrar novedad</h3><div class="f2"><div><label for="np_p">Persona</label><select id="np_p">${usuarios().map(u => `<option value="${esc(u.id)}">${esc(u.nombre || u.id)}</option>`).join('')}</select></div><div><label for="np_t">Tipo</label><select id="np_t">${Object.entries(AUS_T).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select></div></div>
  <div class="f2"><div><label for="np_d">Desde</label><input type="date" id="np_d" value="${hoy()}"></div><div><label for="np_h">Hasta</label><input type="date" id="np_h" value="${hoy()}"></div></div>
  <label for="np_n">Nota</label><input id="np_n" placeholder="Opcional">
  <div class="fila-btn"><span class="sp"></span><button class="btn" data-on="cerrar">Cerrar</button><button class="btn p" data-on="guardarNovPer">Registrar</button></div>`, true);
}
async function guardarNovPer() {
  const x = { id: uid('au'), email: $('#np_p').value, tipo: $('#np_t').value, desde: $('#np_d').value, hasta: $('#np_h').value, nota: $('#np_n').value.trim() };
  if (!x.email || !x.desde || !x.hasta) return toast('Completa persona y fechas', 'mal');
  if (x.hasta < x.desde) return toast('La fecha final es anterior a la inicial', 'mal');
  const af = arr('actividades').filter(a => a.estado !== 'cancelada' && a.fecha >= x.desde && a.fecha <= x.hasta && (a.personas || []).includes(x.email));
  await seguro(() => guardar('config', { id: 'personal', lista: [...ausencias(), x] }), af.length ? `Registrada. Afecta ${af.length} día(s) programado(s): revísalos en el Planeador.` : 'Novedad registrada');
  verNovPer();
}
async function borrarNovPer(id) { await seguro(() => guardar('config', { id: 'personal', lista: ausencias().filter(x => x.id !== id) }), 'Novedad quitada'); verNovPer(); }
/* ================= NOTAS DE CAMPO A MANO (dibujar sobre plano, hoja o foto) ================= */
const DIB = { color: '#c62828', ancho: 4, trazos: [], img: null, fondoTipo: 'cuadricula', act: null };
function abrirDibujo(src) {
  DIB.trazos = []; DIB.img = null; DIB.fondoTipo = src ? 'foto' : 'cuadricula';
  openModal(`<h2>Nota a mano</h2><p class="small muted">Dibuja con el dedo, el lápiz o el mouse. Se guarda como foto del registro de campo.</p>
  <div class="dib-bar"><span class="small muted">Color</span>${[['#c62828', 'Rojo'], ['#2E36B0', 'Azul'], ['#1b1c20', 'Negro'], ['#1f8a4c', 'Verde']].map(([c, n]) => `<button class="dib-c${c === DIB.color ? ' on' : ''}" style="background:${c}" data-on="dibColor" data-arg="${c}" aria-label="${n}"></button>`).join('')}
  <span class="sp"></span><button class="btn s" data-on="dibFondo" data-arg="cuadricula">Cuadrícula</button><button class="btn s" data-on="dibFondo" data-arg="blanco">Hoja</button><label class="btn s">Sobre una foto<input type="file" id="dib_foto" accept="image/*" hidden></label>
  <button class="btn s" data-on="dibDeshacer">Deshacer</button><button class="btn s" data-on="dibLimpiar">Limpiar</button></div>
  <canvas id="dib" width="1200" height="850" class="dib" aria-label="Área para dibujar"></canvas>
  <div class="fila-btn"><span class="sp"></span><button class="btn" data-on="cerrar">Cancelar</button><button class="btn p" data-on="dibGuardar">Agregar al registro</button></div>`, true);
  const c = $('#dib'); if (!c) return;
  if (src) { const im = new Image(); im.onload = () => { DIB.img = im; pintarDib(); }; im.src = src; }
  const pt = e => { const r = c.getBoundingClientRect(); return [(e.clientX - r.left) * c.width / r.width, (e.clientY - r.top) * c.height / r.height]; };
  c.addEventListener('pointerdown', e => { e.preventDefault(); c.setPointerCapture(e.pointerId); DIB.act = { color: DIB.color, ancho: DIB.ancho * (e.pointerType === 'pen' ? (e.pressure || .5) * 2 : 1), p: [pt(e)] }; DIB.trazos.push(DIB.act); pintarDib(); });
  c.addEventListener('pointermove', e => { if (!DIB.act) return; e.preventDefault(); DIB.act.p.push(pt(e)); pintarDib(); });
  ['pointerup', 'pointercancel', 'pointerleave'].forEach(ev => c.addEventListener(ev, () => { DIB.act = null; }));
  pintarDib();
}
function pintarDib() {
  const c = $('#dib'); if (!c) return; const g = c.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
  if (DIB.img) { const k = Math.min(c.width / DIB.img.width, c.height / DIB.img.height), w = DIB.img.width * k, h = DIB.img.height * k; g.drawImage(DIB.img, (c.width - w) / 2, (c.height - h) / 2, w, h); }
  else if (DIB.fondoTipo === 'cuadricula') { g.strokeStyle = '#e4e6ee'; g.lineWidth = 1; for (let x = 0; x <= c.width; x += 30) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, c.height); g.stroke(); } for (let y = 0; y <= c.height; y += 30) { g.beginPath(); g.moveTo(0, y); g.lineTo(c.width, y); g.stroke(); } }
  g.lineCap = 'round'; g.lineJoin = 'round';
  for (const t of DIB.trazos) { g.strokeStyle = t.color; g.lineWidth = t.ancho; g.beginPath(); t.p.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); if (t.p.length === 1) g.lineTo(t.p[0][0] + .1, t.p[0][1]); g.stroke(); }
}
async function guardarDibujo() {
  const c = $('#dib'); if (!c) return; if (!DIB.trazos.length) return toast('Dibuja algo primero', 'mal');
  const blob = await new Promise(ok => c.toBlob(ok, 'image/jpeg', .85)); if (!blob) return toast('No se pudo guardar el dibujo', 'mal');
  const f = await prepararFoto(new File([blob], 'nota-a-mano.jpg', { type: 'image/jpeg' })); f.nota = 'Nota a mano';
  FT.sel.push(f); closeModal(); toast('Dibujo agregado. Guarda el registro para subirlo.'); render();
}
/* ================= INFORME PARA EL CLIENTE (borrador → revisión → aprobación → enlace) ================= */
const INF = { pid: null, fixes: [] };
const CORRECCIONES = [[/\bcielo razo\b/gi, 'cielo raso'], [/\bq\b/gi, 'que'], [/\bxq\b|\bporq\b/gi, 'porque'], [/\btb\b|\btmb\b/gi, 'también'], [/\bmas\b(?= de| que)/gi, 'más'], [/\besta(?= listo| lista| terminad| instalad| pendiente)/gi, 'está'], [/\bse probo\b/gi, 'se probó'], [/\binstalacion\b/gi, 'instalación'], [/\bcamara(s?)\b/gi, 'cámara$1'], [/\bsenal\b/gi, 'señal'], [/\belectrico\b/gi, 'eléctrico'], [/\bcableado electrico\b/gi, 'cableado eléctrico'], [/\bdia(s?)\b/gi, 'día$1'], [/\btecnic([oa]s?)\b/gi, 'técnic$1'], [/\bconfiguracion\b/gi, 'configuración'], [/\bubicacion\b/gi, 'ubicación'], [/\bvisita tecnica\b/gi, 'visita técnica'], [/ {2,}/g, ' '], [/ ([,.;:])/g, '$1']];
function informeCliente(id) {
  const p = proy(id); if (!p) return; INF.pid = id; asegurarFotos(id);
  const bit = (p.bitacora || []).slice(-6).map(b => b.texto.trim()).filter(Boolean), pend = (p.checklist || []).filter(c => !c.hecho).map(c => c.texto), hechos = (p.checklist || []).filter(c => c.hecho).map(c => c.texto);
  const prev = p.informe || {}, fotos = FT.pid === id ? FT.lista.filter(f => !f.doc) : [];
  openModal(`<h2>Informe para el cliente · ${esc(p.codigo)}</h2><p class="small muted">Borrador: el cliente no ve nada hasta que lo apruebes. Nunca se incluyen costos, proveedores, nombres del personal ni la bitácora interna.</p>
  <label for="if_t">Título</label><input id="if_t" spellcheck="true" lang="es" value="${esc(prev.titulo || 'Informe de avance · ' + (p.descripcion || p.tipo))}">
  <label for="if_r">Trabajo realizado</label><textarea id="if_r" rows="5" spellcheck="true" lang="es">${esc(prev.realizado || (hechos.length ? hechos.map(h => '• ' + h).join('\n') : bit.join('\n')))}</textarea>
  <label for="if_p">Próximos pasos</label><textarea id="if_p" rows="3" spellcheck="true" lang="es">${esc(prev.proximos || pend.map(h => '• ' + h).join('\n'))}</textarea>
  <div class="f2"><label class="chk"><input type="checkbox" id="if_av" ${prev.sinAvance ? '' : 'checked'}> Mostrar avance y etapas</label><label class="chk"><input type="checkbox" id="if_fe" ${prev.sinFecha ? '' : 'checked'}> Mostrar fecha estimada de entrega</label></div>
  <label>Fotos para el cliente <span class="small muted">(máximo 6)</span></label>
  ${fotos.length ? `<div class="galeria inf-f">${fotos.slice(0, 24).map(f => `<label class="g-it"><img src="${f.mini || f.img}" alt="Foto"><input type="checkbox" name="if_fo" value="${f.id}"${(prev.fotosIds || []).includes(f.id) ? ' checked' : ''}></label>`).join('')}</div>` : '<p class="small muted">Este proyecto aún no tiene fotos.</p>'}
  <div id="if_rev" class="inf-rev"></div>
  <div class="fila-btn"><button class="btn" data-on="infRevisar">Revisar ortografía</button><span class="sp"></span><button class="btn" data-on="cerrar">Cerrar</button><button class="btn p" data-on="infPublicar" data-arg="${id}">Aprobar y crear enlace</button></div>
  ${p.informe && p.informe.token ? `<p class="small muted">Última versión aprobada: ${tiempoRel(p.informe.aprobado)} · <a class="lnk" target="_blank" rel="noopener" href="${urlInforme(p.informe.token)}">ver lo que ve el cliente</a></p>` : ''}`, true);
}
const urlInforme = t => location.href.split('#')[0].replace(/[^/]*$/, '') + 'cliente.html?t=' + t;
function revisarInforme() {
  INF.fixes = [];
  ['if_t', 'if_r', 'if_p'].forEach(id => { const v = $('#' + id).value; CORRECCIONES.forEach(([re, rep], k) => { re.lastIndex = 0; const m = v.match(re); if (m) m.forEach(x => { const nuevo = x.replace(re, rep); re.lastIndex = 0; if (nuevo !== x && !INF.fixes.some(f => f.id === id && f.de === x)) INF.fixes.push({ id, de: x, a: nuevo, k }); }); }); });
  ['if_r', 'if_p'].forEach(id => { const v = $('#' + id).value; v.split('\n').forEach(l => { const t = l.replace(/^[•\-\s]+/, ''); if (t && /^[a-záéíóúñ]/.test(t)) INF.fixes.push({ id, de: t.slice(0, 1), a: t.slice(0, 1).toUpperCase(), linea: t, may: true }); }); });
  $('#if_rev').innerHTML = INF.fixes.length ? `<b>${INF.fixes.length} sugerencia(s)</b>${INF.fixes.map((f, i) => `<div class="inf-fx"><span>${f.may ? `Mayúscula al inicio: “${esc(f.linea.slice(0, 40))}”` : (f.de.trim() ? `“${esc(f.de.trim())}” → <b>${esc(f.a.trim())}</b>` : 'Espacios de más')}</span><button class="btn s" data-on="infAplicar" data-arg="${i}">Aplicar</button></div>`).join('')}<p class="small muted">El corrector del navegador también subraya en rojo las palabras dudosas.</p>` : '<p class="ok-t">Sin errores comunes encontrados. Revisa igual las palabras subrayadas en rojo.</p>';
}
function aplicarCorreccion(i) {
  const f = INF.fixes[i]; if (!f) return; const el = $('#' + f.id);
  if (f.may) el.value = el.value.replace(f.linea, f.linea.slice(0, 1).toUpperCase() + f.linea.slice(1));
  else { const [re, rep] = CORRECCIONES[f.k]; re.lastIndex = 0; el.value = el.value.replace(re, rep); }
  revisarInforme();
}
async function publicarInforme(id) {
  const p = proy(id); if (!p) return;
  const tit = $('#if_t').value.trim(), real = $('#if_r').value.trim(), prox = $('#if_p').value.trim();
  if (!tit || !real) return toast('Escribe el título y el trabajo realizado', 'mal');
  revisarInforme(); if (INF.fixes.length && !confirm(`Quedan ${INF.fixes.length} sugerencia(s) de ortografía sin aplicar. ¿Publicar así?`)) return;
  const ids = marcados('if_fo').slice(0, 6), sinAvance = !$('#if_av').checked, sinFecha = !$('#if_fe').checked;
  toast('Preparando el informe…');
  const fotos = [];
  for (const fid of ids) { const f = FT.lista.find(x => x.id === fid); if (!f) continue; let src = f.img || verCache.get(f.id); if (!src && f.driveId) { try { src = (await drive('ver', { proyecto: id, archivo: f.driveId })).img; } catch (e) {} } src = src || f.mini; try { const b = await (await fetch(src)).blob(); fotos.push((await comprimir(b, 900, .6)).url); } catch (e) { fotos.push(f.mini); } }
  const token = (p.informe && p.informe.token) || (Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2)).slice(0, 24);
  const fin = p.fechaPactada || (p.fechaInicio && p.diasEstimados ? L.sumarLaborables(p.fechaInicio, Number(p.diasEstimados)) : '');
  const cont = { tipo: 'cliente', empresa: 'Soporte y Telecomunicaciones IPSUPPORT S.A.S.', codigo: p.codigo, cliente: cliNombre(p.sigla), titulo: tit, realizado: real, proximos: prox, avance: sinAvance ? null : avance(p), etapas: sinAvance ? [] : (p.etapas || []).map(e => ({ n: e.n, estado: e.estado })), entrega: sinFecha ? '' : fin, corte: hoy(), fotos };
  let tam = JSON.stringify(cont).length; while (tam > 950000 && cont.fotos.length) { cont.fotos.pop(); tam = JSON.stringify(cont).length; }
  await seguro(async () => {
    await publicar(token, cont);
    await actualizar('proyectos', id, { informe: { token, titulo: tit, realizado: real, proximos: prox, fotosIds: ids, sinAvance, sinFecha, aprobado: new Date().toISOString(), por: S.email } });
  });
  const url = urlInforme(token), msg = `Hola, le compartimos el informe de avance del proyecto ${p.codigo}: ${url}`;
  openModal(`<h2>Informe aprobado</h2><p>El cliente ya puede verlo en este enlace${cont.fotos.length < ids.length ? ` (se incluyeron ${cont.fotos.length} fotos por tamaño)` : ''}:</p><input readonly value="${esc(url)}" onclick="this.select()">
  <div class="fila-btn"><a class="btn" target="_blank" rel="noopener" href="${esc(url)}">Ver como cliente</a><a class="btn" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(msg)}">Enviar por WhatsApp</a><a class="btn" href="mailto:?subject=${encodeURIComponent('Informe de avance ' + p.codigo)}&body=${encodeURIComponent(msg)}">Enviar por correo</a><span class="sp"></span><button class="btn p" data-on="cerrar">Listo</button></div>
  <p class="small muted">Si cambias algo, vuelve a aprobar: el mismo enlace se actualiza. Para PDF, abre el enlace e imprime.</p>`);
}

/* ================= AUTOPLANIFICADOR (solo sugiere) ================= */
const descartadas = () => { try { return JSON.parse(localStorage.getItem('ips-sug-desc') || '[]'); } catch (e) { return []; } };
const semanaDe = f => { const d0 = parseD(f), lun = addDays(d0, -((d0.getDay() + 6) % 7)); return [0, 1, 2, 3, 4, 5].map(k => ymd(addDays(lun, k))); };
function sugerencias(dias) {
  if (!esAdmin()) return [];
  const desc = new Set(descartadas()), out = [], todas = arr('actividades').filter(a => a.estado !== 'cancelada');
  const obras = todas.filter(a => a.tipo === 'obra' && a.proyectoId && proy(a.proyectoId) && dias.includes(a.fecha)).sort((a, b) => a.fecha.localeCompare(b.fecha));
  const ocup = f => new Set(todas.filter(a => a.fecha === f).flatMap(a => a.personas || []));
  const libres = (f, sin) => usuarios().filter(u => u.rol !== 'admin' && u.activo !== false && !ocup(f).has(u.id) && !ausente(u.id, f) && !(sin || []).includes(u.id));
  const tomado = {}, propuesto = {}, toma = (f, rs) => { (tomado[f] = tomado[f] || new Set()); (rs || []).forEach(r => tomado[f].add(r)); };
  const choca = (n, f) => L.conflictos(n, todas.filter(o => o.id !== n.id && o.fecha === f)).length > 0 || (n.recursos || []).some(r => tomado[f] && tomado[f].has(r));
  for (const a of obras) {
    const p = proy(a.proyectoId);
    // 1) alguien con incapacidad, vacaciones o permiso: proponer reemplazo libre ese día
    for (const e of (a.personas || []).filter(e => ausente(e, a.fecha))) {
      const id = 'nov|' + a.id + '|' + e; if (desc.has(id)) continue;
      const r = libres(a.fecha, a.personas)[0], au = ausente(e, a.fecha);
      out.push({ id, aid: a.id, k: 'mal', tipo: 'CUBRIR NOVEDAD', tit: r ? `Cambiar a ${persona(e)} por ${r.nombre || r.id} en ${p.codigo} · ${fechaCorta(a.fecha)}` : `Quitar a ${persona(e)} de ${p.codigo} · ${fechaCorta(a.fecha)}`, por: `${persona(e)} tiene ${(AUS_T[au.tipo] || au.tipo).toLowerCase()}. ${r ? (r.nombre || r.id) + ' está libre ese día.' : 'No hay nadie libre ese día; el equipo queda con una persona menos.'}`, cambio: { personas: (a.personas || []).map(x => x === e ? (r ? r.id : null) : x).filter(Boolean) } });
    }
    // 2) día sin equipo: primero mantener el mismo equipo del proyecto; si no, un equipo libre
    if (sinEquipo(a)) {
      const id = 'eq|' + a.id; if (desc.has(id)) continue;
      const ref = todas.filter(x => x.proyectoId === a.proyectoId && x.tipo === 'obra' && !sinEquipo(x) && x.id !== a.id).sort((x, y) => Math.abs(parseD(x.fecha) - parseD(a.fecha)) - Math.abs(parseD(y.fecha) - parseD(a.fecha)))[0];
      const base = ref || propuesto[a.proyectoId];
      if (base) { const ref = base; const n = { ...a, recursos: ref.recursos || [], personas: (ref.personas || []).filter(e => !ausente(e, a.fecha)), instrucciones: a.instrucciones || ref.instrucciones || '' }; if (!choca(n, a.fecha)) { out.push({ id, aid: a.id, k: 'ok', tipo: 'MISMO EQUIPO', tit: `${p.codigo} · ${fechaCorta(a.fecha)}: mismo equipo del ${fechaCorta(ref.fecha)} (${eqCorto(ref)})`, por: `Continuidad: ${resumenEq(n)}. Está libre ese día.`, cambio: { recursos: n.recursos, personas: n.personas, instrucciones: n.instrucciones } }); toma(a.fecha, n.recursos); continue; } }
      const eq = recursos().filter(r => r.tipo === 'equipo').find(r => !todas.some(x => x.fecha === a.fecha && (x.recursos || []).includes(r.id)) && !(tomado[a.fecha] && tomado[a.fecha].has(r.id)));
      if (eq) out.push({ id, aid: a.id, k: 'info', tipo: 'ASIGNAR', tit: `${p.codigo} · ${fechaCorta(a.fecha)}: asignar ${eq.nombre}`, por: `Es un equipo libre ese día. Luego ajustas el personal y las instrucciones.`, cambio: { recursos: [eq.id, ...(a.recursos || []).filter(r => recTipo(r) !== 'equipo')] } }); if (eq) { toma(a.fecha, [eq.id]); propuesto[a.proyectoId] = propuesto[a.proyectoId] || { recursos: [eq.id], personas: [], fecha: a.fecha }; }
    }
  }
  return out;
}
async function aceptarSug(id, silencio) {
  const f = (st.fecha || hoy()), x = sugerencias(semanaDe(f).filter(d => d >= hoy())).concat(sugerencias(semanaDe(hoy()))).find(s => s.id === id);
  if (!x) return silencio ? null : toast('La sugerencia ya no aplica', 'mal');
  const a = S.data.actividades.get(x.aid); if (!a) return;
  const n = { ...a, ...x.cambio, auto: false }, ch = L.conflictos(n, arr('actividades').filter(o => o.id !== n.id && o.estado !== 'cancelada' && o.fecha === n.fecha));
  if (ch.length) return toast('No se pudo: ' + ch.map(c => c.act.titulo).join(', ') + ' ocupa ese espacio', 'mal');
  await seguro(() => guardar('actividades', n), silencio ? undefined : 'Sugerencia aplicada');
}

/* ================= PLANEADOR SEMANAL ================= */
function planSemana(f) {
  const d0 = parseD(f), lun = addDays(d0, -((d0.getDay() + 6) % 7)), dias = [0, 1, 2, 3, 4, 5].map(k => ymd(addDays(lun, k)));
  const todas = arr('actividades').filter(a => a.estado !== 'cancelada' && a.proyectoId && dias.includes(a.fecha)), obras = todas.filter(a => !(a.auto && todas.some(o => o !== a && !o.auto && o.proyectoId === a.proyectoId && o.fecha === a.fecha)));
  const pids = [...new Set(obras.map(a => a.proyectoId))].filter(proy).sort((a, b) => proy(a).codigo.localeCompare(proy(b).codigo));
  const sin = obras.filter(sinEquipo).length, nov = obras.filter(a => conAusencia(a).length).length, sug = sugerencias(dias.filter(x => x >= hoy()));
  const eqs = recursos().filter(r => r.tipo === 'equipo'), libres = dias.map(x => L.esLaborable(x) ? eqs.filter(e => !actsDia(x).some(a => (a.recursos || []).includes(e.id))).length : null);
  return `<section class="card plan"><h2>Planeador semanal <span class="small muted">${fechaCorta(dias[0])} – ${fechaCorta(dias[5])}</span></h2>
  <div class="plan-res">${sin ? `<span class="tag warn">${sin} día(s) sin equipo</span>` : '<span class="tag ok">Todos los días con equipo</span>'}${nov ? `<span class="tag mal">${nov} día(s) con novedad de personal</span>` : ''}<button class="btn s" data-on="verNovPer">Novedades de personal</button></div>
  ${pids.length ? `<div class="tabla-scroll"><table class="tabla-s plan-t"><tr><th>Proyecto</th>${dias.map(x => `<th class="${x === f ? 'on' : ''}"><a href="#programacion/${x}">${fechaCorta(x)}</a></th>`).join('')}</tr>
  ${pids.map(pid => { const p = proy(pid); return `<tr><td><a class="lnk" href="#proyecto/${pid}"><b>${esc(p.codigo)}</b></a><div class="small muted">${esc(cliNombre(p.sigla))}</div></td>${dias.map(x => { const a = obras.find(o => o.proyectoId === pid && o.fecha === x); if (!a) return '<td></td>'; const nv = conAusencia(a); return `<td><button class="pc${sinEquipo(a) ? ' sin-eq' : ''}${nv.length ? ' nov' : ''}" data-on="editEquipo" data-arg="${a.id}" title="${esc(resumenEq(a))}${nv.length ? ' · Novedad: ' + esc(nv.join(', ')) : ''}">${sinEquipo(a) ? 'Asignar' : esc(eqCorto(a))}${(a.personas || []).length ? `<small>${(a.personas || []).length} pers.</small>` : ''}</button></td>`; }).join('')}</tr>`; }).join('')}
  <tr class="libres"><td class="small muted">Personal sin asignar</td>${dias.map(x => { if (!L.esLaborable(x)) return '<td class="small muted">—</td>'; const ocu = new Set(actsDia(x).filter(a => a.estado !== 'cancelada').flatMap(a => a.personas || [])), l = usuarios().filter(u => u.rol !== 'admin' && !ocu.has(u.id) && !ausente(u.id, x)); return `<td class="small${l.length ? ' txt-mal' : ' muted'}" title="${esc(l.map(u => u.nombre || u.id).join(', '))}">${l.length}</td>`; }).join('')}</tr>
  <tr class="libres"><td class="small muted">Equipos libres</td>${libres.map(n => `<td class="small muted">${n == null ? '—' : n}</td>`).join('')}</tr></table></div>` : '<p class="vacio">No hay días de proyecto esta semana. Pon fecha de inicio y días en cada proyecto.</p>'}
  ${sug.length ? `<div class="sugs"><div class="sugs-h"><b>Sugerencias del planeador</b><span class="small muted">Solo propone: nada cambia hasta que aceptes.</span><span class="sp"></span>${sug.length > 1 ? `<button class="btn s p" data-on="aceptarTodas">Aceptar las ${sug.length}</button>` : ''}</div>${sug.map(x => `<div class="sug"><div><span class="sug-t ${x.k}">${x.tipo}</span><b>${esc(x.tit)}</b><div class="small muted">${esc(x.por)}</div></div><div class="fila-btn"><button class="btn s p" data-on="aceptarSug" data-arg="${esc(x.id)}">Aceptar</button><button class="btn s" data-on="editEquipo" data-arg="${x.aid}">Ajustar</button><button class="btn s" data-on="descartarSug" data-arg="${esc(x.id)}">Descartar</button></div></div>`).join('')}</div>` : ''}
  <p class="small muted">Proceso: 1) cada proyecto con fecha y días reserva su bloque · 2) aquí asignas el equipo (usa "aplicar a los días siguientes" para todo el proyecto) · 3) las novedades de personal se marcan solas · 4) revisa el día y publica.</p></section>`;
}
/* ================= PRODUCTIVIDAD ================= */
function tablaProductividad() {
  const desde = ymd(addDays(new Date(), -30)), t = hoy(), cz = clientes(), lab = [], ini = arr('actividades').reduce((m, a) => a.fecha && a.fecha < m ? a.fecha : m, t), ini2 = ini > desde ? ini : desde; for (let d = parseD(ini2); ymd(d) <= t; d = addDays(d, 1)) if (L.esLaborable(ymd(d))) lab.push(ymd(d));
  const rows = usuarios().filter(u => u.rol !== 'admin').map(u => {
    const acts = arr('actividades').filter(a => a.estado !== 'cancelada' && a.fecha >= desde && a.fecha <= t && (a.personas || []).includes(u.id)).sort((a, b) => a.fecha.localeCompare(b.fecha));
    const dias = new Set(acts.map(a => a.fecha)).size, emps = new Set(acts.map(a => a.clienteSigla).filter(Boolean)), zonas = new Set([...emps].map(sg => (cz[sg] || {}).zona).filter(Boolean));
    let movs = 0; acts.forEach((a, i) => { if (i && a.clienteSigla && acts[i - 1].clienteSigla && a.clienteSigla !== acts[i - 1].clienteSigla) movs++; });
    const fin = arr('proyectos').filter(p => p.estado === 'finalizado' && (p.asignados || []).includes(u.id));
    const aTiempo = fin.filter(p => !p.diasEstimados || !p.fechaInicio || !p.fechaFin || L.diasLaborablesEntre(p.fechaInicio, p.fechaFin) <= p.diasEstimados).length;
    const regs = arr('proyectos').reduce((n, p) => n + (p.bitacora || []).filter(b => b.por === u.id && (b.fecha || b.ts || '') >= desde).length, 0);
    const aus = ausencias().filter(x => x.email === u.id && x.hasta >= desde).length;
    const fechas = new Set(acts.map(a => a.fecha)), libres = lab.filter(f => !fechas.has(f) && !ausente(u.id, f));
    return { u, libres, ocup: lab.length ? Math.round(dias * 100 / lab.length) : 0, dias, emps: emps.size, zonas: zonas.size, movs, fin: fin.length, cumpl: fin.length ? Math.round(aTiempo * 100 / fin.length) : null, regs, aus };
  }).sort((a, b) => b.dias - a.dias);
  if (!rows.length) return '';
  return `<section class="card"><h2>Productividad del personal <span class="small muted">últimos 30 días</span></h2><div class="tabla-scroll"><table class="tabla-s"><tr><th>Persona</th><th class="n">Días en campo</th><th class="n">Días sin asignación</th><th class="n">Ocupación</th><th class="n">Empresas</th><th class="n">Zonas</th><th class="n">Traslados</th><th class="n">Registros de campo</th><th class="n">Proyectos finalizados</th><th class="n">A tiempo</th><th class="n">Novedades</th></tr>
  ${rows.map(r => `<tr><td><b>${esc(r.u.nombre || r.u.id)}</b></td><td class="n">${r.dias}</td><td class="n${r.libres.length ? ' txt-mal' : ''}" title="${esc(r.libres.map(fechaCorta).join(', '))}">${r.libres.length}${r.libres.length ? `<div class="small muted">${r.libres.slice(-3).map(fechaCorta).join(', ')}${r.libres.length > 3 ? '…' : ''}</div>` : ''}</td><td class="n">${r.ocup}%</td><td class="n">${r.emps}</td><td class="n">${r.zonas}</td><td class="n">${r.movs}</td><td class="n">${r.regs}</td><td class="n">${r.fin}</td><td class="n">${r.cumpl == null ? '—' : r.cumpl + '%'}</td><td class="n">${r.aus}</td></tr>`).join('')}</table></div>
  <p class="small muted">Días en campo = días con trabajo asignado. Días sin asignación = días laborables sin proyecto ni actividad y sin novedad registrada (pasa el cursor para ver las fechas). Ocupación = días en campo sobre días laborables. Se cuenta desde que hay registros en la app (${fechaCorta(ini2)}). Traslados = cambios de empresa entre un trabajo y el siguiente. A tiempo = proyectos finalizados dentro de los días estimados. Registros de campo = información y fotos que reportó.</p></section>`;
}
function subOp(k) { return `<div class="barra"><h1 class="tit-v">Operación</h1><div class="seg sub-op"><a class="${k === 'empresas' ? 'on' : ''}" href="#empresas">Empresas</a><a class="${k === 'maletas' ? 'on' : ''}" href="#maletas">Maletas</a></div></div><div class="op">${k === 'empresas' ? vEmpresas() : vMaletas()}</div>`; }

function vCalendario() {
  const [y, m] = st.mes.split('-').map(Number), first = new Date(y, m - 1, 1);
  const start = L.addDays(first, -((first.getDay() + 6) % 7)), weeks = Math.ceil((((first.getDay() + 6) % 7) + new Date(y, m, 0).getDate()) / 7);
  const eqs = recursos().filter(r => r.tipo === 'equipo');
  let cells = '';
  for (let i = 0; i < weeks * 7; i++) {
    const d = L.addDays(start, i), f = ymd(d), acts = actsDia(f), fest = L.esFestivo(f);
    const yo = acts.filter(a => (a.recursos || []).includes('yo')).length, prov = acts.filter(a => a.estado === 'provisional').length;
    cells += `<div class="dia${d.getMonth() !== m - 1 ? ' fuera' : ''}${f === hoy() ? ' hoy' : ''}${fest || d.getDay() === 0 ? ' libre' : ''}" data-on="irDia" data-arg="${f}">
      <div class="num">${d.getDate()}</div>${fest ? `<div class="fest">${esc(fest)}</div>` : ''}
      <div class="eqs">${!L.esLaborable(f) ? '' : eqs.map((e, k) => { const a = acts.find(x => (x.recursos || []).includes(e.id)); return `<span class="eqd${a ? ' ocu' : ''}" title="${esc(e.nombre)}${a ? ': ' + esc(a.titulo) : ': libre'}">${'E' + (numNombre(e.nombre) ?? (k + 1))}</span>`; }).join('')}</div>
      ${(() => { const ob = acts.filter(a => a.tipo === 'obra' && a.estado !== 'provisional'); return ob.slice(0, 3).map(a => { const pp = a.proyectoId && proy(a.proyectoId); const nv = conAusencia(a); return `<div class="blq${sinEquipo(a) ? ' sin-eq' : ''}${nv.length ? ' nov' : ''}" data-on="editEquipo" data-arg="${a.id}" title="${esc(a.titulo)} · ${esc(resumenEq(a))}${nv.length ? ' · Novedad: ' + esc(nv.join(', ')) : ''}">${esc(pp ? pp.codigo : a.titulo)}<small>${esc(eqCorto(a))}</small></div>`; }).join('') + (ob.length > 3 ? `<div class="mini">+${ob.length - 3} más</div>` : ''); })()}
      </div>`;
  }
  return `<div class="barra"><div class="grupo"><button class="btn" data-on="mesNav" data-arg="-1" aria-label="Mes anterior">‹</button><button class="btn" data-on="mesNav" data-arg="0">Hoy</button><button class="btn" data-on="mesNav" data-arg="1" aria-label="Mes siguiente">›</button></div><h1 class="tit-v">Calendario Proyectos · ${MESES[m - 1]} ${y}</h1><span class="sp"></span><button class="btn" data-on="verNovPer">Novedades de personal${ausHoy().length ? ` <b class="badge">${ausHoy().length}</b>` : ''}</button></div>
  <div class="cal"><div class="cab">${['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'].map(x => `<div>${x}</div>`).join('')}</div><div class="cuerpo">${cells}</div></div>
  <p class="muted small">Cada bloque es un día de proyecto con su equipo. Amarillo = sin equipo · Rojo = alguien asignado tiene incapacidad, vacaciones o permiso. Toca un bloque para cambiar el equipo o el personal de ese día (o de los días siguientes). E1, E2… en azul = equipo ocupado.</p>`;
}

/* ================= FORMULARIO DE ACTIVIDAD ================= */
/* Protección de formularios: no se pierde lo escrito por Esc, clic afuera, retroceder o recargar */
let sucio = false;
const BORRADOR = 'ips_borrador';
const modalSucio = () => sucio && $('#modal').classList.contains('on');
const tituloModal = () => { const h = $('#hoja h2'), b = $('#hoja .btn.p[data-arg]'); return (h ? h.textContent.trim() : '') + '|' + ((b && b.dataset.arg) || (actCtx && actCtx.id) || ''); };
function guardarBorrador() {
  const campos = {}; $('#hoja').querySelectorAll('input[id]:not([type=checkbox]):not([type=radio]),textarea[id],select[id]').forEach(el => { if (!el.disabled) campos[el.id] = el.value; });
  try { localStorage.setItem(BORRADOR, JSON.stringify({ titulo: tituloModal(), campos, ts: Date.now() })); } catch (e) {}
}
function borrarBorrador() { try { localStorage.removeItem(BORRADOR); } catch (e) {} }
function recuperarBorrador() {
  let b = null; try { b = JSON.parse(localStorage.getItem(BORRADOR) || 'null'); } catch (e) {}
  if (!b || b.titulo !== tituloModal() || Date.now() - b.ts > 864e5) return;
  let n = 0; for (const [id, v] of Object.entries(b.campos || {})) { const el = document.getElementById(id); if (el && $('#hoja').contains(el) && !el.disabled && v && el.value !== v) { el.value = v; n++; } }
  if (n) { sucio = true; toast('Recuperé lo que estabas escribiendo.'); }
}
$('#hoja').addEventListener('input', e => { if (e.target.matches('input:not([type=checkbox]):not([type=radio]),textarea')) { sucio = true; guardarBorrador(); } });
function openModal(html, ancho) { sucio = false; $('#hoja').onchange = null; $('#hoja').innerHTML = html; $('#hoja').className = 'hoja' + (ancho ? ' ancha' : ''); $('#modal').classList.add('on'); recuperarBorrador(); const f = $('#hoja input:not([type=checkbox]),#hoja textarea'); if (f && window.innerWidth > 700) f.focus(); }
function closeModal() { sucio = false; borrarBorrador(); $('#modal').classList.remove('on'); }
function cerrarSiLimpio() { if (modalSucio()) { toast('Tienes texto sin guardar. Pulsa Guardar o Cancelar.', 'mal'); return; } closeModal(); }
$('#modal').addEventListener('click', e => { if (e.target.id === 'modal') cerrarSiLimpio(); });
document.addEventListener('keydown', e => { if (e.key === 'Escape' && $('#modal').classList.contains('on')) cerrarSiLimpio(); });

function selClientes(val, id) { return `<select id="${id}"><option value="">— Sin cliente —</option>${Object.keys(clientes()).sort().map(s => `<option value="${esc(s)}"${s === val ? ' selected' : ''}>${esc(cliNombre(s))}</option>`).join('')}</select>`; }
function selProyectos(val, id) { return `<select id="${id}"><option value="">— Sin proyecto —</option>${arr('proyectos').filter(p => p.estado === 'activo' || p.id === val).sort((a, b) => a.codigo.localeCompare(b.codigo)).map(p => `<option value="${p.id}"${p.id === val ? ' selected' : ''}>${esc(p.codigo)} · ${esc(p.tipo)}</option>`).join('')}</select>`; }
function chkRecursos(sel, pref, soloTipos) {
  let g = '', h = ''; const s = new Set(sel || []);
  for (const r of recursos().filter(r => !soloTipos || soloTipos.includes(r.tipo))) { if (r.tipo !== g) { if (g) h += '</div>'; g = r.tipo; h += `<div class="chks"><div class="chks-t">${L.TIPO_RECURSO[g]}</div>`; } h += `<label class="chk"><input type="checkbox" name="${pref}" value="${r.id}"${s.has(r.id) ? ' checked' : ''}> ${esc(r.nombre)}</label>`; }
  return h + (g ? '</div>' : '');
}
function chkPersonas(sel, pref, fecha, sinYo) { const s = new Set(sel || []); const us = usuarios().filter(u => !(sinYo && u.id === S.email)); return us.length ? `<div class="chks">${us.map(u => { const au = fecha && ausente(u.id, fecha); return `<label class="chk${au ? ' aus' : ''}"><input type="checkbox" name="${pref}" value="${esc(u.id)}"${s.has(u.id) ? ' checked' : ''}> ${esc(u.nombre || u.id)}${u.rol === 'lider' ? ' <small>(líder)</small>' : ''}${au ? ` <small>(${esc(AUS_T[au.tipo] || au.tipo)})</small>` : ''}</label>`; }).join('')}</div>` : '<p class="small muted">Registra a tu equipo en Ajustes → Usuarios para asignar personas.</p>'; }
const marcados = n => [...document.querySelectorAll(`input[name="${n}"]:checked`)].map(i => i.value);

let actCtx = {};
function editAct(id, pre) {
  if (!esAdmin()) return;
  if (id && !S.data.actividades.get(id)) return toast('La actividad ya no existe', 'mal');
  const a = id ? { ...S.data.actividades.get(id) } : Object.assign({ fecha: st.vista === 'despacho' ? st.fecha : hoy(), tipo: 'visita', estado: 'confirmada', recursos: ['yo'], personas: [], inicio: '', fin: '' }, pre || {});
  if (!a) return;
  actCtx = { id, pre: pre || {} };
  openModal(`<h2>${id ? 'Editar actividad' : a.estado === 'provisional' ? 'Reserva provisional' : 'Nueva actividad'}</h2>
  <div class="f2"><div><label for="fa_tipo">Tipo</label><select id="fa_tipo">${Object.entries(L.TIPOS_ACT).map(([k, v]) => `<option value="${k}"${a.tipo === k ? ' selected' : ''}>${v}</option>`).join('')}</select></div>
  <div><label for="fa_estado">Estado</label><select id="fa_estado"><option value="confirmada"${a.estado === 'confirmada' ? ' selected' : ''}>Confirmada</option><option value="provisional"${a.estado === 'provisional' ? ' selected' : ''}>Provisional (por confirmar)</option><option value="hecha"${a.estado === 'hecha' ? ' selected' : ''}>Hecha</option><option value="cancelada"${a.estado === 'cancelada' ? ' selected' : ''}>Cancelada</option></select></div></div>
  <label for="fa_tit">Título</label><input id="fa_tit" value="${esc(a.titulo || '')}" placeholder="Visita técnica, reunión con…, entrega de material…">
  <div class="f3"><div><label for="fa_fecha">Fecha</label><input type="date" id="fa_fecha" value="${a.fecha}"></div><div><label for="fa_ini">Desde</label><input type="time" id="fa_ini" value="${a.jornadaCompleta ? '' : a.inicio || ''}" step="900"></div><div><label for="fa_fin">Hasta</label><input type="time" id="fa_fin" value="${a.jornadaCompleta ? '' : a.fin || ''}" step="900"></div></div>
  <label class="chk"><input type="checkbox" id="fa_jor"${a.jornadaCompleta ? ' checked' : ''}> Toda la jornada</label>
  <div class="f2"><div><label for="fa_cli">Cliente</label>${selClientes(a.clienteSigla, 'fa_cli')}</div><div><label for="fa_proy">Proyecto</label>${selProyectos(a.proyectoId, 'fa_proy').replace('</select>', '<option value="__nuevo">＋ Crear proyecto nuevo…</option></select>')}</div></div>
  <div id="fa_np" class="card" hidden><b>Nuevo proyecto</b><div class="f3"><div><label for="fa_nps">Sigla</label><input id="fa_nps" list="siglas2" style="text-transform:uppercase" placeholder="QFC"><datalist id="siglas2">${Object.keys(clientes()).sort().map(s => `<option value="${esc(s)}">`).join('')}</datalist></div><div><label for="fa_npn">Número</label><input id="fa_npn" inputmode="numeric" placeholder="124"></div><div><label for="fa_npt">Tipo</label><select id="fa_npt">${L.TIPOS_PROYECTO.map(t => `<option>${esc(t)}</option>`).join('')}</select></div></div><label for="fa_npd">Descripción</label><input id="fa_npd" placeholder="Qué se va a hacer"><p class="small muted">Se crea con el checklist y las etapas del modelo de su tipo, y queda ligado a esta actividad.</p></div>
  <label for="fa_lugar">Lugar / dirección</label><input id="fa_lugar" value="${esc(a.lugar || '')}" placeholder="Dirección o sede del cliente">
  <div class="asig"><div class="asig-t">Asignación <small>(se bloquea en ese horario)</small></div>
    <div class="asig-g"><b>Equipo de trabajo</b>${chkRecursos(a.recursos, 'fa_rec', ['equipo'])}</div>
    <div class="asig-g"><b>Personal</b><div class="chks">${chkRecursos(a.recursos, 'fa_rec', ['persona']).replace(/<div class="chks-t">[^<]*<\/div>|<\/?div[^>]*>/g, '')}${chkPersonas(a.personas, 'fa_per', a.fecha, true).replace(/^<div class="chks">|<\/div>$/g, '')}</div></div>
    <div class="asig-g"><b>Vehículo y herramientas</b>${chkRecursos(a.recursos, 'fa_rec', ['vehiculo', 'herramienta'])}</div></div>
  <label for="fa_ins">Instrucciones para el equipo <small>(se ven en la programación pública)</small></label><textarea id="fa_ins" rows="2">${esc(a.instrucciones || '')}</textarea>
  <label for="fa_not">Notas internas <small>(solo administradores)</small></label><textarea id="fa_not" rows="2">${esc(a.notas || '')}</textarea>
  <div id="fa_rev"></div>
  <div class="fila-btn">${id ? `<button class="btn d" data-on="borrarAct" data-arg="${id}">Eliminar</button><a class="btn" target="_blank" rel="noopener" href="${gcal(a)}">${icon('bell')} Alarma en Google Calendar</a>` : ''}<span class="sp"></span><button class="btn" data-on="cerrar">Cancelar</button><button class="btn p" data-on="guardarAct">Guardar</button></div>`, true);
  ['fa_fecha', 'fa_ini', 'fa_fin', 'fa_jor', 'fa_cli', 'fa_estado'].forEach(k => $('#' + k).addEventListener('change', revisarAct));
  $('#hoja').onchange = e => { if (e.target.name === 'fa_rec' || e.target.name === 'fa_per') revisarAct(); };
  $('#fa_cli').addEventListener('change', () => { const c = clientes()[$('#fa_cli').value]; const l = $('#fa_lugar'); if (l && (!l.value.trim() || l.value === l.dataset.auto)) { l.value = l.dataset.auto = c ? [c.direccion, c.ciudad].filter(Boolean).join(', ') || c.ubicacion || '' : ''; } });
  $('#fa_proy').addEventListener('change', () => { const nv = $('#fa_proy').value === '__nuevo'; $('#fa_np').hidden = !nv; if (nv) { if (!$('#fa_nps').value) $('#fa_nps').value = $('#fa_cli').value; $('#fa_nps').focus(); } const p = proy($('#fa_proy').value); if (p) { if (!$('#fa_cli').value) $('#fa_cli').value = p.sigla; if (!$('#fa_lugar').value) $('#fa_lugar').value = p.lugar || ''; } revisarAct(); });
  revisarAct();
}
function leerAct() {
  const prev = actCtx.id ? S.data.actividades.get(actCtx.id) : {};
  const fecha = $('#fa_fecha').value, jc = $('#fa_jor').checked, j = L.jornada(fecha) || ['06:30', '14:30'];
  let ini = $('#fa_ini').value, fin = $('#fa_fin').value;
  if (jc) { ini = j[0]; fin = j[1]; } else if (ini && !fin) fin = fromMin(Math.min(1439, toMin(ini) + 60));
  const estado = $('#fa_estado').value;
  return { ...prev, id: actCtx.id || uid('act'), tipo: $('#fa_tipo').value, estado, titulo: $('#fa_tit').value.trim(), fecha, inicio: ini, fin, jornadaCompleta: jc,
    clienteSigla: $('#fa_cli').value, proyectoId: $('#fa_proy').value, lugar: $('#fa_lugar').value.trim(), recursos: marcados('fa_rec'), personas: marcados('fa_per'),
    instrucciones: $('#fa_ins').value.trim(), notas: $('#fa_not').value.trim(), creado: prev.creado || new Date().toISOString(), creadoPor: prev.creadoPor || S.email,
    venceProvisional: estado === 'provisional' ? (prev.estado === 'provisional' && prev.venceProvisional ? prev.venceProvisional : ymd(addDays(new Date(), 3))) : null };
}
function revisarAct() {
  const a = leerAct(), box = $('#fa_rev'); if (!box) return {};
  const out = []; let bloqueo = false;
  if (a.fecha && (a.inicio || a.jornadaCompleta) && a.estado !== 'cancelada') {
    const c = L.conflictos(a, arr('actividades'));
    if (c.length) { bloqueo = true; out.push(`<div class="aviso mal"><div><b>Espacio ocupado. No se puede guardar así.</b>${c.map(x => `<div>• ${esc(x.act.titulo)} · ${fmt12(fromMin(L.rangoAct(x.act)[0]))}–${fmt12(fromMin(L.rangoAct(x.act)[1]))}${x.act.estado === 'provisional' ? ' (provisional)' : ''} — ocupa: ${[...x.recursos.map(recNombre), ...x.personas.map(persona)].map(esc).join(', ')}</div>`).join('')}<div class="small">Cambia la hora, la fecha o los recursos.</div></div></div>`); }
    if (!bloqueo) {
      const libres = horasLibresRec(a);
      if (!a.recursos.length && !a.personas.length) out.push('<div class="aviso warn">Sin recursos seleccionados: esta actividad no bloquea ningún espacio.</div>');
      const fh = L.fueraDeHorario(a.fecha, a.jornadaCompleta ? null : a.inicio, a.fin);
      if (fh) out.push(`<div class="aviso warn"><label class="chk"><input type="checkbox" id="fa_okfh"> ${L.esFestivo(a.fecha) ? 'Es festivo (' + esc(L.esFestivo(a.fecha)) + ')' : !L.jornada(a.fecha) ? 'Es domingo' : 'Está fuera del horario laboral'}. Confirmo que se agenda así.</label></div>`);
      const z = L.avisosZona(a, arr('actividades'), clientes());
      if (z.length) out.push(`<div class="aviso ${z.some(x => x.fuerte) ? 'mal' : 'warn'}"><label class="chk"><input type="checkbox" id="fa_okz"> Ese día ya hay compromisos en otra zona: ${z.map(x => esc(x.act.titulo) + ' (' + L.ZONA_CORTA[x.zona] + ')').join(', ')}. Verifica el tiempo de traslado. Confirmo.</label></div>`);
      if (libres) out.push(libres);
    } else { const l = horasLibresRec(a); if (l) out.push(l); }
  }
  const ok = { fa_okfh: $('#fa_okfh') && $('#fa_okfh').checked, fa_okz: $('#fa_okz') && $('#fa_okz').checked };
  box.innerHTML = out.join('');
  for (const k in ok) if (ok[k] && $('#' + k)) $('#' + k).checked = true;
  return { a, bloqueo };
}
function horasLibresRec(a) {
  const j = L.jornada(a.fecha); if (!j || !(a.recursos.length || a.personas.length)) return '';
  const dur = a.jornadaCompleta ? toMin(j[1]) - toMin(j[0]) : (toMin(a.fin) - toMin(a.inicio)) || 60;
  const otras = arr('actividades').filter(o => o.id !== a.id && o.fecha === a.fecha && o.estado !== 'cancelada' && [...(o.recursos || []), ...(o.personas || [])].some(x => a.recursos.includes(x) || a.personas.includes(x))).map(L.rangoAct);
  const sug = []; for (let m = toMin(j[0]); m + dur <= toMin(j[1]) && sug.length < 4; m += 30) if (!otras.some(([s, e]) => m < e && s < m + dur)) { if (!sug.length || m - toMin(sug[sug.length - 1]) >= dur) sug.push(fromMin(m)); }
  return sug.length && !a.jornadaCompleta ? `<div class="small muted">Horas libres para estos recursos: ${sug.map(s => `<button class="btn s slot" data-on="ponerHora" data-arg="${s}|${dur}">${fmt12(s)}</button>`).join(' ')}</div>` : '';
}
async function guardarAct() {
  const { a, bloqueo } = revisarAct();
  if (!a.titulo) return toast('Escribe un título', 'mal');
  if (!(a.instrucciones || '').trim() && a.estado !== 'cancelada') return toast('Escribe las instrucciones para el equipo', 'mal');
  if (!a.fecha) return toast('Elige la fecha', 'mal');
  if (!a.jornadaCompleta && !a.inicio) return toast('Indica la hora de inicio o marca "Toda la jornada"', 'mal');
  if (toMin(a.fin) <= toMin(a.inicio)) return toast('La hora final debe ser después de la inicial', 'mal');
  if (bloqueo) return toast('Ese espacio está ocupado. Revisa el aviso en rojo.', 'mal');
  if ($('#fa_okfh') && !$('#fa_okfh').checked) return toast('Confirma que se agenda fuera de horario', 'mal');
  if ($('#fa_okz') && !$('#fa_okz').checked) return toast('Confirma el aviso de zonas', 'mal');
  a.fueraHorario = L.fueraDeHorario(a.fecha, a.jornadaCompleta ? null : a.inicio, a.fin);
  let np = null;
  if (a.proyectoId === '__nuevo') {
    const sg = $('#fa_nps').value.trim().toUpperCase().replace(/\s+/g, ''), n = $('#fa_npn').value.trim(), codigo = sg + '-' + n, tipo = $('#fa_npt').value;
    if (!sg || !n) return toast('Escribe la sigla y el número del proyecto nuevo', 'mal');
    if (arr('proyectos').some(p => p.codigo === codigo)) return toast('Ya existe un proyecto ' + codigo, 'mal');
    const [mc, me] = L.modeloPorTipo(tipo), ck = modelosDe('checklist')[mc] || [], et = modelosDe('etapas')[me] || [];
    np = { id: uid('pr'), sigla: sg, numero: n, codigo, tipo, descripcion: $('#fa_npd').value.trim(), lugar: a.lugar, fechaInicio: a.fecha, diasEstimados: 1, fechaPactada: '', estado: 'activo', creado: new Date().toISOString(), etapas: et.map(e => ({ n: e, estado: e === 'Propuesta' ? 'hecho' : 'pendiente' })), checklist: ck.map(t => ({ id: uid('ck'), texto: t, hecho: false })), faltantes: [], materiales: [], bitacora: [], atrasos: [] };
    a.proyectoId = np.id; if (!a.clienteSigla) a.clienteSigla = sg;
  }
  closeModal();
  await seguro(async () => {
    if (np) { const ops = [{ col: 'proyectos', obj: np }]; if (!S.data.clientes.get(np.sigla)) ops.push({ col: 'clientes', obj: { id: np.sigla, sigla: np.sigla, nombre: np.sigla, zona: '', grupo: '' } }); await lote(ops); }
    await guardar('actividades', a); sincCalendario(a);
    if (actCtx.pre.bandejaId) await actualizar('bandeja', actCtx.pre.bandejaId, { estado: 'programado', actividadId: a.id, fechaProgramada: a.fecha });
  }, a.estado === 'provisional' ? 'Reserva provisional guardada (vence en 3 días)' : 'Actividad guardada');
}
function sincCalendario(a) { // reuniones, visitas y pendientes de la Agenda → Google Calendar del administrador, con recordatorio
  if (!esAdmin() || S.modo !== 'firebase' || !driveUrl()) return;
  if (a.tipo === 'obra' || a.estado === 'cancelada') { if (a.calId) drive('agenda', { borrar: true, calId: a.calId }).then(() => actualizar('actividades', a.id, { calId: '' })).catch(() => {}); return; }
  const j = L.jornada(a.fecha) || ['06:30', '14:30'], ini = a.jornadaCompleta ? j[0] : a.inicio, fin = a.jornadaCompleta ? j[1] : a.fin;
  drive('agenda', { calId: a.calId || '', titulo: a.titulo, inicio: a.fecha + 'T' + ini + ':00-05:00', fin: a.fecha + 'T' + fin + ':00-05:00', lugar: a.lugar || '', descripcion: [a.instrucciones, (a.personas || []).map(persona).join(', ')].filter(Boolean).join('\n') })
    .then(r => { if (r.calId && r.calId !== a.calId) actualizar('actividades', a.id, { calId: r.calId }); }).catch(e => console.warn('calendario', e));
}
function gcal(a) {
  const f = a.fecha.replace(/-/g, ''), [s, e] = L.rangoAct(a);
  const t = m => fromMin(m).replace(':', '') + '00';
  return 'https://calendar.google.com/calendar/render?action=TEMPLATE&text=' + encodeURIComponent(a.titulo) + '&dates=' + f + 'T' + t(s) + '/' + f + 'T' + t(e) + '&ctz=America/Bogota' + (a.lugar ? '&location=' + encodeURIComponent(a.lugar) : '') + '&details=' + encodeURIComponent([a.clienteSigla && cliNombre(a.clienteSigla), a.instrucciones].filter(Boolean).join('\n'));
}

/* ================= ¿ESTOY LIBRE? ================= */
function libre(f) {
  f = f || hoy();
  const acts = actsDia(f), j = L.jornada(f), fest = L.esFestivo(f);
  const eqs = recursos().filter(r => r.tipo === 'equipo' || r.tipo === 'vehiculo' || r.id === 'yo');
  const yoActs = acts.filter(a => (a.recursos || []).includes('yo'));
  let huecos = '';
  if (j) { const busy = yoActs.map(L.rangoAct).sort((a, b) => a[0] - b[0]); let c = toMin(j[0]); const out = []; for (const [s, e] of busy) { if (s - c >= 45) out.push([c, s]); c = Math.max(c, e); } if (toMin(j[1]) - c >= 45) out.push([c, toMin(j[1])]); huecos = out.map(([s, e]) => fmt12(fromMin(s)) + ' – ' + fmt12(fromMin(e))).join(' · ') || 'ninguno'; }
  const zonas = [...new Set(acts.map(a => a.clienteSigla && (S.data.clientes.get(a.clienteSigla) || {}).zona).filter(Boolean))];
  openModal(`<h2>¿Estoy libre?</h2><label for="lb_f">Fecha</label><input type="date" id="lb_f" value="${f}">
  <div class="libre-res">
    <div class="big ${fest || !j ? 'mal' : acts.length ? '' : 'ok'}">${fest ? 'Festivo · ' + esc(fest) : !j ? 'Domingo · no laboral' : fechaLarga(f)}</div>
    ${j ? `<p>Tus horas libres: <b>${huecos}</b></p>` : ''}
    ${zonas.length ? `<p class="small">Ese día ya tienes compromisos en: <b>${zonas.map(z => L.ZONA_CORTA[z] || z).join(', ')}</b></p>` : ''}
    ${eqs.map(r => { const a = acts.filter(x => (x.recursos || []).includes(r.id)); return `<div class="eq"><b>${esc(r.nombre)}</b>${a.length ? a.map(x => `<span class="chip t-${x.tipo}${x.estado === 'provisional' ? ' prov' : ''}">${x.jornadaCompleta ? 'Jornada' : fmt12(x.inicio)} · ${esc(x.titulo)}</span>`).join('') : '<span class="ok-t">Libre</span>'}</div>`; }).join('')}
  </div>
  <div class="fila-btn"><button class="btn" data-on="cerrar">Cerrar</button><span class="sp"></span><button class="btn" data-on="irDia" data-arg="${f}">Ver en ejecución</button><button class="btn p" data-on="nuevaActFecha" data-arg="${f}">Apartar provisional</button></div>`);
  $('#lb_f').addEventListener('change', e => libre(e.target.value || hoy()));
}

/* ================= BANDEJA ================= */
function capturar() {
  openModal(`<h2>Nota rápida</h2><p class="small muted">Anótalo ya, sin fecha. Luego lo programas desde la bandeja.</p>
  <textarea id="bq_t" rows="3" placeholder="Qué te pidieron, quién y para cuándo"></textarea>
  <div class="f2"><div><label for="bq_s">¿Quién lo pidió?</label><select id="bq_s">${Object.entries(L.SOLICITANTES).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select></div><div><label for="bq_c">Cliente</label>${selClientes('', 'bq_c')}</div></div>
  <div class="fila-btn"><span class="sp"></span><button class="btn" data-on="cerrar">Cancelar</button><button class="btn p" data-on="guardarNota">Guardar en bandeja</button></div>`);
}
async function guardarNota() {
  const t = $('#bq_t').value.trim(); if (!t) return toast('Escribe la nota', 'mal');
  const o = { id: uid('bd'), texto: t, solicitante: $('#bq_s').value, clienteSigla: $('#bq_c').value, estado: 'pendiente', creado: new Date().toISOString(), creadoPor: S.email };
  closeModal(); await seguro(() => guardar('bandeja', o), 'Guardado en la bandeja');
}
function vBandeja() {
  const items = bandejaArr().sort((a, b) => (a.creado || '').localeCompare(b.creado || ''));
  const pend = items.filter(b => b.estado === 'pendiente'), hechos = items.filter(b => b.estado !== 'pendiente').reverse().slice(0, 25);
  return `<div class="barra"><h1 class="tit-v">Bandeja</h1><span class="sp"></span><button class="btn p" data-on="capturar">${icon('plus')} Nota rápida</button></div>
  <p class="muted small">Todo lo que te piden y aún no tiene fecha. Meta: bandeja en cero antes de la 1:30 pm.</p>
  ${pend.length ? pend.map(b => `<div class="card item-b"><div class="ib-t">${esc(b.texto)}</div><div class="meta">${L.SOLICITANTES[b.solicitante] || ''}${b.clienteSigla ? ' · ' + esc(cliNombre(b.clienteSigla)) : ''} · ${tiempoRel(b.creado)}</div>
    <div class="fila-btn"><button class="btn s p" data-on="programarNota" data-arg="${b.id}">Programar</button><button class="btn s" data-on="provisionalNota" data-arg="${b.id}">Provisional</button><button class="btn s" data-on="estadoNota" data-arg="${b.id}|hecho">Ya está hecho</button><button class="btn s" data-on="estadoNota" data-arg="${b.id}|descartado">Descartar</button></div></div>`).join('') : '<div class="aviso ok">Bandeja en cero.</div>'}
  ${hechos.length ? `<h3>Recientes</h3>${hechos.map(b => `<div class="item-r"><span class="tag">${b.estado === 'programado' ? 'Programado' : b.estado === 'hecho' ? 'Hecho' : 'Descartado'}</span> ${esc(b.texto)} ${b.fechaProgramada ? `<a class="lnk" href="#despacho/${b.fechaProgramada}">${fechaCorta(b.fechaProgramada)}</a>` : ''}</div>`).join('')}` : ''}`;
}

/* ================= STARLINK: bitácora de servicios eventuales ================= */
const SL_MIN = { Antioquia: 320000 }; // precio mínimo acordado; Cundinamarca sigue en negociación
const SL_DEPTOS = ['Antioquia', 'Cundinamarca'];
const SL_TIPOS = { instalacion: 'Instalación', reubicacion: 'Reubicación', soporte: 'Soporte / visita técnica', desinstalacion: 'Desinstalación', otro: 'Otro' };
const SL_EST = { solicitado: 'Solicitado', programado: 'Programado', ejecutado: 'Ejecutado', facturado: 'Facturado', pagado: 'Pagado', cancelado: 'Cancelado' };
const SL_COSTOS = [['cTransporte', 'Transporte / viáticos'], ['cMateriales', 'Materiales'], ['cTecnico', 'Pago técnico'], ['cOtros', 'Otros']];
const pesos = n => '$' + Math.round(Number(n) || 0).toLocaleString('es-CO');
const slCosto = r => SL_COSTOS.reduce((t, [k]) => t + (Number(r[k]) || 0), 0);
const slUtil = r => (Number(r.valor) || 0) - slCosto(r);
const slCobra = r => ['ejecutado', 'facturado', 'pagado'].includes(r.estado);
const servStar = () => arr('bandeja').filter(b => b.clase === 'starlink').sort((a, b) => (b.fecha || '').localeCompare(a.fecha || '') || (b.creado || '').localeCompare(a.creado || ''));
function slFiltrados() {
  return servStar().filter(r => (!st.slMes || (r.fecha || '').startsWith(st.slMes)) && (!st.slEst || r.estado === st.slEst) && (!st.slDep || r.depto === st.slDep));
}
function vStarlink() {
  if (st.slMes === undefined) st.slMes = mesStr(new Date());
  const todos = servStar(), L2 = slFiltrados(), cob = L2.filter(slCobra);
  const meses = [...new Set(todos.map(r => (r.fecha || '').slice(0, 7)).filter(Boolean).concat(mesStr(new Date())))].sort().reverse();
  const porCobrar = todos.filter(r => (r.estado === 'ejecutado' || r.estado === 'facturado') && (!st.slDep || r.depto === st.slDep)); // todos los meses
  const bajo = L2.filter(r => SL_MIN[r.depto] && Number(r.valor) < SL_MIN[r.depto]);
  const sel = (id, val, ops, todosTxt) => `<select id="${id}" data-sl="1"><option value="">${todosTxt}</option>${ops.map(([k, v]) => `<option value="${k}"${val === k ? ' selected' : ''}>${v}</option>`).join('')}</select>`;
  return `<div class="barra"><h1 class="tit-v">Starlink</h1><span class="sp"></span><button class="btn" data-on="slCSV">Exportar</button><button class="btn p" data-on="editStar">${icon('plus')} Nuevo servicio</button></div>
  <p class="muted small">Servicios eventuales. Precio mínimo en Antioquia: <b>${pesos(SL_MIN.Antioquia)}</b>. Cundinamarca: tarifa en negociación.</p>
  <div class="sl-fil">${sel('sl_mes', st.slMes, meses.map(m => [m, MESES[Number(m.slice(5)) - 1] + ' ' + m.slice(0, 4)]), 'Todos los meses')}${sel('sl_est', st.slEst || '', Object.entries(SL_EST), 'Todos los estados')}${sel('sl_dep', st.slDep || '', SL_DEPTOS.map(d => [d, d]), 'Todos los departamentos')}</div>
  <div class="kpis"><div><b>${L2.filter(r => r.estado !== 'cancelado').length}</b><span>Servicios</span></div><div><b>${pesos(cob.reduce((t, r) => t + (Number(r.valor) || 0), 0))}</b><span>Ingresos (ejecutados)</span></div><div><b>${pesos(cob.reduce((t, r) => t + slUtil(r), 0))}</b><span>Utilidad</span></div><div><b class="${porCobrar.length ? 'txt-mal' : ''}">${pesos(porCobrar.reduce((t, r) => t + (Number(r.valor) || 0), 0))}</b><span>Por cobrar · todo (${porCobrar.length})</span></div></div>
  ${bajo.length ? `<div class="aviso warn">${bajo.length} servicio(s) por debajo del precio mínimo.</div>` : ''}
  ${L2.length ? L2.map(r => `<button class="card sl-it" data-on="editStar" data-arg="${r.id}">
    <div class="sl-a"><span class="tag ${r.estado === 'pagado' ? 'ok' : r.estado === 'cancelado' ? '' : r.estado === 'solicitado' ? 'warn' : ''}">${SL_EST[r.estado] || r.estado}</span><b>${esc(r.cliente || 'Sin cliente')}</b><span class="muted">${r.fecha ? fechaCorta(r.fecha) : 'Sin fecha'} · ${esc(r.municipio || '')}${r.municipio ? ', ' : ''}${esc(r.depto || '')}</span></div>
    <div class="sl-b"><span>${SL_TIPOS[r.tipo] || ''}${r.tecnico ? ' · ' + esc(persona(r.tecnico)) : ''}${r.solicitante ? ' · pedido por ' + esc(r.solicitante) : ''}</span><span class="sp"></span><b class="${SL_MIN[r.depto] && Number(r.valor) < SL_MIN[r.depto] ? 'txt-mal' : ''}">${pesos(r.valor)}</b><small class="${slUtil(r) < 0 ? 'txt-mal' : 'muted'}">utilidad ${pesos(slUtil(r))}</small></div></button>`).join('') : '<p class="muted">No hay servicios con este filtro.</p>'}`;
}
function editStar(id) {
  if (!esAdmin()) return;
  const r = id ? { ...S.data.bandeja.get(id) } : { fecha: hoy(), depto: 'Antioquia', tipo: 'instalacion', estado: 'solicitado', valor: SL_MIN.Antioquia };
  const opt = (o, v) => Object.entries(o).map(([k, t]) => `<option value="${k}"${v === k ? ' selected' : ''}>${t}</option>`).join('');
  const tecs = usuarios();
  openModal(`<h2>${id ? 'Servicio Starlink' : 'Nuevo servicio Starlink'}</h2>
  <div class="f3"><div><label for="sl_fecha">Fecha del servicio</label><input type="date" id="sl_fecha" value="${r.fecha || ''}"></div><div><label for="sl_tipo">Tipo</label><select id="sl_tipo">${opt(SL_TIPOS, r.tipo)}</select></div><div><label for="sl_estado">Estado</label><select id="sl_estado">${opt(SL_EST, r.estado)}</select></div></div>
  <div class="f2"><div><label for="sl_sol">Quién lo solicita</label><input id="sl_sol" value="${esc(r.solicitante || '')}" placeholder="Empresa o persona que envía el servicio"></div><div><label for="sl_cli">Cliente final</label><input id="sl_cli" value="${esc(r.cliente || '')}" placeholder="Nombre del cliente"></div></div>
  <div class="f3"><div><label for="sl_tel">Teléfono</label><input id="sl_tel" type="tel" value="${esc(r.telefono || '')}"></div><div><label for="sl_mun">Municipio</label><input id="sl_mun" value="${esc(r.municipio || '')}" placeholder="Medellín, Rionegro…"></div><div><label for="sl_dep">Departamento</label><select id="sl_dep">${SL_DEPTOS.map(d => `<option${r.depto === d ? ' selected' : ''}>${d}</option>`).join('')}</select></div></div>
  <label for="sl_dir">Dirección / sitio</label><input id="sl_dir" value="${esc(r.direccion || '')}" placeholder="Dirección, vereda o finca">
  <div class="f2"><div><label for="sl_tec">Técnico</label><select id="sl_tec"><option value="">Sin asignar</option>${tecs.map(u => `<option value="${u.id}"${r.tecnico === u.id ? ' selected' : ''}>${esc(u.nombre || u.id)}</option>`).join('')}</select></div><div><label for="sl_kit">Kit / serial Starlink</label><input id="sl_kit" value="${esc(r.kit || '')}" placeholder="Número de kit o serial"></div></div>
  <div class="sl-dinero"><div><label for="sl_valor">Valor cobrado</label><input id="sl_valor" type="number" min="0" step="1000" value="${r.valor || ''}"><small id="sl_min" class="muted"></small></div>
  ${SL_COSTOS.map(([k, t]) => `<div><label for="sl_${k}">${t}</label><input id="sl_${k}" type="number" min="0" step="1000" value="${r[k] || ''}"></div>`).join('')}
  <div class="sl-ut"><span>Utilidad</span><b id="sl_ut"></b></div></div>
  <div class="f2"><div><label for="sl_fac">N.º factura</label><input id="sl_fac" value="${esc(r.factura || '')}"></div><div><label for="sl_pago">Fecha de pago</label><input type="date" id="sl_pago" value="${r.fechaPago || ''}"></div></div>
  <label for="sl_not">Notas</label><textarea id="sl_not" rows="3">${esc(r.notas || '')}</textarea>
  ${r.fechaProgramada ? `<p class="muted small">En la agenda: <a class="lnk" href="#despacho/${r.fechaProgramada}">${fechaCorta(r.fechaProgramada)}</a></p>` : ''}
  <div class="fila-btn">${id ? `<button class="btn d" data-on="borrarStar" data-arg="${id}">Eliminar</button>` : ''}${r.actividadId ? '' : `<button class="btn" data-on="agendarStar" data-arg="${id || ''}">${icon('cal')} Guardar y agendar</button>`}<span class="sp"></span><button class="btn" data-on="cerrar">Cancelar</button><button class="btn p" data-on="guardarStar" data-arg="${id || ''}">Guardar</button></div>`, true);
  const calc = () => { if (!$('#sl_ut')) return; const v = slLeer(); $('#sl_ut').textContent = pesos(slUtil(v)); $('#sl_ut').className = slUtil(v) < 0 ? 'txt-mal' : ''; const m = SL_MIN[v.depto]; $('#sl_min').textContent = m ? (Number(v.valor) < m ? 'Por debajo del mínimo (' + pesos(m) + ')' : 'Mínimo ' + pesos(m)) : 'Tarifa en negociación'; $('#sl_min').className = m && Number(v.valor) < m ? 'txt-mal' : 'muted'; };
  $('#hoja').oninput = $('#hoja').onchange = () => { if ($('#sl_ut')) calc(); }; calc();
}
function slLeer() {
  const g = k => ($('#sl_' + k) || {}).value || '', n = k => Number(g(k)) || 0;
  const o = { fecha: g('fecha'), tipo: g('tipo'), estado: g('estado'), solicitante: g('sol').trim(), cliente: g('cli').trim(), telefono: g('tel').trim(), municipio: g('mun').trim(), depto: g('dep'), direccion: g('dir').trim(), tecnico: g('tec'), kit: g('kit').trim(), valor: n('valor'), factura: g('fac').trim(), fechaPago: g('pago'), notas: g('not').trim() };
  SL_COSTOS.forEach(([k]) => o[k] = n(k)); return o;
}
async function guardarStar(id) {
  const v = slLeer();
  if (!v.cliente) return toast('Escribe el cliente', 'mal');
  if (!v.fecha) return toast('Pon la fecha del servicio', 'mal');
  const m = SL_MIN[v.depto]; if (m && v.valor < m && v.estado !== 'cancelado') return toast('El valor no puede ser menor al mínimo de ' + pesos(m), 'mal');
  if (v.estado === 'pagado' && !v.fechaPago) v.fechaPago = hoy();
  const prev = id ? S.data.bandeja.get(id) : null;
  const r = { ...(prev || { id: uid('sl'), creado: new Date().toISOString() }), ...v, clase: 'starlink', texto: 'Starlink · ' + v.cliente };
  await guardar('bandeja', r); return r;
}
/* ================= PROYECTOS ================= */
function avance(p) { const c = p.checklist || []; return c.length ? Math.round(c.filter(x => x.hecho).length / c.length * 100) : 0; }
function etapaActual(p) { if (!(p.etapas || []).length) return 'Sin etapas'; const e = p.etapas.find(x => x.estado === 'pendiente'); return e ? e.n : 'Completado'; }
function atraso(p) {
  if (p.estado !== 'activo') return '';
  const t = hoy();
  if (p.fechaPactada && p.fechaPactada < t && etapaActual(p) !== 'Completado') return 'pasó la fecha pactada con el cliente (' + fechaCorta(p.fechaPactada) + ')';
  if (p.fechaInicio && p.diasEstimados) { const fin = L.sumarLaborables(p.fechaInicio, Number(p.diasEstimados)); const ej = (p.etapas || []).find(e => e.n === 'Ejecución'); if (fin < t && ej && ej.estado === 'pendiente') return `ejecución atrasada ${L.diasLaborablesEntre(L.ymd(addDays(parseD(fin), 1)), t)} día(s) laborable(s)`; }
  return '';
}
function vProyectos() {
  let ps = arr('proyectos');
  if (st.filtro === 'activos') ps = ps.filter(p => p.estado === 'activo'); else if (st.filtro === 'cerrados') ps = ps.filter(p => p.estado !== 'activo');
  if (st.tipoF) ps = ps.filter(p => p.tipo === st.tipoF);
  if (st.q) { const q = st.q.toLowerCase(); ps = ps.filter(p => (p.codigo + ' ' + p.descripcion + ' ' + p.tipo + ' ' + cliNombre(p.sigla)).toLowerCase().includes(q)); }
  ps.sort((a, b) => (atraso(b) ? 1 : 0) - (atraso(a) ? 1 : 0) || (a.fechaInicio || '9').localeCompare(b.fechaInicio || '9'));
  return `${esAdmin() ? '' : cardJornada()}<div class="barra"><h1 class="tit-v">Proyectos</h1><span class="sp"></span>${esAdmin() ? `<button class="btn p" data-on="nuevoProy">${icon('plus')} Nuevo proyecto</button>` : ''}</div>
  <div class="barra filtros"><div class="seg">${[['activos', 'Activos'], ['cerrados', 'Finalizados'], ['todos', 'Todos']].map(([k, v]) => `<button class="${st.filtro === k ? 'on' : ''}" data-on="filtroP" data-arg="${k}">${v}</button>`).join('')}</div>
  <select data-change="tipoF" aria-label="Tipo"><option value="">Todos los tipos</option>${L.TIPOS_PROYECTO.map(t => `<option${st.tipoF === t ? ' selected' : ''}>${t}</option>`).join('')}</select>
  <input type="search" placeholder="Buscar código, cliente…" value="${esc(st.q)}" data-input="buscarP" aria-label="Buscar"></div>
  <div class="grid-p">${ps.map(p => { const av = avance(p), at = atraso(p), dias = p.fechaInicio && p.fechaInicio <= hoy() ? L.diasLaborablesEntre(p.fechaInicio, hoy()) : 0; return `<a class="card proy${at ? ' atrasado' : ''}" href="#proyecto/${p.id}">
    <div class="p-top"><span class="codigo">${esc(p.codigo)}</span>${p.estado === 'finalizado' ? `<span class="tag ok">Finalizado${p.fechaFin ? ' ' + fechaCorta(p.fechaFin) : ''}</span>` : ''}<span class="tag">${esc(p.tipo)}</span>${(S.data.clientes.get(p.sigla) || {}).grupo === 'GHT' ? '<span class="tag ght">GHT</span>' : ''}</div>
    <div class="p-desc">${esc(p.descripcion || cliNombre(p.sigla))}</div>
    <div class="meta">${esc(cliNombre(p.sigla))}${p.lugar ? ' · ' + esc(p.lugar) : ''}</div>
    <div class="barra-av"><i style="width:${av}%"></i></div>
    <div class="p-pie"><span>${av}% checklist</span><span>${esc(etapaActual(p))}</span><span>${p.diasEstimados ? `Día ${dias}/${p.diasEstimados}` : ''}</span></div>
    ${at ? `<div class="aviso mal s">${esc(at)}</div>` : ''}</a>`; }).join('') || '<p class="vacio">No hay proyectos con este filtro.</p>'}</div>`;
}
function nuevoProy(id) {
  const p = id ? proy(id) : { tipo: L.TIPOS_PROYECTO[1], diasEstimados: 1 };
  openModal(`<h2>${id ? 'Editar proyecto' : 'Nuevo proyecto'}</h2>
  <div class="f3"><div><label for="np_s">Sigla del cliente</label><input id="np_s" list="siglas" value="${esc(p.sigla || '')}" style="text-transform:uppercase" placeholder="QFC"><datalist id="siglas">${Object.keys(clientes()).sort().map(s => `<option value="${esc(s)}">`).join('')}</datalist></div>
  <div><label for="np_n">Número de propuesta</label><input id="np_n" inputmode="numeric" value="${esc(p.numero || '')}" placeholder="124"></div>
  <div><label>Código</label><div class="codigo grande" id="np_cod">${esc(p.codigo || '—')}</div></div></div>
  <label for="np_t">Tipo de proyecto</label><select id="np_t">${L.TIPOS_PROYECTO.map(t => `<option${p.tipo === t ? ' selected' : ''}>${t}</option>`).join('')}</select>
  <label for="np_d">Descripción</label><input id="np_d" value="${esc(p.descripcion || '')}" placeholder="Instalación de 16 cámaras sede norte">
  <label for="np_l">Lugar / dirección</label><input id="np_l" value="${esc(p.lugar || '')}">
  <div class="f3"><div><label for="np_i">Fecha de inicio</label><input type="date" id="np_i" value="${esc(p.fechaInicio || '')}"></div><div><label for="np_de">Días estimados (laborables)</label><input type="number" min="1" id="np_de" value="${esc(p.diasEstimados || 1)}"></div><div><label for="np_fp">Fecha pactada con cliente (opcional)</label><input type="date" id="np_fp" value="${esc(p.fechaPactada || '')}"></div></div>
  ${(() => { const ref = id ? arr('actividades').filter(x => x.proyectoId === id && x.tipo === 'obra' && x.estado !== 'cancelada' && x.fecha >= hoy() && !sinEquipo(x)).sort((x, y) => x.fecha.localeCompare(y.fecha))[0] : null, rr = ref ? ref.recursos || [] : [], eqA = rr.find(r => recTipo(r) === 'equipo') || ''; return `<div class="asig"><div class="asig-t">Equipo de trabajo <small>(opcional · se agenda en todos los días del proyecto)</small></div>
    <div class="asig-g"><b>Equipo</b><select id="np_eq"><option value="">— Asignar después en el Planeador —</option>${recursos().filter(r => r.tipo === 'equipo').map(e => `<option value="${e.id}"${e.id === eqA ? ' selected' : ''}>${esc(e.nombre)}</option>`).join('')}</select></div>
    <div class="asig-g"><b>Personal</b><div class="chks">${chkRecursos(rr.filter(r => recTipo(r) === 'persona'), 'np_rec', ['persona']).replace(/<div class="chks-t">[^<]*<\/div>|<\/?div[^>]*>/g, '')}${chkPersonas(ref ? ref.personas : [], 'np_per', '', true).replace(/^<div class="chks">|<\/div>$/g, '')}</div></div>
    <div class="asig-g"><b>Vehículo, maletas y escaleras</b>${chkRecursos(rr.filter(r => recTipo(r) !== 'equipo'), 'np_rec', ['vehiculo', 'herramienta'])}</div>
    <label for="np_ins">Instrucciones para el equipo</label><textarea id="np_ins" rows="2" placeholder="Obligatorio si asignas equipo">${esc(ref ? ref.instrucciones || '' : '')}</textarea></div>`; })()}
  ${id ? `<label for="np_e">Estado</label><select id="np_e">${[['activo', 'Activo'], ['finalizado', 'Finalizado'], ['cancelado', 'Cancelado']].map(([k, v]) => `<option value="${k}"${p.estado === k ? ' selected' : ''}>${v}</option>`).join('')}</select>` : (() => { const [mc, me] = L.modeloPorTipo(p.tipo); return bloqueLista('checklist', 'npc', mc, modelosDe('checklist')[mc]) + bloqueLista('etapas', 'npe', me, modelosDe('etapas')[me]); })()}
  <div id="np_err"></div>
  <div class="fila-btn">${id ? `<button class="btn d" data-on="borrarProy" data-arg="${id}">Eliminar</button>` : ''}<span class="sp"></span><button class="btn" data-on="cerrar">Cancelar</button><button class="btn p" data-on="guardarProy" data-arg="${id || ''}">Guardar</button></div>`, true);
  const upd = () => { const s = $('#np_s').value.trim().toUpperCase(), n = $('#np_n').value.trim(); $('#np_cod').textContent = s && n ? s + '-' + n : '—'; };
  $('#np_s').addEventListener('input', upd); $('#np_n').addEventListener('input', upd);
  if (!id) {
    enlazarLista('checklist', 'npc'); enlazarLista('etapas', 'npe');
    $('#np_t').addEventListener('change', () => { const [mc, me] = L.modeloPorTipo($('#np_t').value); [['checklist', 'npc', mc], ['etapas', 'npe', me]].forEach(([k, pref, m]) => { const ta = $('#' + pref + '_l'); if (ta.dataset.editado) return; $('#' + pref + '_m').value = m; ponerLista(ta, modelosDe(k)[m]); }); });
  }
}
/* ---------- Checklist y etapas: manuales, con modelos a la mano ---------- */
const LISTAS = { checklist: 'Checklist', etapas: 'Etapas' };
function modelosDe(k) {
  const base = k === 'checklist' ? L.MODELOS_CHECKLIST : L.MODELOS_ETAPAS, propios = cfg('modelos')[k] || {};
  const out = { ...base }; Object.keys(propios).sort().forEach(n => { out['★ ' + n] = propios[n]; }); return out;
}
const lineas = v => [...new Set(String(v || '').split('\n').map(x => x.replace(/^\s*[-•*]\s+/, '').trim()).filter(Boolean))];
function ponerLista(ta, items) { ta.value = (items || []).join('\n'); ta.rows = Math.min(14, Math.max(4, (items || []).length + 1)); ta.dataset.editado = ''; }
function bloqueLista(k, pref, modelo, items) {
  const ms = modelosDe(k), titulo = k === 'checklist' ? 'Ítems del checklist' : 'Etapas del proyecto';
  return `<div class="lista-ed"><div class="f2"><div><label for="${pref}_m">${LISTAS[k]}: modelo</label><select id="${pref}_m">${modelo ? '' : '<option value="">Cargar un modelo…</option>'}${Object.keys(ms).map(n => `<option${n === modelo ? ' selected' : ''}>${esc(n)}</option>`).join('')}</select></div>
    <div class="lista-g"><label class="chk"><input type="checkbox" id="${pref}_g"> Guardar esta lista como modelo</label><input id="${pref}_gn" placeholder="Nombre del modelo" hidden></div></div>
    <label for="${pref}_l">${titulo} <small>(uno por línea: borra, cambia o agrega lo que necesites)</small></label>
    <textarea id="${pref}_l" rows="${Math.min(14, Math.max(4, (items || []).length + 1))}">${esc((items || []).join('\n'))}</textarea></div>`;
}
function enlazarLista(k, pref) {
  const sel = $('#' + pref + '_m'), ta = $('#' + pref + '_l'), g = $('#' + pref + '_g'), gn = $('#' + pref + '_gn');
  ta.addEventListener('input', () => { ta.dataset.editado = '1'; });
  sel.addEventListener('change', () => {
    if (!sel.value) return;
    if (ta.dataset.editado && ta.value.trim() && !confirm('Se reemplazará lo que escribiste por el modelo "' + sel.value + '". ¿Continuar?')) return;
    ponerLista(ta, modelosDe(k)[sel.value]); sucio = true; guardarBorrador();
  });
  g.addEventListener('change', () => { gn.hidden = !g.checked; if (g.checked) gn.focus(); });
}
function modeloPedido(k, pref) { const g = $('#' + pref + '_g'); if (!g || !g.checked) return null; return { k, nombre: $('#' + pref + '_gn').value.trim().replace(/^★\s*/, ''), items: lineas($('#' + pref + '_l').value) }; }
function opModelos(pedidos) { const m = { ...cfg('modelos') }; pedidos.forEach(x => { m[x.k] = { ...(m[x.k] || {}), [x.nombre]: x.items }; }); return { col: 'config', obj: { ...m, id: 'modelos' } }; }
const normT = t => String(t || '').toLowerCase().replace(/\s+/g, ' ').trim();
function editLista(arg) {
  const [pid, k] = arg.split('|'), p = proy(pid); if (!p) return;
  const items = k === 'checklist' ? (p.checklist || []).map(c => c.texto) : (p.etapas || []).map(e => e.n);
  openModal(`<h2>${LISTAS[k]} · ${esc(p.codigo)}</h2>${bloqueLista(k, 'el', '', items)}
  <p class="small muted">${k === 'checklist' ? 'Lo que ya estaba marcado conserva su marca si dejas el mismo texto.' : 'Las etapas ya hechas conservan su estado si dejas el mismo nombre.'}</p>
  <div class="fila-btn"><span class="sp"></span><button class="btn" data-on="cerrar">Cancelar</button><button class="btn p" data-on="guardarLista" data-arg="${pid}|${k}">Guardar</button></div>`, true);
  enlazarLista(k, 'el');
}
async function guardarLista(arg) {
  const [pid, k] = arg.split('|'), p = proy(pid), items = lineas($('#el_l').value), mod = modeloPedido(k, 'el');
  if (mod && !mod.nombre) return toast('Escribe el nombre del modelo', 'mal');
  let val;
  if (k === 'checklist') { const prev = new Map((p.checklist || []).map(c => [normT(c.texto), c])); val = items.map(t => { const c = prev.get(normT(t)); return c ? { ...c, texto: t } : { id: uid('ck'), texto: t, hecho: false }; }); }
  else { const prev = new Map((p.etapas || []).map(e => [normT(e.n), e])); val = items.map(n => { const e = prev.get(normT(n)); return e ? { ...e, n } : { n, estado: 'pendiente' }; }); }
  const ops = [{ col: 'proyectos', obj: { ...p, [k]: val } }]; if (mod) ops.push(opModelos([mod]));
  closeModal(); await seguro(() => lote(ops), LISTAS[k] + ' actualizado' + (mod ? ' y guardado como modelo' : ''));
}
async function guardarProy(id) {
  const s = $('#np_s').value.trim().toUpperCase().replace(/\s+/g, ''), n = $('#np_n').value.trim(), codigo = s + '-' + n;
  if (!s || !n) return toast('Escribe la sigla y el número', 'mal');
  if (arr('proyectos').some(p => p.codigo === codigo && p.id !== id)) return toast('Ya existe un proyecto ' + codigo, 'mal');
  const prev = id ? proy(id) : null, tipo = $('#np_t').value;
  const mods = id ? [] : [modeloPedido('checklist', 'npc'), modeloPedido('etapas', 'npe')].filter(Boolean);
  if (mods.some(m => !m.nombre)) return toast('Escribe el nombre del modelo que quieres guardar', 'mal');
  const p = { ...(prev || {}), id: id || uid('pr'), sigla: s, numero: n, codigo, tipo, descripcion: $('#np_d').value.trim(), lugar: $('#np_l').value.trim(), fechaInicio: $('#np_i').value, diasEstimados: Number($('#np_de').value) || 1, fechaPactada: $('#np_fp').value, estado: id ? $('#np_e').value : 'activo' };
  if (!prev) Object.assign(p, { creado: new Date().toISOString(), etapas: lineas($('#npe_l').value).map(e => ({ n: e, estado: e === 'Propuesta' ? 'hecho' : 'pendiente' })), checklist: lineas($('#npc_l').value).map(t => ({ id: uid('ck'), texto: t, hecho: false })), faltantes: [], materiales: [], bitacora: [], atrasos: [] });
  const ops = [{ col: 'proyectos', obj: p }];
  if (!S.data.clientes.get(s)) ops.push({ col: 'clientes', obj: { id: s, sigla: s, nombre: s, zona: '', grupo: '' } });
  if (mods.length) ops.push(opModelos(mods));
  const cal = opsCalendario(p);
  const eqP = $('#np_eq') ? $('#np_eq').value : '', perP = marcados('np_per'), recP = marcados('np_rec'), insP = ($('#np_ins') ? $('#np_ins').value : '').trim();
  let asignados = 0;
  if (eqP || perP.length || recP.length) {
    if (!insP) return toast('Escribe las instrucciones para el equipo', 'mal');
    const ya = id ? arr('actividades').filter(x => x.proyectoId === id && x.tipo === 'obra' && x.estado !== 'cancelada' && x.fecha >= hoy() && diasProyecto(p).includes(x.fecha) && !cal.borrar.includes(x)) : [];
    const obj = [...cal.ops.map(o => o.obj), ...ya], equipo = { recursos: [...(eqP ? [eqP] : []), ...recP], personas: perP, instrucciones: insP, auto: false };
    obj.forEach(o => Object.assign(o, equipo));
    const otras = arr('actividades').filter(o => !obj.some(y => y.id === o.id)), choques = obj.map(x => ({ x, c: L.conflictos(x, otras) })).filter(z => z.c.length);
    if (choques.length) { $('#np_err').innerHTML = `<div class="aviso mal"><div><b>El equipo no está libre en todos los días:</b>${choques.map(z => `<div>• ${fechaCorta(z.x.fecha)}: ${z.c.map(c => esc(c.act.titulo) + ' (' + [...c.recursos.map(recNombre), ...c.personas.map(persona)].map(esc).join(', ') + ')').join('; ')}</div>`).join('')}<div class="small">Cambia el personal, la fecha de inicio, o deja el equipo para asignarlo en el Planeador.</div></div></div>`; $('#np_err').scrollIntoView({ block: 'center' }); return; }
    ya.forEach(o => ops.push({ col: 'actividades', obj: o })); asignados = obj.length;
  }
  ops.push(...cal.ops);
  closeModal(); await seguro(() => lote(ops), ['Proyecto guardado', cal.resumen, asignados ? `equipo agendado en ${asignados} día(s)` : ''].filter(Boolean).join(' · '));
  for (const a of cal.borrar) await borrar('actividades', a.id).catch(() => {});
  if (!id) ir('proyecto/' + p.id);
}
/* ---------- Días del proyecto → bloques en el calendario ----------
   La fecha de inicio y los días estimados reservan la jornada completa en el calendario (sin equipo).
   El equipo y el personal se asignan después, en Programación, antes de enviarla. Solo se tocan días de hoy en adelante. */
function diasProyecto(p) {
  if (!p.fechaInicio || !p.diasEstimados || p.estado === 'cancelado') return [];
  const out = []; let d = L.esLaborable(p.fechaInicio) ? p.fechaInicio : L.siguienteLaborable(p.fechaInicio);
  while (out.length < Number(p.diasEstimados)) { out.push(d); d = L.siguienteLaborable(d); }
  return out;
}
function opsCalendario(p) {
  const t = hoy(), dias = diasProyecto(p).filter(f => f >= t), ya = arr('actividades').filter(a => a.proyectoId === p.id && a.estado !== 'cancelada');
  const nuevos = dias.filter(f => !ya.some(a => a.fecha === f)).map(f => { const j = L.jornada(f); return { col: 'actividades', obj: { id: uid('act'), tipo: 'obra', estado: 'confirmada', auto: true, titulo: p.codigo + ' · ' + (p.descripcion || p.tipo), fecha: f, inicio: j[0], fin: j[1], jornadaCompleta: true, recursos: [], personas: [], proyectoId: p.id, clienteSigla: p.sigla, lugar: p.lugar || '', instrucciones: '', creado: new Date().toISOString(), creadoPor: S.email } }; });
  const borrar = ya.filter(a => a.tipo === 'obra' && a.fecha >= t && ((!dias.includes(a.fecha) && (a.auto || p.estado === 'cancelado')) || (a.auto && sinEquipo(a) && ya.some(o => o !== a && !o.auto && o.fecha === a.fecha))));
  const resumen = [nuevos.length ? `${nuevos.length} día(s) reservados en el calendario` : '', borrar.length ? `${borrar.length} día(s) liberados` : ''].filter(Boolean).join(' · ');
  return { ops: nuevos, borrar, resumen };
}
async function finalizarProy(id) {
  const p = proy(id); if (!p || !esAdmin()) return;
  const t = hoy(), fut = arr('actividades').filter(a => a.proyectoId === id && a.tipo === 'obra' && a.estado !== 'cancelada' && a.estado !== 'hecha' && a.fecha > t);
  if (!confirm(`¿Finalizar ${p.codigo} hoy?` + (fut.length ? `\nSe liberan ${fut.length} día(s) reservados en el calendario.` : ''))) return;
  await seguro(async () => { await actualizar('proyectos', id, { estado: 'finalizado', fechaFin: t, actualizado: new Date().toISOString(), actualizadoPor: S.email }); for (const a of fut) await borrar('actividades', a.id).catch(() => {}); }, 'Proyecto finalizado' + (fut.length ? ` · ${fut.length} día(s) liberados` : ''));
  evento && evento('completo', 'finalizó el proyecto', p);
}
const sinEquipo = a => !(a.recursos || []).some(r => recTipo(r) === 'equipo') && !(a.personas || []).length;
function editEquipo(aid) {
  const a = S.data.actividades.get(aid); if (!a) return; const p = a.proyectoId ? proy(a.proyectoId) : null;
  const eqs = recursos().filter(r => r.tipo === 'equipo'), eqAct = (a.recursos || []).find(r => recTipo(r) === 'equipo') || '';
  const restantes = p ? arr('actividades').filter(x => x.proyectoId === p.id && x.tipo === 'obra' && x.fecha > a.fecha && x.estado !== 'cancelada').length : 0;
  openModal(`<h2>Equipo de trabajo · ${esc(p ? p.codigo : a.titulo)}</h2><p class="small muted">${fechaLarga(a.fecha)} · ${a.jornadaCompleta ? 'Jornada completa' : fmt12(a.inicio) + ' – ' + fmt12(a.fin)}${p ? ' · ' + esc(cliNombre(p.sigla)) : ''}</p>
  <label for="ee_eq">Equipo</label><select id="ee_eq"><option value="">— Sin equipo —</option>${eqs.map(e => `<option value="${e.id}"${e.id === eqAct ? ' selected' : ''}>${esc(e.nombre)}</option>`).join('')}</select>
  <label>Personal</label>${chkRecursos((a.recursos || []).filter(r => recTipo(r) === 'persona'), 'ee_rec', ['persona'])}${chkPersonas(a.personas, 'ee_per', a.fecha, true)}
  <label>Herramientas y carro</label>${chkRecursos((a.recursos || []).filter(r => recTipo(r) !== 'equipo'), 'ee_rec', ['vehiculo', 'herramienta'])}
  <label for="ee_ins">Instrucciones para el equipo <small>(se ven en la programación)</small></label><textarea id="ee_ins" rows="2">${esc(a.instrucciones || '')}</textarea>
  ${restantes ? `<label class="chk"><input type="checkbox" id="ee_todos"> Aplicar también a los ${restantes} día(s) siguientes del proyecto</label>` : ''}
  <div id="ee_av"></div>
  <div class="fila-btn"><span class="sp"></span><button class="btn" data-on="cerrar">Cancelar</button><button class="btn p" data-on="guardarEquipo" data-arg="${aid}">Guardar equipo</button></div>`, true);
}
async function guardarEquipo(aid) {
  const a = S.data.actividades.get(aid), eq = $('#ee_eq').value, per = marcados('ee_per'), herr = marcados('ee_rec'), ins = $('#ee_ins').value.trim();
  const todos = $('#ee_todos') && $('#ee_todos').checked;
  if (!ins) return toast('Escribe las instrucciones para el equipo', 'mal');
  const objetivo = [a, ...(todos ? arr('actividades').filter(x => x.proyectoId === a.proyectoId && x.tipo === 'obra' && x.fecha > a.fecha && x.estado !== 'cancelada') : [])];
  const nuevos = objetivo.map(x => ({ ...x, recursos: [...(eq ? [eq] : []), ...herr], personas: per, instrucciones: ins, auto: false }));
  const todas = arr('actividades'), choques = nuevos.map(x => ({ x, c: L.conflictos(x, todas.filter(o => !objetivo.some(y => y.id === o.id))) })).filter(z => z.c.length);
  if (choques.length) { $('#ee_av').innerHTML = `<div class="aviso mal"><div><b>No se puede: hay cruces.</b>${choques.map(z => `<div>• ${fechaCorta(z.x.fecha)}: ${z.c.map(c => esc(c.act.titulo) + ' (' + [...c.recursos.map(recNombre), ...c.personas.map(persona)].map(esc).join(', ') + ')').join('; ')}</div>`).join('')}</div></div>`; return; }
  closeModal(); await seguro(() => lote(nuevos.map(o => ({ col: 'actividades', obj: o }))), `Equipo asignado${nuevos.length > 1 ? ' en ' + nuevos.length + ' días' : ''}`);
}
/* ---------- Registro de campo: información levantada + fotos ---------- */
const FT = { pid: null, lista: [], unsub: null, sel: [], cargando: 0 };
function asegurarFotos(pid) {
  if (FT.pid === pid) return; if (FT.unsub) FT.unsub();
  FT.pid = pid; FT.lista = []; FT.sel = [];
  FT.unsub = escucharFotos(pid, l => { FT.lista = l || []; if (st.vista === 'proyecto' && st.proyecto === pid) programarRender(); pasarPendientesADrive(pid); });
}
const BORR_REG = pid => 'ips-reg-' + pid;
/* Fotos en Google Drive (servicio de Apps Script del administrador). La miniatura queda en la base de datos para la galería. */
const driveUrl = () => (cfg('general').driveUrl || '').trim();
async function drive(accion, datos) {
  const url = driveUrl(); if (!url || S.modo !== 'firebase') throw new Error('sin-drive');
  const token = await tokenSesion(); if (!token) throw new Error('sin-sesion');
  const r = await fetch(url, { method: 'POST', body: JSON.stringify({ ...datos, accion, token }) });
  const j = await r.json(); if (!j.ok) throw new Error(j.error || 'Error en Drive'); return j;
}
const nombreFoto = (n, i) => { const d = new Date(), z = x => String(x).padStart(2, '0'); return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())} ${z(d.getHours())}-${z(d.getMinutes())} ${persona(S.email)}${n > 1 ? ' ' + (i + 1) : ''}`; };
let pasando = false;
async function pasarPendientesADrive(pid) { // fotos guardadas sin señal (o antes de conectar Drive): se suben y se quita la copia pesada
  if (pasando || !driveUrl() || !S.online || S.modo !== 'firebase') return;
  const pend = FT.lista.filter(f => f.img && !f.driveId && (esAdmin() || f.por === S.email)); if (!pend.length) return;
  pasando = true;
  try { for (const f of pend) { try { const r = await drive('subir', { proyecto: pid, img: f.img, ext: f.doc ? f.ext : '', nota: f.nota || '', nombre: f.doc ? f.nombreArchivo.replace(/\.[^.]+$/, '') : nombreFoto(1, 0) }); await actualizarFoto(pid, f.id, { driveId: r.id, carpeta: r.carpeta }, true); } catch (e) { console.warn('drive', e); break; } } }
  finally { pasando = false; }
}
const verCache = new Map();
function registroCampo(p) {
  asegurarFotos(p.id);
  let draft = ''; try { draft = localStorage.getItem(BORR_REG(p.id)) || ''; } catch (e) {}
  const mio = f => esAdmin() || f.por === S.email;
  return `<h3>Registro de campo</h3>
    <label for="bt_new" class="small muted">Información levantada, medidas, novedades del día… y las fotos.</label>
    <textarea id="bt_new" rows="4" data-pid="${p.id}" placeholder="Escribe aquí lo que levantaste en sitio">${esc(draft)}</textarea>
    ${FT.sel.length || FT.cargando ? `<div class="galeria sel">${FT.sel.map((f, i) => `<div class="g-it">${f.doc ? `<span class="g-doc">${f.ext ? esc(f.ext.toUpperCase()) : 'DOC'}<small>${esc(f.nombreArchivo || '')}</small></span>` : `<img src="${f.mini}" alt="Foto por guardar ${i + 1}">`}<button class="g-x" data-on="quitarSel" data-arg="${i}" aria-label="Quitar foto">×</button></div>`).join('')}${FT.cargando ? `<div class="g-it g-carga">Procesando ${FT.cargando}…</div>` : ''}</div>` : ''}
    <div class="fila-btn"><label class="btn s">${icon('cam')} Agregar fotos o archivos<input type="file" id="ft_in" accept="image/*,.pdf,.doc,.docx,.xls,.xlsx" multiple hidden data-change="fotosSel"></label><button class="btn s" data-on="abrirDibujo">Dibujar</button><span class="sp"></span>${esAdmin() ? `<button class="btn s p" data-on="guardarRegistro" data-arg="${p.id}">Guardar registro</button>` : ''}</div>
    <h3>Fotos y archivos <span class="muted small">${FT.lista.length}</span>${esAdmin() && (FT.lista.find(f => f.carpeta) || {}).carpeta ? ` <a class="lnk small" target="_blank" rel="noopener" href="${esc(FT.lista.find(f => f.carpeta).carpeta)}">Abrir carpeta en Drive</a>` : ''}</h3>
    ${FT.lista.length ? `<div class="galeria">${FT.lista.map(f => `<button class="g-it" data-on="verFoto" data-arg="${f.id}" title="${esc(f.nombreArchivo || persona(f.por))}">${f.doc ? `<span class="g-doc">${f.ext ? esc(f.ext.toUpperCase()) : 'DOC'}<small>${esc(f.nombreArchivo || '')}</small></span>` : `<img src="${f.mini || f.img}" alt="Foto de ${esc(persona(f.por))}" loading="lazy">`}</button>`).join('')}</div>` : '<p class="vacio">Sin fotos.</p>'}
    <h3>Bitácora</h3>${(p.bitacora || []).slice(-10).reverse().map(b => `<div class="bit"><small>${esc(persona(b.por))} · ${tiempoRel(b.ts)}${b.fotos ? ' · ' + b.fotos + ' foto(s)' : ''}</small>${esc(b.texto)}</div>`).join('') || '<p class="vacio">Sin notas.</p>'}`;
}
async function comprimir(file, max, q) {
  let src = null;
  try { src = await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch (e) {
    src = await new Promise((ok, ko) => { const i = new Image(), u = URL.createObjectURL(file); i.onload = () => { URL.revokeObjectURL(u); ok(i); }; i.onerror = e => { URL.revokeObjectURL(u); ko(e); }; i.src = u; });
  }
  const k = Math.min(1, max / Math.max(src.width, src.height)), c = document.createElement('canvas');
  c.width = Math.round(src.width * k); c.height = Math.round(src.height * k);
  c.getContext('2d').drawImage(src, 0, 0, c.width, c.height);
  return { url: c.toDataURL('image/jpeg', q), w: c.width, h: c.height };
}
async function prepararFoto(file) {
  let g = await comprimir(file, 1400, 0.72);
  if (g.url.length > 900000) g = await comprimir(file, 1100, 0.6);
  if (g.url.length > 900000) g = await comprimir(file, 900, 0.5);
  const m = await comprimir(file, 320, 0.6);
  return { id: uid('ft'), img: g.url, mini: m.url, w: g.w, h: g.h };
}
async function fotosSel(a, el) {
  const todos = [...(el.files || [])]; el.value = '';
  for (const f of todos.filter(f => !/^image\//.test(f.type))) {
    const ext = (f.name.split('.').pop() || '').toLowerCase();
    if (!['pdf', 'doc', 'docx', 'xls', 'xlsx'].includes(ext)) { toast('Formato no permitido: ' + f.name, 'mal'); continue; }
    if (f.size > 20e6) { toast('El archivo ' + f.name + ' pasa de 20 MB', 'mal'); continue; }
    const img = await new Promise((ok, mal) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = mal; r.readAsDataURL(f); });
    FT.sel.push({ id: uid('ft'), doc: true, ext, nombreArchivo: f.name.slice(0, 120), img });
  }
  const files = todos.filter(f => /^image\//.test(f.type)); render();
  if (!files.length) return;
  FT.cargando += files.length; render();
  for (const f of files) { try { FT.sel.push(await prepararFoto(f)); } catch (e) { console.warn(e); toast('No se pudo leer una foto', 'mal'); } FT.cargando--; render(); }
}
/* ---------- Guardar (equipo): checklist + faltante + registro + fotos en un solo paso ---------- */
const PEND = { pid: null, ck: new Map() };
function hayCambios(pid) {
  const v = id => (($('#' + id) || {}).value || '').trim();
  return !!((PEND.pid === pid && PEND.ck.size) || v('bt_new') || v('fl_new') || v('ck_new') || (FT.pid === pid && FT.sel.length));
}
async function guardarTodo(pid) {
  const p = proy(pid); if (!p) return;
  if (FT.cargando) return toast('Espera a que terminen de procesarse las fotos', 'mal');
  const val = id => { const el = $('#' + id); return el ? el.value.trim() : ''; };
  const texto = val('bt_new'), falta = val('fl_new'), nuevoCk = val('ck_new'), fotos = FT.pid === pid ? FT.sel.slice() : [], cambios = PEND.pid === pid ? new Map(PEND.ck) : new Map();
  if (!texto) return toast('El registro de campo es obligatorio: escribe lo que se hizo', 'mal');
  const ahora = new Date().toISOString(), campos = {}, resumen = [];
  if (cambios.size || nuevoCk) {
    let ck = (p.checklist || []).map(c => cambios.has(c.id) ? { ...c, hecho: cambios.get(c.id), por: cambios.get(c.id) ? S.email : null, ts: cambios.get(c.id) ? ahora : null } : c);
    if (nuevoCk) ck = [...ck, { id: uid('x'), texto: nuevoCk, hecho: false, por: S.email, ts: ahora }];
    campos.checklist = ck;
    const hechos = [...cambios].filter(([, v]) => v).length, quitados = cambios.size - hechos, tot = ck.filter(c => c.hecho).length;
    if (hechos) resumen.push(`${hechos} ítem(s) completado(s)`); if (quitados) resumen.push(`${quitados} desmarcado(s)`); if (nuevoCk) resumen.push('1 ítem nuevo');
    evento('checklist', `actualizó el checklist: ${[...cambios].filter(([, v]) => v).map(([id]) => '«' + ((p.checklist || []).find(c => c.id === id) || {}).texto + '»').join(', ') || 'sin ítems completados'}${nuevoCk ? ' + nuevo: ' + nuevoCk : ''} (${tot}/${ck.length})`, p);
  }
  if (falta) { campos.faltantes = [...(p.faltantes || []), { id: uid('x'), texto: falta, resuelto: false, por: S.email, ts: ahora }]; resumen.push('1 faltante reportado'); evento('faltante', 'reportó que falta: ' + falta, p); }
  if (texto || fotos.length) {
    campos.bitacora = [...(p.bitacora || []), { id: uid('x'), texto: texto || ('Se agregaron ' + fotos.length + ' foto(s)'), por: S.email, ts: ahora, fotos: fotos.length || null }];
    resumen.push(fotos.length ? `registro con ${fotos.length} foto(s)` : 'registro de campo');
    evento('registro', `guardó un registro de campo${fotos.length ? ' con ' + fotos.length + ' foto(s)' : ''}${texto ? ': ' + texto.slice(0, 120) : ''}`, p);
  }
  openModal(`<div class="exito"><div class="pulso"></div><h2>Guardando…</h2><p class="muted">${fotos.length ? `Subiendo ${fotos.length} foto(s) a Drive. No cierres la app.` : 'Un momento.'}</p></div>`);
  let error = null;
  try { await Promise.race([actualizar('proyectos', pid, campos), new Promise(r => setTimeout(r, 6000))]); } catch (e) { error = e; } // sin señal no se espera: queda en cola
  const pendFotos = fotos.length ? await subirFotos(pid, fotos, texto.slice(0, 200)) : 0;
  if (error && error.code === 'permission-denied') { closeModal(); return toast('No tienes permiso para guardar en este proyecto.', 'mal'); }
  // limpiar lo ya guardado
  PEND.pid = null; PEND.ck = new Map(); if (FT.pid === pid) FT.sel = [];
  ['bt_new', 'fl_new', 'ck_new'].forEach(id => { const el = $('#' + id); if (el) el.value = ''; });
  try { localStorage.removeItem(BORR_REG(pid)); } catch (e) {}
  openModal(`<div class="exito"><div class="ok-ico">✓</div><h2>Guardado con éxito</h2><p>${esc(p.codigo)}: ${esc(resumen.join(' · '))}.</p>${!S.online || error ? '<p class="small muted">Estás sin señal: quedó guardado en el celular y se enviará solo cuando vuelva la conexión.</p>' : ''}${pendFotos ? `<p class="small muted">${pendFotos} foto(s) se pasarán a Drive en cuanto sea posible.</p>` : ''}<p class="small muted">Volviendo a tus proyectos…</p></div>`);
  setTimeout(() => { closeModal(); ir('proyectos'); }, 2200);
}
async function subirFotos(pid, fotos, nota) { // devuelve cuántas quedaron pendientes de pasar a Drive
  let pend = 0;
  const local = f => (f.doc && f.img.length > 990000 ? Promise.reject(new Error('El archivo es muy grande para guardarlo sin conexión a Drive')) : guardarFoto(pid, { ...f, nota })).catch(e => console.warn(e));
  if (driveUrl() && S.online && S.modo === 'firebase') {
    for (const [i, f] of fotos.entries()) {
      try { const r = await drive('subir', { proyecto: pid, img: f.img, ext: f.doc ? f.ext : '', nota, nombre: f.doc ? f.nombreArchivo.replace(/\.[^.]+$/, '') : nombreFoto(fotos.length, i) }); const { img, ...resto } = f; await guardarFoto(pid, { ...resto, nota, driveId: r.id, carpeta: r.carpeta }); }
      catch (e) { console.warn('drive', e); pend++; local(f); }
    }
  } else { await Promise.all(fotos.map(local)); pend = S.modo === 'firebase' ? fotos.length : 0; }
  return pend;
}
async function guardarRegistro(pid) {
  const p = proy(pid), ta = $('#bt_new'), texto = ta ? ta.value.trim() : '', fotos = FT.sel.slice();
  if (!texto) return toast('El registro de campo es obligatorio', 'mal');
  if (FT.cargando) return toast('Espera a que terminen de procesarse las fotos', 'mal');
  if (ta) ta.value = ''; try { localStorage.removeItem(BORR_REG(pid)); } catch (e) {}
  FT.sel = [];
  const fallos = [], nota = texto.slice(0, 200);
  const local = f => (f.doc && f.img.length > 990000 ? Promise.reject(new Error('El archivo es muy grande para guardarlo sin conexión a Drive')) : guardarFoto(pid, { ...f, nota })).catch(e => { fallos.push(e); console.warn(e); toast(e && e.code === 'permission-denied' ? 'No tienes permiso para subir fotos a este proyecto.' : 'Una foto no se pudo guardar.', 'mal'); });
  if (fotos.length && driveUrl() && S.online && S.modo === 'firebase') {
    toast(`Subiendo ${fotos.length} foto(s) a Drive…`); let ok = 0;
    for (const [i, f] of fotos.entries()) {
      try { const r = await drive('subir', { proyecto: pid, img: f.img, ext: f.doc ? f.ext : '', nota, nombre: f.doc ? f.nombreArchivo.replace(/\.[^.]+$/, '') : nombreFoto(fotos.length, i) }); const { img, ...resto } = f; await guardarFoto(pid, { ...resto, nota, driveId: r.id, carpeta: r.carpeta }); ok++; }
      catch (e) { console.warn('drive', e); await local(f); } // si Drive falla queda guardada y se pasa después
    }
    if (ok < fotos.length) toast(`${fotos.length - ok} foto(s) quedaron pendientes de pasar a Drive; se intentará de nuevo.`, 'mal');
  } else await Promise.all(fotos.map(local));
  if (texto || fotos.length) {
    const entrada = { id: uid('x'), texto: texto || ('Se agregaron ' + fotos.length + ' foto(s)'), por: S.email, ts: new Date().toISOString(), fotos: fotos.length || null };
    evento('registro', `guardó un registro de campo${fotos.length ? ' con ' + fotos.length + ' foto(s)' : ''}${texto ? ': ' + texto.slice(0, 120) : ''}`, p);
    await seguro(() => actualizar('proyectos', pid, { bitacora: [...(p.bitacora || []), entrada] }));
  }
  if (!fallos.length) toast(S.online ? 'Registro guardado' + (fotos.length ? ` con ${fotos.length} foto(s)` : '') : 'Guardado. Se enviará cuando haya señal.');
  render();
}
function verFoto(id) {
  const f = FT.lista.find(x => x.id === id); if (!f) return;
  if (f.doc) {
    openModal(`<h2>${esc(f.nombreArchivo || 'Archivo')}</h2><p class="small muted">${esc(persona(f.por))} · ${tiempoRel(f.ts)}${f.nota ? ' · ' + esc(f.nota) : ''}</p><p class="small muted" id="ft_cargando">${f.img ? '' : 'Trayendo el archivo de Drive…'}</p>
    <div class="fila-btn">${esAdmin() || f.por === S.email ? `<button class="btn d" data-on="borrarFotoB" data-arg="${f.id}">Eliminar</button>` : ''}<a class="btn p" id="ft_desc" ${f.img ? `href="${f.img}"` : ''} download="${esc(f.nombreArchivo || f.id)}">Descargar</a>${esAdmin() && f.carpeta ? `<a class="btn" href="${esc(f.carpeta)}" target="_blank" rel="noopener">Abrir carpeta en Drive</a>` : ''}<span class="sp"></span><button class="btn" data-on="cerrar">Cerrar</button></div>`, true);
    if (!f.img && f.driveId) drive('ver', { proyecto: FT.pid, archivo: f.driveId }).then(r => { const d = $('#ft_desc'); if (d) d.href = r.img; const c = $('#ft_cargando'); if (c) c.textContent = 'Listo para descargar.'; }).catch(e => { const c = $('#ft_cargando'); if (c) c.textContent = 'No se pudo traer el archivo (' + e.message + ').'; });
    return;
  }
  const src = f.img || verCache.get(f.id) || f.mini;
  openModal(`<h2>Foto · ${esc(persona(f.por))}</h2><img class="foto-g" id="ft_grande" src="${src}" alt="Foto del registro de campo">${src === f.mini ? '<p class="small muted" id="ft_cargando">Trayendo la foto de Drive…</p>' : ''}
  <p class="small muted">${tiempoRel(f.ts)}${f.nota ? ' · ' + esc(f.nota) : ''}</p>
  <div class="fila-btn">${esAdmin() || f.por === S.email ? `<button class="btn d" data-on="borrarFotoB" data-arg="${f.id}">Eliminar</button>` : ''}<a class="btn" id="ft_desc" href="${src}" download="${esc(f.id)}.jpg">Descargar</a><button class="btn" data-on="dibujarSobre" data-arg="${f.id}">Dibujar encima</button>${esAdmin() && f.carpeta ? `<a class="btn" href="${esc(f.carpeta)}" target="_blank" rel="noopener">Abrir carpeta en Drive</a>` : ''}<span class="sp"></span><button class="btn" data-on="cerrar">Cerrar</button></div>`, true);
  if (src === f.mini && f.driveId) drive('ver', { proyecto: FT.pid, archivo: f.driveId }).then(r => { verCache.set(f.id, r.img); const g = $('#ft_grande'); if (g) { g.src = r.img; $('#ft_desc').href = r.img; const c = $('#ft_cargando'); if (c) c.remove(); } })
    .catch(e => { const c = $('#ft_cargando'); if (c) c.textContent = 'No se pudo traer la foto completa (' + e.message + '). Se muestra la miniatura.'; });
}
document.addEventListener('input', e => { if (e.target.id === 'bt_new' && e.target.dataset.pid) { try { localStorage.setItem(BORR_REG(e.target.dataset.pid), e.target.value); } catch (x) {} } });
function vProyecto() {
  const p = proy(st.proyecto);
  if (!p) return `<p class="vacio">Proyecto no encontrado.</p><a class="lnk" href="#proyectos">← Proyectos</a>`;
  const adm = esAdmin(), av = avance(p), at = atraso(p), cli = S.data.clientes.get(p.sigla) || {};
  const dias = p.fechaInicio && p.fechaInicio <= hoy() ? L.diasLaborablesEntre(p.fechaInicio, hoy()) : 0;
  const acts = arr('actividades').filter(a => a.proyectoId === p.id && a.estado !== 'cancelada').sort((a, b) => a.fecha.localeCompare(b.fecha));
  const falt = (p.faltantes || []).filter(f => !f.resuelto);
  return `<a class="lnk" href="#proyectos">← Proyectos</a>
  <section class="p-head"><div><span class="codigo grande">${esc(p.codigo)}</span> <span class="tag">${esc(p.tipo)}</span>${cli.grupo === 'GHT' ? ' <span class="tag ght">GHT</span>' : ''}${p.estado !== 'activo' ? ` <span class="tag">${esc(p.estado)}</span>` : ''}
    <h1>${esc(p.descripcion || cliNombre(p.sigla))}</h1><div class="meta">${esc(cliNombre(p.sigla))}${cli.zona ? ' · ' + L.ZONA_CORTA[cli.zona] : ''}${p.lugar ? ` · <a class="lnk" target="_blank" rel="noopener" href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(p.lugar)}">${esc(p.lugar)}</a>` : ''}</div></div>
    ${adm ? `<div class="grupo"><button class="btn" data-on="nuevoProy" data-arg="${p.id}">Editar</button>${p.estado === 'activo' ? `<button class="btn" data-on="finalizarProy" data-arg="${p.id}">✓ Finalizar</button>` : ''}<button class="btn" data-on="informeCliente" data-arg="${p.id}">Informe para el cliente</button><a class="btn p" href="#calendario/${(acts.find(a => a.fecha >= hoy()) || acts[0] || { fecha: p.fechaInicio || hoy() }).fecha.slice(0, 7)}">${icon('cal')} Ver en calendario</a></div>` : ''}</section>
  <div class="kpis"><div><b>${av}%</b><span>Checklist</span></div><div><b>${esc(etapaActual(p))}</b><span>Etapa actual</span></div><div><b>${p.diasEstimados ? dias + ' / ' + p.diasEstimados : dias}</b><span>Días laborables (real / estimado)</span></div><div><b>${p.fechaPactada ? fechaCorta(p.fechaPactada) : '—'}</b><span>Fecha pactada</span></div></div>
  ${adm ? `<p class="small muted acceso">Acceso del personal: ${(p.asignados || []).length ? (p.asignados || []).map(persona).map(esc).join(', ') : 'nadie todavía (se da al programar personas en el proyecto)'}</p>` : ''}
  ${at ? `<div class="aviso mal">Atraso: ${esc(at)}.${adm ? ` <button class="btn s" data-on="motivoAtraso" data-arg="${p.id}">Registrar motivo</button>` : ''}</div>` : ''}
  <div class="cols">
    <section class="card"><h2>Checklist <span class="muted small">${(p.checklist || []).filter(c => c.hecho).length}/${(p.checklist || []).length}</span>${adm ? ` <button class="btn s" data-on="editLista" data-arg="${p.id}|checklist">Editar</button>` : ''}</h2>
      ${(p.checklist || []).length ? '' : `<p class="vacio">Sin ítems.${adm ? ' Pulsa Editar para escribirlos o cargar un modelo.' : ''}</p>`}
      <div class="barra-av"><i style="width:${av}%"></i></div>
      ${(p.checklist || []).map(c => { const pend = PEND.pid === p.id && PEND.ck.has(c.id), h = pend ? PEND.ck.get(c.id) : c.hecho; return `<label class="ck${h ? ' hecho' : ''}${pend ? ' pend' : ''}"><input type="checkbox" data-change="toggleCk" data-arg="${p.id}|${c.id}"${h ? ' checked' : ''}><span>${esc(c.texto)}${pend ? '<small class="pend-t">Sin guardar</small>' : h && c.por ? `<small>${esc(persona(c.por))} · ${tiempoRel(c.ts)}</small>` : ''}</span></label>`; }).join('')}
      <div class="add"><input id="ck_new" placeholder="Agregar ítem al checklist">${adm ? `<button class="btn s" data-on="addCk" data-arg="${p.id}">Agregar</button>` : ''}</div></section>
    <section class="card"><h2>Qué falta ${falt.length ? `<span class="tag mal">${falt.length}</span>` : ''}</h2>
      ${falt.map(f => `<div class="falta"><div>${esc(f.texto)}<small>${esc(persona(f.por))} · ${tiempoRel(f.ts)}</small></div>${adm ? `<button class="btn s" data-on="resolverFalta" data-arg="${p.id}|${f.id}">Resuelto</button>` : ''}</div>`).join('') || '<p class="vacio">Nada reportado.</p>'}
      <div class="add"><input id="fl_new" placeholder="Reportar algo que falta (material, herramienta…)">${adm ? `<button class="btn s" data-on="addFalta" data-arg="${p.id}">Reportar</button>` : ''}</div>
      ${registroCampo(p)}</section>
  </div>
  <div class="cols">
    <section class="card"><h2>Etapas${adm ? ` <button class="btn s" data-on="editLista" data-arg="${p.id}|etapas">Editar</button>` : ''}</h2>${(p.etapas || []).length ? '' : `<p class="vacio">Sin etapas.${adm ? ' Pulsa Editar para escribirlas o cargar un modelo.' : ''}</p>`}${(p.etapas || []).map((e, i) => `<div class="etapa ${e.estado}">${adm ? `<button class="estado-b" data-on="cicloEtapa" data-arg="${p.id}|${i}" aria-label="Cambiar estado de ${esc(e.n)}">${e.estado === 'hecho' ? '✓' : e.estado === 'na' ? '–' : ''}</button>` : `<span class="estado-b">${e.estado === 'hecho' ? '✓' : e.estado === 'na' ? '–' : ''}</span>`}<span>${esc(e.n)}</span>${e.fecha ? `<small>${fechaCorta(e.fecha)}</small>` : ''}</div>`).join('')}
      ${adm ? '<p class="small muted">Toca el círculo: pendiente → hecho → no aplica.</p>' : ''}</section>
    <section class="card"><h2>Material ${adm ? `<button class="btn s" data-on="editMat" data-arg="${p.id}">Editar</button>` : ''}</h2>
      ${(p.materiales || []).length ? `<table class="tabla-s"><tr><th>Material</th><th class="n">Cant.</th><th>Estado</th></tr>${p.materiales.map(m => `<tr><td>${esc(m.item)}</td><td class="n">${esc(m.cantidad)} ${esc(m.unidad || '')}</td><td><span class="tag ${m.estado === 'en sitio' ? 'ok' : m.estado === 'comprado' ? 'info' : ''}">${esc(m.estado || 'por comprar')}</span></td></tr>`).join('')}</table>` : '<p class="vacio">Sin material registrado.</p>'}
      <h3>Programación del proyecto</h3>${acts.map(a => `<div class="item-r" data-on="${adm ? 'editAct' : ''}" data-arg="${a.id}"><b>${fechaCorta(a.fecha)}</b> · ${esc(a.titulo)} · ${(a.recursos || []).filter(r => recTipo(r) === 'equipo' || recTipo(r) === 'vehiculo').map(recNombre).map(esc).join(', ')}</div>`).join('') || '<p class="vacio">Aún no programado.</p>'}
      ${adm ? `<div class="fila-btn"><button class="btn s" data-on="entregaMat" data-arg="${p.id}">${icon('truck')} Agendar entrega de material</button></div>` : ''}
      ${(p.atrasos || []).length ? `<h3>Motivos de atraso</h3>${p.atrasos.map(x => `<div class="item-r"><b>${fechaCorta(x.fecha)}</b> · ${esc(x.motivo)}${x.nota ? ' — ' + esc(x.nota) : ''}</div>`).join('')}` : ''}</section>
  </div>
  ${adm ? '' : `<div class="barra-guardar"><span class="small" id="bg_txt">${PEND.pid === p.id && PEND.ck.size ? PEND.ck.size + ' cambio(s) en el checklist sin guardar' : 'Marca el checklist, escribe lo que levantaste o agrega fotos, y pulsa Guardar.'}</span><button class="btn p grande" data-on="guardarTodo" data-arg="${p.id}">Guardar</button></div>`}`;
}
async function toggleCk(arg, el) {
  const [pid, cid] = arg.split('|'), p = proy(pid);
  if (!esAdmin()) { // el equipo marca y luego pulsa Guardar
    if (PEND.pid !== pid) { PEND.pid = pid; PEND.ck = new Map(); }
    const orig = !!((p.checklist || []).find(c => c.id === cid) || {}).hecho;
    if (el.checked === orig) PEND.ck.delete(cid); else PEND.ck.set(cid, el.checked);
    render(); return;
  }
  const checklist = (p.checklist || []).map(c => c.id === cid ? { ...c, hecho: el.checked, por: el.checked ? S.email : null, ts: el.checked ? new Date().toISOString() : null } : c);
  const it = (p.checklist || []).find(c => c.id === cid) || {}, hechos = checklist.filter(c => c.hecho).length;
  evento(el.checked ? 'checklist' : 'checklist-x', `${el.checked ? 'completó' : 'desmarcó'} «${it.texto || ''}» (${hechos}/${checklist.length})`, p);
  await seguro(() => actualizar('proyectos', pid, { checklist }));
}
async function agregarEn(pid, campo, inputId, extra) {
  const inp = $('#' + inputId), v = inp.value.trim(); if (!v) return; inp.value = '';
  const p = proy(pid), lista = [...(p[campo] || []), { id: uid('x'), texto: v, por: S.email, ts: new Date().toISOString(), ...(extra || {}) }];
  evento(campo === 'faltantes' ? 'faltante' : campo === 'checklist' ? 'checklist-nuevo' : 'nota', (campo === 'faltantes' ? 'reportó que falta: ' : campo === 'checklist' ? 'agregó al checklist: ' : 'anotó: ') + v, p);
  await seguro(() => actualizar('proyectos', pid, { [campo]: lista }), 'Guardado');
}
function programarObra(pid) {
  const p = proy(pid), eqs = recursos().filter(r => r.tipo === 'equipo');
  openModal(`<h2>Programar ejecución · ${esc(p.codigo)}</h2>
  <div class="f3"><div><label for="po_eq">Equipo</label><select id="po_eq">${eqs.map(e => `<option value="${e.id}">${esc(e.nombre)}</option>`).join('')}</select></div><div><label for="po_f">Desde</label><input type="date" id="po_f" value="${p.fechaInicio && p.fechaInicio >= hoy() ? p.fechaInicio : L.siguienteLaborable(hoy())}"></div><div><label for="po_n">Días laborables</label><input type="number" min="1" max="60" id="po_n" value="${p.diasEstimados || 1}"></div></div>
  <label>Herramientas</label>${chkRecursos([], 'po_rec', ['herramienta'])}
  <label>Personas</label>${chkPersonas([], 'po_per')}
  <label for="po_ins">Instrucciones para el equipo</label><textarea id="po_ins" rows="2"></textarea>
  <div id="po_prev"></div>
  <div class="fila-btn"><span class="sp"></span><button class="btn" data-on="cerrar">Cancelar</button><button class="btn p" data-on="guardarObra" data-arg="${pid}">Programar</button></div>`, true);
  const upd = () => { const r = planObra(pid); $('#po_prev').innerHTML = r.html; };
  $('#hoja').onchange = upd; $('#po_n').addEventListener('input', upd); upd();
}
function planObra(pid) {
  const p = proy(pid), eq = $('#po_eq').value, n = Math.max(1, Number($('#po_n').value) || 1);
  const herr = marcados('po_rec').filter(id => recTipo(id) === 'herramienta'), per = marcados('po_per');
  const dias = []; let d = $('#po_f').value; if (!d) return { html: '', acts: [] };
  if (!L.esLaborable(d)) d = L.siguienteLaborable(d);
  while (dias.length < n) { dias.push(d); d = L.siguienteLaborable(d); }
  const todas = arr('actividades');
  const acts = dias.map(f => { const j = L.jornada(f); return { id: uid('act'), tipo: 'obra', estado: 'confirmada', titulo: p.codigo + ' · ' + p.tipo, fecha: f, inicio: j[0], fin: j[1], jornadaCompleta: true, recursos: [eq, ...herr], personas: per, proyectoId: pid, clienteSigla: p.sigla, lugar: p.lugar || '', instrucciones: $('#po_ins').value.trim(), creado: new Date().toISOString(), creadoPor: S.email }; });
  const choques = acts.map(a => ({ a, c: L.conflictos(a, todas) })).filter(x => x.c.length);
  const html = `<div class="aviso ${choques.length ? 'mal' : 'ok'}"><div><b>${dias.length} día(s):</b> ${dias.map(fechaCorta).join(', ')}${choques.length ? `<div><b>No se puede programar. Ocupado:</b>${choques.map(x => `<div>• ${fechaCorta(x.a.fecha)}: ${x.c.map(c => esc(c.act.titulo) + ' (' + [...c.recursos.map(recNombre), ...c.personas.map(persona)].map(esc).join(', ') + ')').join('; ')}</div>`).join('')}</div>` : '<div>Sin cruces. Se saltan domingos y festivos.</div>'}</div></div>`;
  return { html, acts, choques };
}
function editMat(pid) {
  const p = proy(pid);
  leerPrivado(pid).then(priv => {
    const costos = priv.items || {};
    const fila = m => `<tr data-id="${m.id}"><td><input class="m-i" value="${esc(m.item)}"></td><td><input class="m-c" inputmode="decimal" value="${esc(m.cantidad)}" style="width:70px"></td><td><input class="m-u" value="${esc(m.unidad || '')}" style="width:60px" placeholder="und"></td><td><select class="m-e">${['por comprar', 'comprado', 'en sitio'].map(e => `<option${(m.estado || 'por comprar') === e ? ' selected' : ''}>${e}</option>`).join('')}</select></td><td><input class="m-p" value="${esc((costos[m.id] || {}).proveedor || '')}" placeholder="Proveedor"></td><td><input class="m-$" inputmode="numeric" value="${esc((costos[m.id] || {}).costo || '')}" placeholder="Costo" style="width:100px"></td></tr>`;
    openModal(`<h2>Material · ${esc(p.codigo)}</h2><p class="small muted">Material, cantidad y estado los ve el equipo. <b>Proveedor y costo solo los ven los administradores.</b></p>
    <div class="track-wrap"><table class="tabla-s ed" id="mt"><tr><th>Material</th><th>Cant.</th><th>Und.</th><th>Estado</th><th>Proveedor</th><th>Costo</th></tr>${(p.materiales || []).map(fila).join('')}${fila({ id: uid('m'), item: '', cantidad: '' })}</table></div>
    <button class="btn s" data-on="filaMat">+ Fila</button>
    <div class="fila-btn"><span class="sp"></span><button class="btn" data-on="cerrar">Cancelar</button><button class="btn p" data-on="guardarMat" data-arg="${pid}">Guardar</button></div>`, true);
    editMat.fila = fila;
  }).catch(() => toast('No se pudieron leer los costos', 'mal'));
}
async function guardarMat(pid) {
  const mats = [], costos = {};
  document.querySelectorAll('#mt tr[data-id]').forEach(tr => { const item = tr.querySelector('.m-i').value.trim(); if (!item) return; const id = tr.dataset.id; mats.push({ id, item, cantidad: tr.querySelector('.m-c').value.trim(), unidad: tr.querySelector('.m-u').value.trim(), estado: tr.querySelector('.m-e').value }); const pr = tr.querySelector('.m-p').value.trim(), c = tr.querySelector('.m-\\$').value.trim(); if (pr || c) costos[id] = { proveedor: pr, costo: c }; });
  closeModal();
  await seguro(async () => { await actualizar('proyectos', pid, { materiales: mats }); await guardarPrivado(pid, { items: costos }); }, 'Material guardado');
}

/* ================= PROGRAMACIÓN (link público) ================= */
function contenidoDia(f) {
  return actsDia(f).filter(a => a.estado !== 'provisional' && a.tipo !== 'personal' && ((a.recursos || []).some(r => ['equipo', 'vehiculo'].includes(recTipo(r))) || (a.personas || []).length)).map(a => {
    const p = a.proyectoId && proy(a.proyectoId), cli = S.data.clientes.get(a.clienteSigla) || {};
    return { aid: a.id, hora: a.jornadaCompleta ? 'Jornada completa' : fmt12(a.inicio) + ' – ' + fmt12(a.fin), equipo: (a.recursos || []).filter(r => ['equipo', 'vehiculo'].includes(recTipo(r))).map(recNombre).join(' + '), personas: (a.personas || []).map(persona), tipo: L.TIPOS_ACT[a.tipo], titulo: a.titulo, codigo: p ? p.codigo : '', tipoProyecto: p ? p.tipo : '', cliente: a.clienteSigla ? cliNombre(a.clienteSigla) : '', zona: cli.zona ? L.ZONA_CORTA[cli.zona] : '', lugar: a.lugar || (p && p.lugar) || '', herramientas: (a.recursos || []).filter(r => recTipo(r) === 'herramienta').map(recNombre), material: p ? (p.materiales || []).map(m => ({ item: m.item, cantidad: (m.cantidad + ' ' + (m.unidad || '')).trim(), estado: m.estado || 'por comprar' })) : [], instrucciones: a.instrucciones || '', fueraHorario: !!a.fueraHorario };
  });
}
function linkPublico() { const t = cfg('general').publicToken; return t ? new URL('e?' + t, location.href).href : ''; }
function vProgramacion() {
  const f = st.fechaProg, items = contenidoDia(f), pub = (cfg('publicacion').dias || {})[f], adm = esAdmin();
  const cambios = pub && JSON.stringify(pub.items) !== JSON.stringify(items);
  const link = linkPublico();
  return `<div class="barra"><div class="grupo"><button class="btn" data-on="progNav" data-arg="-1" aria-label="Día anterior">‹</button><button class="btn" data-on="progNav" data-arg="1" aria-label="Día siguiente">›</button></div><h1 class="tit-v">Programación · ${fechaLarga(f)}</h1><input type="date" value="${f}" data-change="progFecha" aria-label="Fecha"></div>
  ${adm ? `<div class="card pub"><div>${pub ? `<span class="tag ${cambios ? 'warn' : 'ok'}">${cambios ? 'Hay cambios sin publicar' : 'Publicada'}</span> <span class="small muted">${new Date(pub.publicado).toLocaleString('es-CO', { dateStyle: 'short', timeStyle: 'short' })}</span>` : '<span class="tag warn">Sin publicar</span> <span class="small muted">Meta: 3:00 pm del día anterior</span>'}</div>
    <div class="fila-btn"><button class="btn p" data-on="publicarDia" data-arg="${f}">${pub ? 'Actualizar publicación' : 'Publicar'}</button>${link ? `<button class="btn" data-on="copiarLink">${icon('copy')} Copiar link</button><a class="btn" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(mensajeWA(f, items, link))}">${icon('wa')} Enviar por WhatsApp</a>` : ''}</div>
    ${link ? `<div class="small muted">Link para el equipo (no necesita cuenta): <span class="mono">${esc(link)}</span></div>` : ''}</div>` : ''}
  ${adm ? planSemana(f) : ''}
  ${(() => { const sin = actsDia(f).filter(a => a.tipo === 'obra' && a.estado !== 'provisional' && sinEquipo(a)); return adm && sin.length ? `<section class="card sin-asignar"><h2>Falta asignar equipo <span class="tag warn">${sin.length}</span></h2><p class="small muted">Estos proyectos tienen este día reservado. Asigna el equipo y el personal antes de publicar.</p>${sin.map(a => { const pp = a.proyectoId && proy(a.proyectoId); return `<div class="item-r"><div><span class="codigo">${esc(pp ? pp.codigo : '')}</span> ${esc(pp ? (pp.descripcion || pp.tipo) : a.titulo)}<div class="small muted">${pp ? esc(cliNombre(pp.sigla)) : ''}${a.lugar ? ' · ' + esc(a.lugar) : ''}</div></div><button class="btn s p" data-on="editEquipo" data-arg="${a.id}">Asignar equipo</button></div>`; }).join('')}</section>` : ''; })()}
  ${items.length ? `<div class="grid-p">${items.map(cardProg).join('')}</div>` : '<p class="vacio">No hay actividades con equipo asignado para este día.</p>'}`;
}
function cardProg(i) {
  return `<div class="card prog"><div class="p-top"><b class="eqn">${esc(i.equipo || 'Asignación')}</b><span class="tag">${esc(i.hora)}</span>${i.fueraHorario ? '<span class="tag warn">Fuera de horario</span>' : ''}</div>
  <div class="p-desc">${i.codigo ? `<span class="codigo">${esc(i.codigo)}</span> ` : ''}${esc(i.codigo && i.titulo.startsWith(i.codigo) ? (i.titulo.slice(i.codigo.length).replace(/^\s*·\s*/, '') || i.tipoProyecto) : i.titulo)}</div>
  <div class="meta">${esc(i.cliente)}${i.zona ? ' · ' + esc(i.zona) : ''}</div>
  ${i.lugar ? `<a class="lnk" target="_blank" rel="noopener" href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(i.lugar)}">${icon('pin')} ${esc(i.lugar)}</a>` : ''}
  ${i.personas.length ? `<div class="small"><b>Personal:</b> ${i.personas.map(esc).join(', ')}</div>` : ''}
  ${i.herramientas.length ? `<div class="small"><b>Herramienta:</b> ${i.herramientas.map(esc).join(', ')}</div>` : ''}
  ${i.material.length ? `<div class="small"><b>Material:</b> ${i.material.map(m => esc(m.item) + ' (' + esc(m.cantidad) + ')').join(', ')}</div>` : ''}
  ${i.instrucciones ? `<div class="instr">${esc(i.instrucciones)}</div>` : ''}
  ${esAdmin() && i.aid ? `<div class="fila-btn"><button class="btn s" data-on="editEquipo" data-arg="${i.aid}">Cambiar equipo</button></div>` : ''}</div>`;
}
function mensajeWA(f, items, link) { return `*Programación ${fechaLarga(f)}*\n` + items.map(i => `\n• *${i.equipo || 'Asignación'}* (${i.hora}): ${i.codigo ? i.codigo + ' ' : ''}${i.titulo}${i.lugar ? '\n  ' + i.lugar : ''}`).join('') + `\n\nDetalle completo: ${link}`; }
async function publicarDia(f) {
  const sin = actsDia(f).filter(a => a.tipo === 'obra' && a.estado !== 'provisional' && sinEquipo(a));
  if (sin.length && !confirm(`${sin.length} proyecto(s) de este día aún no tienen equipo asignado y no saldrán en la programación. ¿Publicar de todas formas?`)) return;
  let g = cfg('general');
  if (!g.publicToken) { g = { ...g, id: 'general', publicToken: tokenNuevo() }; await guardar('config', g); }
  const prev = cfg('publicacion').dias || {}, dias = {};
  Object.entries(prev).forEach(([k, v]) => { if (k >= hoy()) dias[k] = v; });
  dias[f] = { items: contenidoDia(f), publicado: new Date().toISOString() };
  await seguro(async () => {
    await guardar('config', { id: 'publicacion', dias });
    await publicar(g.publicToken, { empresa: CONFIG.nombreApp, dias: Object.fromEntries(Object.entries(dias).map(([k, v]) => [k, { titulo: fechaLarga(k), items: v.items, publicado: v.publicado }])) });
  }, 'Programación publicada');
}
const tokenNuevo = () => [...crypto.getRandomValues(new Uint8Array(18))].map(b => b.toString(36).padStart(2, '0')).join('').slice(0, 12);

/* ================= AJUSTES ================= */
function vAjustes() {
  const us = arr('usuarios').sort((a, b) => (a.nombre || a.id).localeCompare(b.nombre || b.id));
  const cs = arr('clientes').sort((a, b) => a.sigla.localeCompare(b.sigla));
  const rs = recursos(true), link = linkPublico();
  return `<h1 class="tit-v">Ajustes</h1>
  <div class="cols">
  <section class="card"><h2>Usuarios <button class="btn s" data-on="editUsuario">+ Usuario</button></h2>
    <p class="small muted">Solo los correos de esta lista pueden entrar. Administradores: ven todo, agendan y ven costos. Líderes y técnicos: ven proyectos y programación, marcan el checklist y reportan faltantes. Para delegar en vacaciones, crea un administrador.</p>
    <div class="item-r"><b>${esc(CONFIG.administradorInicial)}</b> <span class="tag">Administrador principal</span></div>
    ${us.map(u => `<div class="item-r" data-on="editUsuario" data-arg="${esc(u.id)}"><b>${esc(u.nombre || u.id)}</b> <span class="muted small">${esc(u.id)}</span> <span class="tag">${L.ROLES[u.rol] || u.rol}</span>${u.activo === false ? ' <span class="tag mal">Inactivo</span>' : ''}</div>`).join('')}</section>
  <section class="card"><h2>Link de programación</h2><p class="small">El equipo lo abre sin cuenta. Si se filtra a alguien externo, genera uno nuevo: el anterior deja de funcionar.</p>
    ${link ? `<div class="mono small">${esc(link)}</div>` : '<p class="small muted">Se crea al publicar la primera programación.</p>'}
    <div class="fila-btn">${link ? `<button class="btn s" data-on="copiarLink">Copiar</button>` : ''}<button class="btn s" data-on="regenerarLink">Generar link nuevo</button></div>
    <h3>Fotos en Google Drive</h3><p class="small">Dirección del servicio que guarda las fotos en tu Drive (carpeta <b>IPSUPPORT · Proyectos</b>, una subcarpeta por empresa y otra por proyecto). ${driveUrl() ? '<span class="tag ok">Conectado</span>' : '<span class="tag warn">Sin conectar: las fotos quedan en la base de datos</span>'}</p>
    <div class="add"><input id="aj_drive" placeholder="https://script.google.com/macros/s/…/exec" value="${esc(driveUrl())}"><button class="btn s" data-on="guardarDrive">Guardar</button></div>
    <h3>Recordatorio diario</h3><p class="small">Alarma en tu Google Calendar de lunes a sábado a las 2:00 pm para publicar la programación antes de las 3:00 pm.</p>
    <a class="btn s" target="_blank" rel="noopener" href="https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent('Publicar programación de mañana')}&dates=${ymd(new Date()).replace(/-/g, '')}T140000/${ymd(new Date()).replace(/-/g, '')}T141500&ctz=America/Bogota&recur=${encodeURIComponent('RRULE:FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR,SA')}">${icon('bell')} Crear alarma L–S 2:00 pm</a></section>
  </div>
  <section class="card"><h2>Clientes <button class="btn s" data-on="editCliente">+ Cliente</button></h2><p class="small muted">Las siglas se guardan en MAYÚSCULAS. La zona activa el aviso de distancia.</p>
    <div class="grid-c">${cs.map(c => `<div class="item-c" data-on="editCliente" data-arg="${esc(c.sigla)}"><span class="codigo">${esc(c.sigla)}</span> ${c.nombre && c.nombre !== c.sigla ? esc(c.nombre) : '<span class="muted small">sin nombre</span>'} ${c.zona ? `<span class="tag">${L.ZONA_CORTA[c.zona]}</span>` : '<span class="tag warn">sin zona</span>'}${c.grupo === 'GHT' ? ' <span class="tag ght">GHT</span>' : ''}</div>`).join('')}</div></section>
  <section class="card"><h2>Recursos <button class="btn s" data-on="editRecurso">+ Recurso</button></h2><p class="small muted">Cada recurso se bloquea cuando está agendado: nadie más puede ocuparlo en ese horario.</p>
    ${rs.map(r => `<div class="item-r" data-on="editRecurso" data-arg="${esc(r.id)}"><b>${esc(r.nombre)}</b> <span class="tag">${L.TIPO_RECURSO[r.tipo]}</span>${r.activo === false ? ' <span class="tag mal">Inactivo</span>' : ''}</div>`).join('')}</section>
  <p class="small muted">Modo: ${S.modo === 'demo' ? 'demostración (sin Firebase)' : 'Firebase'} · ${esc(S.email)} · ${L.ROLES[S.rol]}</p>
  ${S.modo === 'demo' ? '<button class="btn d s" data-on="borrarDemo">Borrar datos de demostración</button>' : ''}`;
}
function editUsuario(id) {
  const u = id ? S.data.usuarios.get(id) : { rol: 'tecnico', activo: true };
  openModal(`<h2>${id ? 'Editar usuario' : 'Nuevo usuario'}</h2><label for="us_e">Gmail</label><input id="us_e" type="email" value="${esc(id || '')}" ${id ? 'disabled' : ''} placeholder="nombre@gmail.com">
  <label for="us_n">Nombre</label><input id="us_n" value="${esc(u.nombre || '')}"><label for="us_r">Rol</label><select id="us_r">${Object.entries(L.ROLES).map(([k, v]) => `<option value="${k}"${u.rol === k ? ' selected' : ''}>${v}</option>`).join('')}</select>
  <label class="chk"><input type="checkbox" id="us_a"${u.activo !== false ? ' checked' : ''}> Activo (puede entrar)</label>
  <div class="fila-btn">${id ? `<button class="btn d" data-on="borrarUsuario" data-arg="${esc(id)}">Eliminar</button>` : ''}<span class="sp"></span><button class="btn" data-on="cerrar">Cancelar</button><button class="btn p" data-on="guardarUsuario" data-arg="${esc(id || '')}">Guardar</button></div>`);
}
function editCliente(id) {
  const c = id ? S.data.clientes.get(id) : {};
  openModal(`<h2>${id ? 'Editar cliente' : 'Nuevo cliente'}</h2><div class="f2"><div><label for="cl_s">Sigla</label><input id="cl_s" value="${esc(c.sigla || '')}" ${id ? 'disabled' : ''} style="text-transform:uppercase"></div><div><label for="cl_n">Nombre de la empresa</label><input id="cl_n" value="${esc(c.nombre && c.nombre !== c.sigla ? c.nombre : '')}"></div></div>
  <label for="cl_z">Zona</label><select id="cl_z"><option value="">— Sin zona —</option>${Object.entries(L.ZONAS).map(([k, v]) => `<option value="${k}"${c.zona === k ? ' selected' : ''}>${v}</option>`).join('')}</select>
  <label class="chk"><input type="checkbox" id="cl_g"${c.grupo === 'GHT' ? ' checked' : ''}> Pertenece al grupo GHT</label>
  <div class="f2"><div><label for="cl_d">Dirección</label><input id="cl_d" value="${esc(c.direccion || '')}" placeholder="Km 3 vía Chía–Cajicá, Bodega 4"></div><div><label for="cl_c">Ciudad / municipio</label><input id="cl_c" value="${esc(c.ciudad || '')}" placeholder="Chía"></div></div>
  <label for="cl_u">Ubicación en Google Maps <small>(pega el link de Maps o las coordenadas)</small></label><input id="cl_u" value="${esc(c.ubicacion || '')}" placeholder="https://maps.app.goo.gl/…">
  <div class="f2"><div><label for="cl_k">Contacto</label><input id="cl_k" value="${esc(c.contacto || '')}" placeholder="Nombre y cargo"></div><div><label for="cl_t">Teléfono</label><input id="cl_t" type="tel" value="${esc(c.telefono || '')}"></div></div>
  <label for="cl_o">Notas de acceso</label><textarea id="cl_o" rows="2" placeholder="Portería, parqueadero, horario de ingreso, EPP requerido…">${esc(c.notas || '')}</textarea>
  <div class="fila-btn">${id ? `<button class="btn d" data-on="borrarCliente" data-arg="${esc(id)}">Eliminar</button>` : ''}<span class="sp"></span><button class="btn" data-on="cerrar">Cancelar</button><button class="btn p" data-on="guardarCliente" data-arg="${esc(id || '')}">Guardar</button></div>`);
}
function editRecurso(id) {
  const r = id ? S.data.recursos.get(id) : { tipo: 'herramienta', activo: true };
  openModal(`<h2>${id ? 'Editar recurso' : 'Nuevo recurso'}</h2><label for="rc_n">Nombre</label><input id="rc_n" value="${esc(r.nombre || '')}"><label for="rc_t">Tipo</label><select id="rc_t">${Object.entries(L.TIPO_RECURSO).map(([k, v]) => `<option value="${k}"${r.tipo === k ? ' selected' : ''}>${v}</option>`).join('')}</select>
  <label class="chk"><input type="checkbox" id="rc_a"${r.activo !== false ? ' checked' : ''}> Activo</label>
  <div id="rc_cont"${r.tipo === 'herramienta' ? '' : ' hidden'}><label for="rc_h">Contenido (si es una maleta) <small>— una herramienta por línea; la cantidad al inicio: "2 Alicates"</small></label><textarea id="rc_h" rows="8" placeholder="1 Taladro percutor&#10;2 Destornilladores de pala&#10;1 Ponchadora RJ45&#10;1 Probador de red">${esc(contTxt(r.contenido))}</textarea></div>
  <div class="fila-btn">${id && id !== 'yo' ? `<button class="btn d" data-on="borrarRecurso" data-arg="${esc(id)}">Eliminar</button>` : ''}<span class="sp"></span><button class="btn" data-on="cerrar">Cancelar</button><button class="btn p" data-on="guardarRecurso" data-arg="${esc(id || '')}">Guardar</button></div>`);
  $('#rc_t').addEventListener('change', () => { $('#rc_cont').hidden = $('#rc_t').value !== 'herramienta'; });
}
function confirmar(texto, accion, etiqueta) {
  openModal(`<h2>¿Seguro?</h2><p>${texto}</p><div class="fila-btn"><span class="sp"></span><button class="btn" data-on="cerrar">Cancelar</button><button class="btn d-fill" id="cf_ok">${etiqueta || 'Eliminar'}</button></div>`);
  $('#cf_ok').onclick = async () => { closeModal(); await accion(); };
}

/* ================= Acciones (delegación de eventos) ================= */
/* ================= Alertas del equipo ================= */
// Cada acción de líderes y técnicos deja un evento; el administrador los ve en la campana y recibe un aviso en el dispositivo.
function evento(tipo, texto, p) {
  if (!S.email) return;
  guardar('eventos', { id: uid('ev'), tipo, texto, proyectoId: p ? p.id : '', codigo: p ? p.codigo : '', por: S.email, nombre: persona(S.email), ts: new Date().toISOString() }).catch(e => console.warn('evento', e));
}
function registrarEntrada() {
  if (esAdmin()) return; const k = 'ips-entrada-' + hoy();
  try { if (localStorage.getItem(k)) return; localStorage.setItem(k, '1'); } catch (e) {}
  evento('entrada', 'entró a la app');
}
let ultLatido = 0, ultLugar = '';
function latido() { // "quién está en la app ahora"
  if (!S.email || esAdmin() || S.modo !== 'firebase' || document.hidden) return;
  const p = st.vista === 'proyecto' ? proy(st.proyecto) : null, lugar = st.vista + (p ? '/' + p.id : '');
  if (lugar === ultLugar && Date.now() - ultLatido < 120000) return;
  ultLugar = lugar; ultLatido = Date.now();
  guardar('presencia', { id: S.email, nombre: persona(S.email), vista: st.vista, proyectoId: p ? p.id : '', codigo: p ? p.codigo : '', ts: new Date().toISOString() }).catch(() => {});
}
setInterval(() => { if (fase === 'app') { ultLatido = 0; latido(); } }, 150000);
document.addEventListener('visibilitychange', () => { if (!document.hidden && fase === 'app') { ultLatido = 0; latido(); } });
const VISTO = 'ips-novedades-visto';
const visto = () => { try { return localStorage.getItem(VISTO) || ''; } catch (e) { return ''; } };
const novedades = () => arr('eventos').filter(e => e.por !== S.email && e.tipo !== 'ubicacion').sort((a, b) => b.ts.localeCompare(a.ts));
const novedadesSinVer = () => novedades().filter(e => e.ts > visto());
const ICO_EV = { alerta: '⚠', jornada: '◷', extra: '+', checklist: '✓', 'checklist-x': '↺', 'checklist-nuevo': '+', faltante: '!', registro: '📷', nota: '✎', maleta: '🧰', 'maleta-nov': '⚠', entrada: '●' };
let avisados = null;
function avisarNuevos() {
  if (!esAdmin()) return;
  const evs = novedades();
  if (avisados === null) { avisados = new Set(evs.map(e => e.id)); return; } // al abrir no se repite lo viejo
  const nuevos = evs.filter(e => !avisados.has(e.id)); nuevos.forEach(e => avisados.add(e.id));
  if (!nuevos.length) return;
  nuevos.slice(0, 3).forEach(e => notificar(`${e.nombre || persona(e.por)}${e.codigo ? ' · ' + e.codigo : ''}`, e.texto, e.proyectoId));
  if (nuevos.length > 3) notificar('IPSUPPORT', `${nuevos.length - 3} novedades más del equipo`);
  toast(`${nuevos[0].nombre || persona(nuevos[0].por)} ${nuevos[0].texto}`.slice(0, 140));
}
async function notificar(titulo, cuerpo, pid) {
  if (!('Notification' in window) || Notification.permission !== 'granted') return;
  const op = { body: cuerpo, icon: 'icon-192.png', badge: 'icon-192.png', tag: 'ips-' + Date.now(), data: { url: location.pathname + (pid ? '#proyecto/' + pid : '#hoy') } };
  try { const r = await navigator.serviceWorker?.getRegistration(); if (r) return r.showNotification(titulo, op); } catch (e) {}
  try { const n = new Notification(titulo, op); n.onclick = () => { window.focus(); if (pid) location.hash = 'proyecto/' + pid; }; } catch (e) {}
}
function verNovedades() {
  const evs = novedades().slice(0, 80), v = visto(), ahora = Date.now();
  const pres = arr('presencia').filter(x => ahora - Date.parse(x.ts) < 6 * 60000).sort((a, b) => b.ts.localeCompare(a.ts));
  const permiso = 'Notification' in window ? Notification.permission : 'no';
  openModal(`<h2>Novedades del equipo</h2>
  <h3>En la app ahora</h3>${pres.length ? pres.map(x => `<div class="pres"><i></i><b>${esc(x.nombre || persona(x.id))}</b> <span class="muted small">${x.codigo ? 'en ' + esc(x.codigo) : esc(({ proyectos: 'viendo sus proyectos', maletas: 'en maletas', programacion: 'viendo la programación' })[x.vista] || '')} · ${tiempoRel(x.ts)}</span></div>`).join('') : '<p class="vacio">Nadie del equipo en este momento.</p>'}
  <h3>Actividad (últimos 14 días)</h3>
  <div class="novs">${evs.map(e => `<div class="nov${e.ts > v ? ' nueva' : ''}${/falt|nov/.test(e.tipo) ? ' alerta' : ''}"${e.proyectoId ? ` data-on="irProyNov" data-arg="${e.proyectoId}"` : ''}><span class="nov-i">${ICO_EV[e.tipo] || '•'}</span><div><b>${esc(e.nombre || persona(e.por))}</b> ${esc(e.texto)}<small>${e.codigo ? esc(e.codigo) + ' · ' : ''}${tiempoRel(e.ts)}</small></div></div>`).join('') || '<p class="vacio">Sin actividad todavía.</p>'}</div>
  <div class="fila-btn">${permiso === 'default' ? '<button class="btn" data-on="permisoAvisos">Activar avisos en este dispositivo</button>' : permiso === 'granted' ? '<span class="tag ok">Avisos activados en este dispositivo</span>' : permiso === 'denied' ? '<span class="tag warn">Avisos bloqueados en el navegador</span>' : ''}<span class="sp"></span><button class="btn p" data-on="cerrar">Cerrar</button></div>`, true);
  try { localStorage.setItem(VISTO, new Date().toISOString()); } catch (e) {}
  const u = $('#usuario .campana b'); if (u) u.remove();
}

/* ================= Reporte ================= */
const pct = (a, b) => b ? Math.round(a / b * 100) : 0;
function etapasPct(p) { const e = p.etapas || []; return pct(e.filter(x => x.estado !== 'pendiente').length, e.length); }
function avanceGeneral(p) { const c = (p.checklist || []).length, e = (p.etapas || []).length; return c && e ? Math.round((avance(p) + etapasPct(p)) / 2) : c ? avance(p) : etapasPct(p); }
function asignadosProy(p) { return (p.asignados || []).map(persona); }
function barra(v, cls) { return `<span class="bar-mini${cls ? ' ' + cls : ''}"><i style="width:${v}%"></i></span>`; }
function vReporte() {
  const ps = arr('proyectos').filter(p => p.estado === 'activo').sort((a, b) => (atraso(b) ? 1 : 0) - (atraso(a) ? 1 : 0) || avanceGeneral(a) - avanceGeneral(b));
  const prog = new Set(arr('actividades').filter(a => a.proyectoId && a.estado !== 'cancelada' && !sinEquipo(a)).map(a => a.proyectoId));
  const at = ps.filter(p => atraso(p)), sinProg = ps.filter(p => !prog.has(p.id)), prom = ps.length ? Math.round(ps.reduce((t, p) => t + avanceGeneral(p), 0) / ps.length) : 0;
  const cerrados = arr('proyectos').filter(p => p.estado === 'finalizado').length;
  const gente = arr('usuarios').filter(u => u.activo !== false && u.rol !== 'admin').map(u => {
    const mis = ps.filter(p => (p.asignados || []).includes(u.id));
    const ck = arr('proyectos').reduce((t, p) => t + (p.checklist || []).filter(c => c.hecho && c.por === u.id).length, 0);
    const regs = arr('proyectos').reduce((t, p) => t + (p.bitacora || []).filter(b => b.por === u.id).length, 0);
    const ult = arr('eventos').filter(e => e.por === u.id).sort((a, b) => b.ts.localeCompare(a.ts))[0];
    return { u, mis, ck, regs, ult };
  }).sort((a, b) => b.mis.length - a.mis.length || (a.u.nombre || '').localeCompare(b.u.nombre || ''));
  const estado = p => atraso(p) ? '<span class="tag mal">Atrasado</span>' : !prog.has(p.id) ? '<span class="tag warn">Sin equipo</span>' : avanceGeneral(p) >= 100 ? '<span class="tag ok">Completo</span>' : '<span class="tag info">En curso</span>';
  return `<div class="barra"><h1 class="tit-v">Reporte de avance</h1><span class="sp"></span><span class="small muted">${fechaLarga(hoy())}</span><button class="btn s" onclick="window.print()">Imprimir / PDF</button></div>
  <div class="kpis"><div><b>${ps.length}</b><span>Proyectos activos</span></div><div><b>${prom}%</b><span>Avance promedio</span></div><div><b class="${at.length ? 'txt-mal' : ''}">${at.length}</b><span>Atrasados</span></div><div><b class="${sinProg.length ? 'txt-warn' : ''}">${sinProg.length}</b><span>Sin equipo asignado</span></div><div><b>${cerrados}</b><span>Finalizados</span></div></div>
  <section class="card"><h2>Proyectos</h2>${ps.length ? `<div class="tabla-scroll"><table class="tabla-s rep"><tr><th>Proyecto</th><th>Avance general</th><th class="n">Checklist</th><th class="n">Etapas</th><th>Etapa actual</th><th class="n">Días</th><th>Personal</th><th>Estado</th></tr>
    ${ps.map(p => { const g = avanceGeneral(p), d = p.fechaInicio && p.fechaInicio <= hoy() ? L.diasLaborablesEntre(p.fechaInicio, hoy()) : 0; return `<tr data-on="irProyNov" data-arg="${p.id}" class="fila-link"><td><span class="codigo">${esc(p.codigo)}</span><div class="small muted">${esc(cliNombre(p.sigla))} · ${esc(p.tipo)}</div></td>
      <td>${barra(g, atraso(p) ? 'mal' : g >= 100 ? 'ok' : '')} <b>${g}%</b></td><td class="n">${avance(p)}%<div class="small muted">${(p.checklist || []).filter(c => c.hecho).length}/${(p.checklist || []).length}</div></td><td class="n">${etapasPct(p)}%</td>
      <td class="small">${esc(etapaActual(p))}</td><td class="n">${d}${p.diasEstimados ? ' / ' + p.diasEstimados : ''}</td><td class="small">${asignadosProy(p).map(esc).join(', ') || '<span class="muted">—</span>'}</td><td>${estado(p)}${atraso(p) ? `<div class="small muted">${esc(atraso(p))}</div>` : ''}</td></tr>`; }).join('')}</table></div>` : '<p class="vacio">No hay proyectos activos.</p>'}</section>
  <section class="card"><h2>Personal</h2>${gente.length ? `<div class="tabla-scroll"><table class="tabla-s"><tr><th>Persona</th><th class="n">Proyectos activos</th><th class="n">Ítems completados</th><th class="n">Registros de campo</th><th>Última actividad</th></tr>
    ${gente.map(x => `<tr><td><b>${esc(x.u.nombre || x.u.id)}</b><div class="small muted">${esc(L.ROLES[x.u.rol] || '')}</div></td><td class="n">${x.mis.length}<div class="small muted">${x.mis.map(p => esc(p.codigo)).join(', ')}</div></td><td class="n">${x.ck}</td><td class="n">${x.regs}</td><td class="small">${x.ult ? esc(x.ult.texto.slice(0, 60)) + ' · ' + tiempoRel(x.ult.ts) : '<span class="muted">—</span>'}</td></tr>`).join('')}</table></div>` : '<p class="vacio">Sin personal registrado.</p>'}</section>
  ${tablaProductividad()}
  <p class="small muted">Avance general = promedio entre el checklist y las etapas. Atrasado = pasó la fecha pactada o los días estimados sin terminar la ejecución.</p>`;
}

/* ================= Empresas ================= */
function vEmpresas() {
  const q = (st.qe || '').toLowerCase(), z = st.ze || '';
  const acts = arr('actividades').filter(a => a.estado !== 'cancelada' && a.clienteSigla);
  let cs = arr('clientes').map(c => {
    const vis = acts.filter(a => a.clienteSigla === c.sigla && a.fecha <= hoy()).sort((a, b) => b.fecha.localeCompare(a.fecha));
    const prox = acts.filter(a => a.clienteSigla === c.sigla && a.fecha > hoy()).sort((a, b) => a.fecha.localeCompare(b.fecha))[0];
    const proyectos = arr('proyectos').filter(p => p.sigla === c.sigla);
    return { c, vis, prox, proyectos };
  });
  if (z) cs = cs.filter(x => (x.c.zona || '') === (z === 'sin' ? '' : z));
  if (q) cs = cs.filter(x => [x.c.sigla, x.c.nombre, x.c.direccion, x.c.ciudad, x.c.contacto].join(' ').toLowerCase().includes(q));
  cs.sort((a, b) => (b.vis[0] ? b.vis[0].fecha : '').localeCompare(a.vis[0] ? a.vis[0].fecha : '') || a.c.sigla.localeCompare(b.c.sigla));
  const sinDir = arr('clientes').filter(c => !c.direccion && !c.ubicacion).length;
  const maps = c => c.ubicacion && /^https?:\/\//.test(c.ubicacion) ? c.ubicacion : 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent([c.direccion, c.ciudad].filter(Boolean).join(', ') || c.ubicacion || c.nombre);
  const ruta = c => 'https://www.google.com/maps/dir/?api=1&destination=' + encodeURIComponent(c.ubicacion && !/^https?:/.test(c.ubicacion) ? c.ubicacion : [c.direccion, c.ciudad].filter(Boolean).join(', ') || c.nombre);
  return `<div class="barra"><h1 class="tit-v">Empresas</h1><span class="sp"></span><button class="btn p" data-on="editCliente">${icon('plus')} Nueva empresa</button></div>
  <div class="barra filtros"><select data-change="zonaE" aria-label="Zona"><option value="">Todas las zonas</option>${Object.entries(L.ZONA_CORTA).map(([k, v]) => `<option value="${k}"${z === k ? ' selected' : ''}>${v}</option>`).join('')}<option value="sin"${z === 'sin' ? ' selected' : ''}>Sin zona</option></select>
  <input type="search" placeholder="Buscar empresa, dirección, contacto…" value="${esc(st.qe || '')}" data-input="buscarE" aria-label="Buscar empresa"></div>
  ${sinDir ? `<p class="small muted">${sinDir} empresa(s) aún sin dirección. Tócalas para completarla.</p>` : ''}
  ${['centro', 'norte', 'occidente', 'antioquia', 'otra', ''].map(zk => { const g = cs.filter(x => (x.c.zona || '') === zk); return g.length ? `<section class="zona-mod"><h2>${zk ? esc(L.ZONAS[zk]) : 'Sin zona asignada'} <span class="tag">${g.length}</span></h2>${zk ? '' : '<p class="small muted">Elige la zona en cada empresa para moverla a su módulo.</p>'}${tarjetasEmp(g)}</section>` : ''; }).join('') || '<p class="vacio">No hay empresas con ese filtro.</p>'}`;
  function tarjetasEmp(cs) { return `<div class="grid-p">${cs.map(({ c, vis, prox, proyectos }) => `<div class="card emp">
    <div class="p-top"><span class="codigo">${esc(c.sigla)}</span>${c.zona ? `<span class="tag">${L.ZONA_CORTA[c.zona]}</span>` : '<span class="tag warn">Sin zona</span>'}${c.grupo === 'GHT' ? '<span class="tag ght">GHT</span>' : ''}<span class="sp"></span><button class="btn s" data-on="editCliente" data-arg="${esc(c.sigla)}">Editar</button></div>
    <div class="p-desc">${esc(c.nombre && c.nombre !== c.sigla ? c.nombre : c.sigla)}</div>
    <div class="meta">${c.direccion ? esc(c.direccion) + (c.ciudad ? ', ' + esc(c.ciudad) : '') : '<span class="muted">Sin dirección</span>'}</div>
    ${c.contacto || c.telefono ? `<div class="small">${c.contacto ? esc(c.contacto) : ''}${c.telefono ? ` · <a class="lnk" href="tel:${esc(c.telefono.replace(/[^\d+]/g, ''))}">${esc(c.telefono)}</a>` : ''}</div>` : ''}
    ${c.notas ? `<div class="small muted">${esc(c.notas)}</div>` : ''}
    <div class="small emp-vis">${vis.length ? `Última visita: <b>${fechaCorta(vis[0].fecha)}</b> · ${vis.length} visita(s) en 60 días` : 'Sin visitas recientes'}${prox ? ` · Próxima: <b>${fechaCorta(prox.fecha)}</b>` : ''}${proyectos.length ? ` · ${proyectos.length} proyecto(s)` : ''}</div>
    ${c.direccion || c.ubicacion ? `<div class="fila-btn"><a class="btn s" target="_blank" rel="noopener" href="${esc(maps(c))}">${icon('pin')} Ver en Maps</a><a class="btn s" target="_blank" rel="noopener" href="${esc(ruta(c))}">Cómo llegar</a></div>` : ''}
  ${c.zona ? '' : `<select class="s-zona" data-change="zonaCli" data-arg="${esc(c.sigla)}" aria-label="Asignar zona"><option value="">Asignar zona…</option>${Object.entries(L.ZONA_CORTA).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select>`}
  </div>`).join('')}</div>`; }
}

/* ================= Maletas de herramienta ================= */
// Contenido de cada maleta (en el recurso) + movimientos de entrega y devolución con novedades.
const esMaleta = r => r && r.tipo === 'herramienta' && (/maleta/i.test(r.nombre) || (r.contenido || []).length);
const lineasCont = txt => String(txt || '').split('\n').map(l => l.trim()).filter(Boolean).map(l => { const m = /^(\d+)\s*[x×]?\s+(.+)$/i.exec(l); return { id: uid('h'), item: (m ? m[2] : l).trim(), cant: m ? Number(m[1]) : 1 }; });
const contTxt = cont => (cont || []).map(h => (h.cant > 1 ? h.cant + ' ' : '') + h.item).join('\n');
function movsMaleta(rid) { return arr('maletas').filter(m => m.recursoId === rid).sort((a, b) => b.ts.localeCompare(a.ts)); }
function estadoMaleta(rid) { const u = movsMaleta(rid)[0]; return u && u.tipo === 'entrega' ? { fuera: true, mov: u } : { fuera: false, mov: u }; }
function vMaletas() {
  const ms = recursos(true).filter(esMaleta);
  return `<div class="barra"><h1 class="tit-v">Maletas de herramienta</h1></div>
  <p class="small muted">Al entregar una maleta se revisa lo que lleva; al devolverla se marca cada herramienta y se reporta cualquier novedad.</p>
  <div class="grid-p">${ms.map(r => { const e = estadoMaleta(r.id), cont = r.contenido || [], m = e.mov, nov = m && m.tipo === 'devolucion' ? (m.items || []).filter(i => i.estado !== 'ok') : [];
    return `<div class="card maleta${e.fuera ? ' fuera' : ''}${nov.length ? ' con-nov' : ''}"><div class="p-top"><b>${esc(r.nombre)}</b><span class="sp"></span>${e.fuera ? `<span class="tag info">Entregada</span>` : '<span class="tag ok">En bodega</span>'}${nov.length ? '<span class="tag mal">Novedad</span>' : ''}</div>
      ${e.fuera ? `<div class="small">A <b>${esc(persona(m.responsable || m.por))}</b> · ${fechaCorta(m.fecha)}${m.codigo ? ' · ' + esc(m.codigo) : ''}</div>` : m ? `<div class="small muted">Devuelta por ${esc(persona(m.por))} · ${tiempoRel(m.ts)}</div>` : ''}
      ${nov.length ? `<div class="small txt-mal">${nov.map(i => `${i.estado === 'falta' ? 'Falta' : 'Dañado'}: ${esc(i.item)}${i.nota ? ' (' + esc(i.nota) + ')' : ''}`).join('<br>')}</div>` : ''}
      <details><summary class="small">${cont.length} herramienta(s)</summary><ul class="lista-h">${cont.map(h => `<li>${h.cant > 1 ? `<b>${h.cant}</b> ` : ''}${esc(h.item)}</li>`).join('') || '<li class="muted">Sin contenido registrado.</li>'}</ul></details>
      <div class="fila-btn">${e.fuera ? `<button class="btn s p" data-on="movMaleta" data-arg="${r.id}|devolucion">Registrar devolución</button>` : `<button class="btn s p" data-on="movMaleta" data-arg="${r.id}|entrega">Registrar entrega</button>`}${esAdmin() ? `<button class="btn s" data-on="editRecurso" data-arg="${r.id}">Editar contenido</button>` : ''}<button class="btn s" data-on="histMaleta" data-arg="${r.id}">Historial</button></div></div>`; }).join('') || '<p class="vacio">No hay maletas registradas. Créalas en Ajustes → Recursos (tipo Herramientas, con "Maleta" en el nombre).</p>'}</div>`;
}
function movMaleta(arg) {
  const [rid, tipo] = arg.split('|'), r = S.data.recursos.get(rid), cont = r.contenido || [], e = estadoMaleta(rid);
  if (!cont.length) return toast(esAdmin() ? 'Primero registra el contenido de la maleta (Editar contenido).' : 'Esta maleta aún no tiene contenido registrado. Avísale al administrador.', 'mal');
  const prev = tipo === 'devolucion' && e.mov ? e.mov : null;
  const mios = arr('proyectos').filter(p => p.estado === 'activo' && (esAdmin() || (p.asignados || []).includes(S.email)));
  openModal(`<h2>${tipo === 'entrega' ? 'Entrega' : 'Devolución'} · ${esc(r.nombre)}</h2>
  ${tipo === 'entrega' ? `<div class="f2"><div><label for="mm_r">Responsable</label><select id="mm_r">${(esAdmin() ? usuarios() : usuarios().filter(u => u.id === S.email)).map(u => `<option value="${esc(u.id)}"${u.id === S.email ? ' selected' : ''}>${esc(u.nombre || u.id)}</option>`).join('')}</select></div><div><label for="mm_p">Proyecto (opcional)</label><select id="mm_p"><option value="">—</option>${mios.map(p => `<option value="${p.id}">${esc(p.codigo)}</option>`).join('')}</select></div></div>`
    : `<p class="small">Entregada a <b>${esc(persona(prev.responsable || prev.por))}</b> el ${fechaCorta(prev.fecha)}${prev.codigo ? ' para ' + esc(prev.codigo) : ''}.</p>`}
  <p class="small muted">${tipo === 'entrega' ? 'Marca lo que va completo. Si algo no está, cámbialo a "Falta" o "Dañado".' : 'Revisa cada herramienta antes de recibirla.'}</p>
  <div class="chk-h">${cont.map(h => `<div class="fila-h"><span>${h.cant > 1 ? `<b>${h.cant}</b> ` : ''}${esc(h.item)}</span><select data-h="${h.id}" aria-label="Estado de ${esc(h.item)}"><option value="ok">✓ Completo</option><option value="falta">Falta</option><option value="danada">Dañado</option></select><input data-hn="${h.id}" placeholder="Nota" aria-label="Nota de ${esc(h.item)}"></div>`).join('')}</div>
  <label for="mm_n">Observaciones</label><textarea id="mm_n" rows="2"></textarea>
  <div class="fila-btn"><span class="sp"></span><button class="btn" data-on="cerrar">Cancelar</button><button class="btn p" data-on="guardarMovMaleta" data-arg="${arg}">Guardar ${tipo === 'entrega' ? 'entrega' : 'devolución'}</button></div>`, true);
}
async function guardarMovMaleta(arg) {
  const [rid, tipo] = arg.split('|'), r = S.data.recursos.get(rid), e = estadoMaleta(rid);
  const items = (r.contenido || []).map(h => ({ item: h.item, cant: h.cant, estado: $(`[data-h="${h.id}"]`).value, nota: $(`[data-hn="${h.id}"]`).value.trim() }));
  const nov = items.filter(i => i.estado !== 'ok'), pid = tipo === 'entrega' ? $('#mm_p').value : (e.mov && e.mov.proyectoId) || '', p = pid ? proy(pid) : null;
  const responsable = tipo === 'entrega' ? $('#mm_r').value : (e.mov && (e.mov.responsable || e.mov.por)) || S.email;
  const mov = { id: uid('mv'), recursoId: rid, maleta: r.nombre, tipo, fecha: hoy(), ts: new Date().toISOString(), por: S.email, responsable, proyectoId: pid, codigo: p ? p.codigo : '', items, novedades: nov.length, nota: $('#mm_n').value.trim() };
  closeModal();
  const txt = `${tipo === 'entrega' ? 'entregó' : 'devolvió'} ${r.nombre}${tipo === 'entrega' && responsable !== S.email ? ' a ' + persona(responsable) : ''}${nov.length ? ' con novedad: ' + nov.map(i => (i.estado === 'falta' ? 'falta ' : 'dañado ') + i.item).join(', ') : ' completa'}`;
  evento(nov.length ? 'maleta-nov' : 'maleta', txt, p);
  await seguro(() => guardar('maletas', mov), nov.length ? `Guardado con ${nov.length} novedad(es)` : (tipo === 'entrega' ? 'Entrega registrada' : 'Devolución registrada: completa'));
}
function histMaleta(rid) {
  const r = S.data.recursos.get(rid), ms = movsMaleta(rid).slice(0, 30);
  openModal(`<h2>Historial · ${esc(r.nombre)}</h2>${ms.map(m => `<div class="bit"><small>${fechaCorta(m.fecha)} · ${esc(persona(m.por))}${m.codigo ? ' · ' + esc(m.codigo) : ''}</small><b>${m.tipo === 'entrega' ? 'Entrega a ' + esc(persona(m.responsable || m.por)) : 'Devolución'}</b>${m.novedades ? ` <span class="tag mal">${m.novedades} novedad(es)</span><div class="small">${(m.items || []).filter(i => i.estado !== 'ok').map(i => `${i.estado === 'falta' ? 'Falta' : 'Dañado'}: ${esc(i.item)}${i.nota ? ' (' + esc(i.nota) + ')' : ''}`).join('<br>')}</div>` : ' · completa'}${m.nota ? `<div class="small muted">${esc(m.nota)}</div>` : ''}</div>`).join('') || '<p class="vacio">Sin movimientos (últimos 4 meses).</p>'}
  <div class="fila-btn"><span class="sp"></span><button class="btn" data-on="cerrar">Cerrar</button></div>`, true);
}

const H = {
  cerrar: closeModal, salirApp: () => salir(),
  editStar: id => editStar(id), borrarStar: id => { if (confirm('¿Eliminar este servicio Starlink?')) seguro(() => borrar('bandeja', id).then(closeModal), 'Servicio eliminado'); },
  guardarStar: id => seguro(async () => { if (await guardarStar(id)) closeModal(); }),
  agendarStar: id => seguro(async () => { const r = await guardarStar(id); if (!r) return; editAct(null, { titulo: 'Starlink · ' + (SL_TIPOS[r.tipo] || '') + ' · ' + r.cliente, lugar: [r.direccion, r.municipio, r.depto].filter(Boolean).join(', '), notas: [r.solicitante && 'Solicita: ' + r.solicitante, r.telefono && 'Tel: ' + r.telefono, r.kit && 'Kit: ' + r.kit, r.notas].filter(Boolean).join('\n'), fecha: r.fecha, tipo: 'visita', bandejaId: r.id }); }),
  slCSV: () => { const f = slFiltrados(), cab = ['Fecha', 'Estado', 'Tipo', 'Solicita', 'Cliente', 'Teléfono', 'Municipio', 'Departamento', 'Dirección', 'Técnico', 'Kit', 'Valor', ...SL_COSTOS.map(c => c[1]), 'Utilidad', 'Factura', 'Fecha pago', 'Notas'];
    const filas = f.map(r => [r.fecha, SL_EST[r.estado], SL_TIPOS[r.tipo], r.solicitante, r.cliente, r.telefono, r.municipio, r.depto, r.direccion, r.tecnico ? persona(r.tecnico) : '', r.kit, r.valor || 0, ...SL_COSTOS.map(c => r[c[0]] || 0), slUtil(r), r.factura, r.fechaPago, r.notas]);
    const csv = '\ufeff' + [cab, ...filas].map(l => l.map(x => '"' + String(x ?? '').replace(/"/g, '""') + '"').join(';')).join('\r\n');
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' })); a.download = 'starlink-' + (st.slMes || 'todo') + '.csv'; a.click(); }, verComoTec: () => { try { sessionStorage.setItem('ips-ver-tec', verTec ? '0' : '1'); } catch (e) {} location.hash = '#proyectos'; location.reload(); },
  entrarGoogle: () => entrar().catch(e => toast(e.code === 'auth/unauthorized-domain' ? 'Falta autorizar este dominio en Firebase (ver guía, paso 4).' : 'No se pudo iniciar sesión.', 'mal')),
  entrarDemoBtn: () => { const e = $('#demoMail').value.trim().toLowerCase(); if (!e) return; entrarDemo(e); fase = 'app'; leerHash(); render(); },
  sembrar: async () => {
    const ops = L.RECURSOS_INICIALES.map(([id, nombre, tipo], i) => ({ col: 'recursos', obj: { id, nombre, tipo, activo: true, orden: i } }))
      .concat(L.SIGLAS_INICIALES.filter(s => !S.data.clientes.get(s)).map(s => ({ col: 'clientes', obj: { id: s, sigla: s, nombre: s, zona: '', grupo: '' } })));
    if (!cfg('general').publicToken) ops.push({ col: 'config', obj: { id: 'general', publicToken: tokenNuevo() } });
    await seguro(() => lote(ops), 'Datos iniciales cargados');
  },
  libre: () => libre(), capturar, guardarNota,
  nuevaAct: arg => editAct(null, arg === 'provisional' ? { estado: 'provisional', fecha: hoy() } : null),
  nuevaActFecha: f => editAct(null, { estado: 'provisional', fecha: f }),
  editAct: id => { if (id) editAct(id); }, guardarAct,
  borrarAct: id => confirmar('Se eliminará esta actividad y se liberará su espacio.', () => { const a = S.data.actividades.get(id); if (a && a.calId) drive('agenda', { borrar: true, calId: a.calId }).catch(() => {}); return seguro(() => borrar('actividades', id), 'Actividad eliminada'); }),
  ponerHora: arg => { const [h, d] = arg.split('|'); $('#fa_jor').checked = false; $('#fa_ini').value = h; $('#fa_fin').value = fromMin(toMin(h) + Number(d)); revisarAct(); },
  pista: (id, el, ev) => {
    if (ev.target !== el && !ev.target.classList.contains('jor') && !ev.target.classList.contains('ahora')) return;
    if (!esAdmin()) return;
    const rect = el.getBoundingClientRect(), r0 = Number(el.dataset.r0), span = Number(el.dataset.span);
    let m = r0 + (ev.clientX - rect.left) / rect.width * span; m = Math.floor(m / 30) * 30;
    editAct(null, { fecha: el.dataset.fecha, inicio: fromMin(m), fin: fromMin(m + 60), recursos: id ? [id] : [] });
  },
  celdaSemana: (arg, el, ev) => { if (ev.target !== el) return; const [r, f] = arg.split('|'); editAct(null, { fecha: f, recursos: [r], jornadaCompleta: recTipo(r) === 'equipo' }); },
  despNav: n => { st.fecha = n === '0' ? hoy() : ymd(addDays(parseD(st.fecha), Number(n) * (st.modoDesp === 'semana' ? 7 : 1))); ir('despacho/' + st.fecha); },
  despModo: m => { st.modoDesp = m; render(); },
  irAg: f => ir('agenda/' + f), abrirDibujo: () => abrirDibujo(), dibujarSobre: id => { const f = FT.lista.find(x => x.id === id); abrirDibujo(f ? (f.img || verCache.get(f.id) || f.mini) : null); }, dibColor: c => { DIB.color = c; document.querySelectorAll('.dib-c').forEach(b => b.classList.toggle('on', b.dataset.arg === c)); }, dibDeshacer: () => { DIB.trazos.pop(); pintarDib(); }, dibLimpiar: () => { DIB.trazos = []; pintarDib(); }, dibFondo: k => { DIB.fondoTipo = k; DIB.img = null; pintarDib(); }, dibGuardar: () => guardarDibujo(),
  informeCliente: id => informeCliente(id), infRevisar: () => revisarInforme(), infAplicar: i => aplicarCorreccion(Number(i)), infPublicar: id => publicarInforme(id), aceptarSug: id => aceptarSug(id), descartarSug: id => { const d = [...descartadas(), id]; try { localStorage.setItem('ips-sug-desc', JSON.stringify(d.slice(-200))); } catch (e) {} render(); }, aceptarTodas: async () => { for (const x of sugerencias(semanaDe(st.fecha || hoy()).filter(f => f >= hoy()))) await aceptarSug(x.id, true); toast('Sugerencias aplicadas'); }, capInput: (v) => { st.cap = v; const el = $('#cap_prev'); if (el) el.innerHTML = chipsCaptura(parseCaptura(v)); }, capturaRapida: () => capturaRapida(), tareaHecha: id => { const b = S.data.bandeja.get(id); if (b) seguro(() => actualizar('bandeja', id, { estado: b.estado === 'hecho' ? 'pendiente' : 'hecho', hechoEn: new Date().toISOString() })); },
  aTarea: id => seguro(() => actualizar('bandeja', id, { clase: 'tarea', fecha: hoy(), prioridad: (S.data.bandeja.get(id) || {}).prioridad || 2 }), 'Pasó a tus tareas de hoy'),
  aProyecto: id => aProyecto(id), guardarAProyecto: id => guardarAProyecto(id), prioTarea: id => { const b = S.data.bandeja.get(id); if (b) actualizar('bandeja', id, { prioridad: ((b.prioridad || 2) % 3) + 1 }).catch(() => {}); }, iniciarJor: () => marcarJor('inicio'), finalizarJor: () => marcarJor('fin'), pedirExtra: () => pedirExtra(), autorizarExtra: k => autorizarExtra(k), reintentarUbi: () => { JOR.err = null; vigilarUbi(true); render(); }, verNovPer: () => verNovPer(), guardarNovPer: () => guardarNovPer(), borrarNovPer: id => borrarNovPer(id), agNav: n => { const d = parseD(st.agDia || hoy()); st.agDia = n === '0' ? hoy() : ymd(new Date(d.getFullYear(), d.getMonth() + Number(n), 1)); ir('agenda/' + st.agDia); }, nuevaAg: f => editAct(null, { fecha: f || hoy() }),
  irDia: f => { closeModal(); st.modoDesp = 'dia'; ir('despacho/' + f); },
  mesNav: n => { const [y, m] = st.mes.split('-').map(Number); st.mes = n === '0' ? mesStr(new Date()) : mesStr(new Date(y, m - 1 + Number(n), 1)); ir('calendario/' + st.mes); },
  programarNota: id => { const b = S.data.bandeja.get(id); editAct(null, { titulo: b.texto.slice(0, 80), notas: b.texto, clienteSigla: b.clienteSigla, bandejaId: id, fecha: hoy() }); },
  provisionalNota: id => { const b = S.data.bandeja.get(id); editAct(null, { titulo: b.texto.slice(0, 80), notas: b.texto, clienteSigla: b.clienteSigla, bandejaId: id, estado: 'provisional', fecha: hoy() }); },
  estadoNota: arg => { const [id, e] = arg.split('|'); seguro(() => actualizar('bandeja', id, { estado: e }), e === 'hecho' ? 'Marcado como hecho' : 'Descartado'); },
  nuevoProy: id => nuevoProy(id || null), finalizarProy, guardarProy: id => guardarProy(id || null),
  borrarProy: id => confirmar('Se eliminará el proyecto con su checklist. Las actividades ya agendadas se conservan.', () => seguro(async () => { await borrar('proyectos', id); ir('proyectos'); }, 'Proyecto eliminado')),
  filtroP: f => { st.filtro = f; render(); },
  addCk: pid => agregarEn(pid, 'checklist', 'ck_new', { hecho: false }),
  editLista, guardarLista, guardarRegistro, verFoto, guardarTodo, editEquipo, guardarEquipo, verNovedades, movMaleta, guardarMovMaleta, histMaleta,
  irProyNov: pid => { closeModal(); ir('proyecto/' + pid); },
  permisoAvisos: async () => { try { const r = await Notification.requestPermission(); toast(r === 'granted' ? 'Avisos activados en este dispositivo' : 'No se activaron los avisos', r === 'granted' ? '' : 'mal'); if (r === 'granted') notificar('IPSUPPORT', 'Así te llegarán las novedades del equipo.'); verNovedades(); } catch (e) { toast('Este navegador no permite avisos', 'mal'); } },
  quitarSel: i => { FT.sel.splice(Number(i), 1); render(); },
  borrarFotoB: id => confirmar('La foto se eliminará para todos (en Drive queda en la papelera).', async () => { const f = FT.lista.find(x => x.id === id); try { if (f && f.driveId) await drive('borrar', { proyecto: FT.pid, archivo: f.driveId }).catch(e => console.warn(e)); await borrarFoto(FT.pid, id); toast('Foto eliminada'); } catch (e) { toast('No se pudo eliminar', 'mal'); } }, 'Eliminar'),
  addFalta: pid => agregarEn(pid, 'faltantes', 'fl_new', { resuelto: false }),
  addBit: pid => agregarEn(pid, 'bitacora', 'bt_new'),
  resolverFalta: arg => { const [pid, fid] = arg.split('|'); const p = proy(pid); seguro(() => actualizar('proyectos', pid, { faltantes: p.faltantes.map(f => f.id === fid ? { ...f, resuelto: true, resueltoPor: S.email } : f) })); },
  cicloEtapa: arg => { const [pid, i] = arg.split('|'), p = proy(pid), et = p.etapas.map((e, k) => k === Number(i) ? { ...e, estado: e.estado === 'pendiente' ? 'hecho' : e.estado === 'hecho' ? 'na' : 'pendiente', fecha: e.estado === 'pendiente' ? hoy() : null } : e); seguro(() => guardar('proyectos', { ...p, etapas: et })); },
  programarObra, guardarObra: async pid => { const r = planObra(pid); if (r.choques.length) return toast('Hay días ocupados. Cambia equipo, fecha o herramientas.', 'mal'); if (!r.acts.length) return; closeModal(); await seguro(() => lote(r.acts.map(a => ({ col: 'actividades', obj: a }))), `${r.acts.length} día(s) programados`); },
  entregaMat: pid => { const p = proy(pid); editAct(null, { tipo: 'entrega', titulo: 'Entrega de material ' + p.codigo, proyectoId: pid, clienteSigla: p.sigla, lugar: p.lugar || '', recursos: ['carro'], fecha: L.siguienteLaborable(hoy()) }); },
  motivoAtraso: pid => { openModal(`<h2>Motivo del atraso</h2><label for="ma_m">Motivo</label><select id="ma_m">${L.MOTIVOS_ATRASO.map(m => `<option>${m}</option>`).join('')}</select><label for="ma_n">Detalle</label><input id="ma_n"><div class="fila-btn"><span class="sp"></span><button class="btn" data-on="cerrar">Cancelar</button><button class="btn p" data-on="guardarMotivo" data-arg="${pid}">Guardar</button></div>`); },
  guardarMotivo: pid => { const p = proy(pid); const a = [...(p.atrasos || []), { fecha: hoy(), motivo: $('#ma_m').value, nota: $('#ma_n').value.trim(), por: S.email }]; closeModal(); seguro(() => guardar('proyectos', { ...p, atrasos: a }), 'Motivo registrado'); },
  editMat, guardarMat, filaMat: () => { const t = $('#mt'); t.insertAdjacentHTML('beforeend', editMat.fila({ id: uid('m'), item: '', cantidad: '' })); },
  progNav: n => { st.fechaProg = ymd(addDays(parseD(st.fechaProg), Number(n))); ir('programacion/' + st.fechaProg); },
  publicarDia, copiarLink: async () => { try { await navigator.clipboard.writeText(linkPublico()); toast('Link copiado'); } catch (e) { toast('Copia el link manualmente'); } },
  guardarDrive: async () => { const u = $('#aj_drive').value.trim(); if (u && !/^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(u)) return toast('Pega la dirección de la aplicación web (termina en /exec)', 'mal'); await seguro(() => guardar('config', { ...cfg('general'), id: 'general', driveUrl: u }), u ? 'Drive conectado' : 'Drive desconectado'); },
  regenerarLink: () => confirmar('El link actual dejará de funcionar. Tendrás que enviar el nuevo al equipo y volver a publicar.', async () => { await seguro(() => guardar('config', { ...cfg('general'), id: 'general', publicToken: tokenNuevo() }), 'Link nuevo creado. Vuelve a publicar la programación.'); }, 'Generar nuevo'),
  editUsuario: id => editUsuario(id || null),
  guardarUsuario: async id => { const e = (id || $('#us_e').value).trim().toLowerCase(); if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e)) return toast('Correo no válido', 'mal'); closeModal(); await seguro(() => guardar('usuarios', { id: e, nombre: $('#us_n').value.trim(), rol: $('#us_r').value, activo: $('#us_a').checked }), 'Usuario guardado'); },
  borrarUsuario: id => confirmar('Esta persona ya no podrá entrar.', () => seguro(() => borrar('usuarios', id), 'Usuario eliminado')),
  editCliente: id => editCliente(id || null),
  guardarCliente: async id => { const s = (id || $('#cl_s').value).trim().toUpperCase().replace(/\s+/g, ''); if (!s) return toast('Escribe la sigla', 'mal'); if (!$('#cl_n').value.trim() || !$('#cl_z').value || !$('#cl_u').value.trim()) return toast('Nombre de la empresa, zona y ubicación en Google Maps son obligatorios', 'mal'); if (!id && S.data.clientes.get(s)) return toast('Esa sigla ya existe', 'mal'); closeModal(); const prev = S.data.clientes.get(s) || {}; await seguro(() => guardar('clientes', { ...prev, id: s, sigla: s, nombre: $('#cl_n').value.trim() || s, zona: $('#cl_z').value, grupo: $('#cl_g').checked ? 'GHT' : '', direccion: $('#cl_d').value.trim(), ciudad: $('#cl_c').value.trim(), ubicacion: $('#cl_u').value.trim(), contacto: $('#cl_k').value.trim(), telefono: $('#cl_t').value.trim(), notas: $('#cl_o').value.trim() }), 'Empresa guardada'); },
  borrarCliente: id => confirmar('Se eliminará el cliente ' + esc(id) + '. Los proyectos conservan su código.', () => seguro(() => borrar('clientes', id), 'Cliente eliminado')),
  editRecurso: id => editRecurso(id || null),
  guardarRecurso: async id => { const n = $('#rc_n').value.trim(); if (!n) return toast('Escribe el nombre', 'mal'); closeModal(); const prev = id ? S.data.recursos.get(id) : {}; const t = $('#rc_t').value, cont = t === 'herramienta' ? lineasCont($('#rc_h').value).map(h => { const v = (prev.contenido || []).find(x => x.item.toLowerCase() === h.item.toLowerCase()); return v ? { ...h, id: v.id } : h; }) : []; await seguro(() => guardar('recursos', { ...prev, id: id || uid('rec'), nombre: n, tipo: t, activo: $('#rc_a').checked, contenido: cont }), 'Recurso guardado'); },
  borrarRecurso: id => confirmar('Se eliminará el recurso. Las actividades pasadas conservan la referencia.', () => seguro(() => borrar('recursos', id), 'Recurso eliminado')),
  borrarDemo: () => confirmar('Se borrarán todos los datos de demostración de este navegador.', async () => { localStorage.removeItem('ips-demo'); location.reload(); }, 'Borrar'),
};
const CH = {
  fotosSel, zonaCli: (sig, el) => { if (el.value) seguro(() => actualizar('clientes', sig, { zona: el.value }), 'Zona asignada'); },
  zonaE: (a, el) => { st.ze = el.value; render(); },
  despFecha: (a, el) => { if (el.value) { st.fecha = el.value; ir('despacho/' + el.value); } },
  progFecha: (a, el) => { if (el.value) { st.fechaProg = el.value; ir('programacion/' + el.value); } },
  toggleHerr: (a, el) => { st.herr = el.checked; render(); },
  tipoF: (a, el) => { st.tipoF = el.value; render(); },
  toggleCk,
};
document.addEventListener('click', e => { const el = e.target.closest('[data-on]'); if (!el || !el.dataset.on) return; const fn = H[el.dataset.on]; if (!fn) return; if (el.tagName === 'A' && !el.getAttribute('href')) e.preventDefault(); fn(el.dataset.arg, el, e); });
document.addEventListener('change', e => { const el = e.target.closest('[data-change]'); if (el && CH[el.dataset.change]) CH[el.dataset.change](el.dataset.arg, el, e); });
document.addEventListener('input', e => { if (e.target.id === 'cap_t') H.capInput(e.target.value); });
document.addEventListener('change', e => { const k = { sl_mes: 'slMes', sl_est: 'slEst', sl_dep: 'slDep' }[e.target.id]; if (k) { st[k] = e.target.value; render(); } });
document.addEventListener('change', e => { if (e.target.id === 'dib_foto' && e.target.files[0]) { const r = new FileReader(); r.onload = () => { const im = new Image(); im.onload = () => { DIB.img = im; DIB.fondoTipo = 'foto'; pintarDib(); }; im.src = r.result; }; r.readAsDataURL(e.target.files[0]); e.target.value = ''; } });
document.addEventListener('keydown', e => { if (e.target.id === 'cap_t' && e.key === 'Enter') { e.preventDefault(); capturaRapida(); } });
document.addEventListener('input', e => { const el = e.target.closest('[data-input]'); if (el && el.dataset.input === 'buscarE') { st.qe = el.value; clearTimeout(H.qeT); H.qeT = setTimeout(() => { render(); const i = document.querySelector('[data-input="buscarE"]'); if (i) { i.focus(); i.setSelectionRange(i.value.length, i.value.length); } }, 250); } });
document.addEventListener('input', e => { const el = e.target.closest('[data-input]'); if (el && el.dataset.input === 'buscarP') { st.q = el.value; clearTimeout(H.qT); H.qT = setTimeout(() => { render(); const i = document.querySelector('[data-input="buscarP"]'); if (i) { i.focus(); i.setSelectionRange(i.value.length, i.value.length); } }, 250); } });
$('#fab').addEventListener('click', () => {
  openModal(`<h2>Agregar</h2><div class="menu-fab"><button class="btn grande" data-on="capturar">${icon('plus')}<span><b>Nota rápida</b><small>Lo que te pidieron, sin fecha</small></span></button>
  <button class="btn grande" data-on="nuevaAct" data-arg="provisional">${icon('hold')}<span><b>Reserva provisional</b><small>Aparta el espacio mientras confirmas</small></span></button>
  <button class="btn grande" data-on="nuevaAct">${icon('cal')}<span><b>Actividad</b><small>Visita, reunión, entrega, compra…</small></span></button>
  <button class="btn grande" data-on="libre">${icon('search')}<span><b>¿Estoy libre?</b><small>Antes de decir que sí</small></span></button></div>`);
});
