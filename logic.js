// Lógica pura: fechas, horario, festivos de Colombia, conflictos y catálogos.
export const pad = n => String(n).padStart(2, '0');
export const ymd = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
export const parseD = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
export const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
export const hoy = () => ymd(new Date());
export const toMin = h => { if (!h) return null; const [a, b] = h.split(':').map(Number); return a * 60 + (b || 0); };
export const fromMin = m => pad(Math.floor(m / 60)) + ':' + pad(m % 60);
export const fmt12 = h => { if (!h) return ''; let [a, b] = h.split(':').map(Number); const s = a >= 12 ? 'pm' : 'am'; a = a % 12 || 12; return a + ':' + pad(b) + ' ' + s; };
export const DIAS = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
export const DIAS3 = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
export const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
export const fechaLarga = s => { const d = parseD(s); return DIAS[d.getDay()] + ' ' + d.getDate() + ' de ' + MESES[d.getMonth()]; };
export const uid = p => p + '-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/* ---------- Horario laboral ---------- */
export const HORARIO = { 1: ['06:30', '14:30'], 2: ['06:30', '14:30'], 3: ['06:30', '14:30'], 4: ['06:30', '14:30'], 5: ['06:30', '14:30'], 6: ['07:00', '11:00'], 0: null };
export function jornada(fecha) { if (esFestivo(fecha)) return null; return HORARIO[parseD(fecha).getDay()] || null; }
export function esLaborable(fecha) { return !!jornada(fecha); }
export function siguienteLaborable(fecha) { let d = parseD(fecha); for (let i = 0; i < 15; i++) { d = addDays(d, 1); if (esLaborable(ymd(d))) return ymd(d); } return ymd(addDays(parseD(fecha), 1)); }
export function fueraDeHorario(fecha, ini, fin) {
  const j = jornada(fecha); if (!j) return true;
  if (!ini) return false;
  return toMin(ini) < toMin(j[0]) || toMin(fin || ini) > toMin(j[1]);
}
export function diasLaborablesEntre(desde, hasta) { // inclusive
  if (!desde || !hasta || hasta < desde) return 0;
  let n = 0, d = parseD(desde); const h = parseD(hasta);
  while (d <= h) { if (esLaborable(ymd(d))) n++; d = addDays(d, 1); }
  return n;
}
export function sumarLaborables(desde, n) { // fecha del día laborable n (1 = desde si es laborable)
  let d = parseD(desde), c = 0;
  for (let i = 0; i < 400; i++) { if (esLaborable(ymd(d))) { c++; if (c >= n) return ymd(d); } d = addDays(d, 1); }
  return ymd(d);
}

/* ---------- Festivos de Colombia (Ley 51 de 1983 / Ley Emiliani) ---------- */
function pascua(y) {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3),
    h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451),
    mes = Math.floor((h + l - 7 * m + 114) / 31), dia = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(y, mes - 1, dia);
}
const lunesSiguiente = d => addDays(d, (8 - d.getDay()) % 7);
const cacheF = {};
export function festivos(y) {
  if (cacheF[y]) return cacheF[y];
  const f = {}, put = (d, n) => { f[ymd(d)] = n; };
  put(new Date(y, 0, 1), 'Año Nuevo'); put(new Date(y, 4, 1), 'Día del Trabajo'); put(new Date(y, 6, 20), 'Independencia');
  put(new Date(y, 7, 7), 'Batalla de Boyacá'); put(new Date(y, 11, 8), 'Inmaculada Concepción'); put(new Date(y, 11, 25), 'Navidad');
  [[0, 6, 'Reyes Magos'], [2, 19, 'San José'], [5, 29, 'San Pedro y San Pablo'], [7, 15, 'Asunción de la Virgen'], [9, 12, 'Día de la Raza'], [10, 1, 'Todos los Santos'], [10, 11, 'Independencia de Cartagena']]
    .forEach(([m, d, n]) => put(lunesSiguiente(new Date(y, m, d)), n));
  const p = pascua(y);
  put(addDays(p, -3), 'Jueves Santo'); put(addDays(p, -2), 'Viernes Santo');
  put(lunesSiguiente(addDays(p, 39)), 'Ascensión del Señor'); put(lunesSiguiente(addDays(p, 60)), 'Corpus Christi'); put(lunesSiguiente(addDays(p, 68)), 'Sagrado Corazón');
  return (cacheF[y] = f);
}
export const esFestivo = fecha => festivos(Number(fecha.slice(0, 4)))[fecha] || null;

/* ---------- Catálogos ---------- */
export const TIPOS_PROYECTO = ['Seguridad – Alarmas', 'Seguridad – Cámaras (CCTV)', 'Seguridad contra incendios', 'Tecnología', 'Datos y seguridad', 'Soporte', 'Mantenimiento', 'Visita técnica / propuesta'];
export const ETAPAS = ['Propuesta', 'Acta aprobada por cliente', 'Cronograma', 'Compra material de tecnología', 'Material de ferretería', 'Alquiler de andamios (si se requiere)', 'Entrega en sitio', 'Ejecución', 'Pruebas', 'Entrega administrativa final', 'Facturación'];
export const PLANTILLAS = {
  'Seguridad – Cámaras (CCTV)': ['Instalación de cableado estructurado (tubería, cableado, soportes)', 'Instalación de dispositivos – cámaras', 'Configuración de los dispositivos', 'Orden de servicio del día de trabajo', 'Pruebas de conectividad', 'Pruebas de visual', 'Validar enfoque con el jefe de seguridad', 'Validar si es proyecto GHT o de la empresa cliente', 'Registro fotográfico de avances', 'Registro fotográfico final', 'Orden de servicio final'],
  _general: ['Revisión en sitio / levantamiento', 'Instalación', 'Configuración', 'Pruebas', 'Orden de servicio del día de trabajo', 'Validar si es proyecto GHT o de la empresa cliente', 'Registro fotográfico de avances', 'Registro fotográfico final', 'Orden de servicio final']
};
export const plantillaPara = tipo => PLANTILLAS[tipo] || PLANTILLAS._general;
/* Modelos a la mano: al crear o editar un proyecto se carga uno y se ajusta a mano. */
export const VACIO = 'Vacío (lo escribo yo)';
export const MODELOS_CHECKLIST = {
  'Instalación de cámaras (CCTV)': PLANTILLAS['Seguridad – Cámaras (CCTV)'],
  'Mantenimiento preventivo de cámaras': ['Orden de servicio del día de trabajo', 'Revisión del estado físico de cámaras y soportes', 'Limpieza de cámaras (domos y lentes)', 'Revisión de conectores, cableado y fuentes', 'Verificar grabación en DVR/NVR y estado del disco', 'Revisar fecha y hora del sistema', 'Ajuste de enfoque y ángulos', 'Validar visual con el jefe de seguridad', 'Registro fotográfico antes y después', 'Informe de hallazgos y recomendaciones', 'Orden de servicio final'],
  'Mantenimiento preventivo general': ['Orden de servicio del día de trabajo', 'Inspección del estado de los equipos', 'Limpieza de equipos', 'Revisión de conexiones y alimentación eléctrica', 'Pruebas de funcionamiento', 'Registro fotográfico antes y después', 'Informe de hallazgos y recomendaciones', 'Orden de servicio final'],
  'Visita técnica / levantamiento': ['Confirmar la visita con el cliente', 'Recorrido del sitio con el responsable', 'Levantar requerimientos del cliente', 'Tomar medidas y rutas de cableado', 'Identificar puntos de energía y red', 'Registro fotográfico del sitio', 'Validar si es proyecto GHT o de la empresa cliente', 'Elaborar la propuesta formal', 'Enviar la propuesta al cliente'],
  'Soporte técnico': ['Entender la falla reportada', 'Diagnóstico en sitio', 'Solución o corrección', 'Pruebas de funcionamiento con el cliente', 'Registro fotográfico', 'Orden de servicio final'],
  'Instalación general': PLANTILLAS._general,
  [VACIO]: []
};
export const MODELOS_ETAPAS = {
  'Proyecto completo': ETAPAS,
  'Mantenimiento': ['Programar fecha con el cliente', 'Ejecución', 'Informe y orden de servicio', 'Entrega administrativa final', 'Facturación'],
  'Visita y propuesta': ['Agendar visita', 'Visita y levantamiento de información', 'Elaboración de la propuesta', 'Envío de la propuesta al cliente', 'Respuesta del cliente'],
  'Soporte': ['Recepción del caso', 'Ejecución', 'Solución y pruebas', 'Orden de servicio final', 'Facturación'],
  [VACIO]: []
};
export const modeloPorTipo = tipo => ({
  'Seguridad – Cámaras (CCTV)': ['Instalación de cámaras (CCTV)', 'Proyecto completo'],
  'Mantenimiento': ['Mantenimiento preventivo general', 'Mantenimiento'],
  'Soporte': ['Soporte técnico', 'Soporte'],
  'Visita técnica / propuesta': ['Visita técnica / levantamiento', 'Visita y propuesta']
}[tipo] || ['Instalación general', 'Proyecto completo']);
export const TIPOS_ACT = { visita: 'Visita a cliente', reunion: 'Reunión', obra: 'Ejecución de proyecto', entrega: 'Entrega de material (carro)', compra: 'Compra de material', empresa: 'Pendiente de la empresa', personal: 'Personal', otro: 'Otro' };
export const ZONAS = { centro: 'Zona centro (Chía)', norte: 'Zona norte (Tocancipá, Gachancipá, Ubaté, Nemocón, Zipaquirá)', occidente: 'Zona occidente (Puente Piedra, Facatativá, El Rosal)', antioquia: 'Zona Antioquia (La Ceja, Rionegro, Medellín)', otra: 'Otra' };
export const ZONA_CORTA = { centro: 'Centro', norte: 'Norte', occidente: 'Occidente', antioquia: 'Antioquia', otra: 'Otra' };
export const SIGLAS_INICIALES = ['AB', 'SZ', 'TM', 'AJ', 'LN', 'IB', 'LV', 'FV', 'AL', 'PL', 'QFC', 'CP', 'UB', 'PP', 'ER', 'MG', 'SC', 'HA', 'RQ', 'RF', 'FG', 'SANTANA', 'SB', 'ML', 'QA', 'QA2', 'MO', 'SNF', 'FL', 'FA', 'OL'];
export const RECURSOS_INICIALES = [
  ['yo', 'Cesar Ricaurte (coordinador)', 'persona'], ['eq1', 'Equipo 1', 'equipo'], ['eq2', 'Equipo 2', 'equipo'], ['eq3', 'Equipo 3', 'equipo'], ['carro', 'Carro', 'vehiculo'],
  ['esc-doble', 'Escalera doble', 'herramienta'], ['esc-tijera', 'Escalera tijera', 'herramienta'], ['esc-pesada', 'Escalera doble pesada', 'herramienta'], ['esc-3p', 'Escalera 3 pasos', 'herramienta'], ['esc-gris', 'Escalera doble gris', 'herramienta'],
  ['maleta1', 'Maleta de herramienta 1', 'herramienta'], ['maleta2', 'Maleta de herramienta 2', 'herramienta'], ['maleta3', 'Maleta de herramienta 3', 'herramienta'], ['andamio', 'Andamio (alquiler)', 'herramienta']
];
export const TIPO_RECURSO = { persona: 'Personas', equipo: 'Equipos de trabajo', vehiculo: 'Vehículo', herramienta: 'Herramientas' };
export const ROLES = { admin: 'Administrador', lider: 'Líder de equipo', tecnico: 'Técnico' };
export const SOLICITANTES = { cliente: 'Cliente', gerencia: 'Gerencia', empresa: 'La empresa', personal: 'Personal' };
export const MOTIVOS_ATRASO = ['Falta material', 'Cliente no disponible', 'Falta herramienta', 'Carro ocupado', 'Clima', 'Cambio de alcance', 'Personal insuficiente', 'Otro'];

/* ---------- Conflictos ---------- */
export function rangoAct(a) {
  if (a.jornadaCompleta || !a.inicio) { const j = jornada(a.fecha) || ['06:30', '14:30']; return a.jornadaCompleta ? [toMin(j[0]), toMin(j[1])] : [toMin(a.inicio || j[0]), toMin(a.fin || j[1])]; }
  return [toMin(a.inicio), toMin(a.fin || fromMin(toMin(a.inicio) + 60))];
}
export function conflictos(act, todas) {
  const [s, e] = rangoAct(act), out = [];
  const rec = new Set(act.recursos || []), per = new Set(act.personas || []);
  for (const o of todas) {
    if (o.id === act.id || o.fecha !== act.fecha || o.estado === 'cancelada') continue;
    const [os, oe] = rangoAct(o);
    if (!(s < oe && os < e)) continue;
    const r = (o.recursos || []).filter(x => rec.has(x)), p = (o.personas || []).filter(x => per.has(x));
    if (r.length || p.length) out.push({ act: o, recursos: r, personas: p });
  }
  return out;
}
export function avisosZona(act, todas, clientes) {
  const z = act.clienteSigla && clientes[act.clienteSigla] ? clientes[act.clienteSigla].zona : null;
  if (!z || z === 'otra') return [];
  const rec = new Set([...(act.recursos || []), ...(act.personas || [])]), out = [];
  for (const o of todas) {
    if (o.id === act.id || o.fecha !== act.fecha || o.estado === 'cancelada' || !o.clienteSigla) continue;
    const oz = clientes[o.clienteSigla] && clientes[o.clienteSigla].zona;
    if (!oz || oz === 'otra' || oz === z) continue;
    if ([...(o.recursos || []), ...(o.personas || [])].some(x => rec.has(x))) out.push({ act: o, zona: oz, fuerte: z === 'antioquia' || oz === 'antioquia' });
  }
  return out;
}
export function dentroDe(fecha, dias) { return (parseD(fecha) - parseD(hoy())) / 864e5 <= dias; }
