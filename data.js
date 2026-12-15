// Capa de datos: Firebase (Firestore + Auth con Google, con caché sin conexión) o modo demostración (localStorage).
import { CONFIG } from './config.js';
import { ymd, addDays } from './logic.js';

export const COLS = ['actividades', 'proyectos', 'clientes', 'recursos', 'usuarios', 'bandeja', 'config', 'maletas', 'eventos', 'presencia'];
export const S = { modo: null, user: null, email: null, rol: null, listo: false, online: navigator.onLine, data: {} };
COLS.forEach(c => S.data[c] = new Map());

let FB = null, fs = null, auth = null, onChangeCb = () => {}, unsubs = [];
const SDK = 'https://www.gstatic.com/firebasejs/10.12.2/';
export const configurado = () => !!(CONFIG.firebase && CONFIG.firebase.apiKey && CONFIG.firebase.projectId);

export async function iniciar(onChange, onAuth) {
  onChangeCb = onChange;
  window.addEventListener('online', () => { S.online = true; onChange('red'); });
  window.addEventListener('offline', () => { S.online = false; onChange('red'); });
  if (!configurado()) return Promise.resolve().then(() => iniciarDemo(onAuth)); // después de cargar todo el módulo
  S.modo = 'firebase';
  const [appM, authM, fsM] = await Promise.all([import(SDK + 'firebase-app.js'), import(SDK + 'firebase-auth.js'), import(SDK + 'firebase-firestore.js')]);
  FB = { ...appM, ...authM, ...fsM };
  const app = FB.initializeApp(CONFIG.firebase);
  try { fs = FB.initializeFirestore(app, { localCache: FB.persistentLocalCache({ tabManager: FB.persistentMultipleTabManager() }) }); }
  catch (e) { fs = FB.getFirestore(app); }
  auth = FB.getAuth(app);
  await FB.setPersistence(auth, FB.browserLocalPersistence).catch(() => {});
  FB.onAuthStateChanged(auth, async u => {
    unsubs.forEach(f => f()); unsubs = []; COLS.forEach(c => S.data[c].clear());
    S.user = u; S.email = u ? (u.email || '').toLowerCase() : null; S.rol = null; S.listo = false;
    if (!u) { onAuth('salida'); return; }
    await cargarRol();
    onAuth(S.rol ? 'entrada' : 'no-autorizado');
    if (S.rol) suscribir();
  });
}
async function cargarRol() {
  const boot = (CONFIG.administradorInicial || '').toLowerCase();
  if (S.email === boot) { S.rol = 'admin'; return; }
  try {
    const snap = await FB.getDoc(FB.doc(fs, 'usuarios', S.email));
    const u = snap.exists() ? snap.data() : null;
    S.rol = u && u.activo !== false ? (u.rol || 'tecnico') : null;
  } catch (e) { S.rol = null; }
}
function suscribir() {
  const desde = ymd(addDays(new Date(), -60));
  const escuchar = (col, ref) => unsubs.push(FB.onSnapshot(ref, { includeMetadataChanges: false }, snap => {
    snap.docChanges().forEach(ch => { if (ch.type === 'removed') S.data[col].delete(ch.doc.id); else S.data[col].set(ch.doc.id, { ...ch.doc.data(), id: ch.doc.id }); });
    S.listo = true; onChangeCb(col);
  }, err => { console.warn(col, err.code); onChangeCb('error:' + col); }));
  escuchar('actividades', FB.query(FB.collection(fs, 'actividades'), FB.where('fecha', '>=', desde)));
  // Líderes y técnicos solo reciben los proyectos donde están asignados.
  const colP = FB.collection(fs, 'proyectos');
  escuchar('proyectos', S.rol === 'admin' ? colP : FB.query(colP, FB.where('asignados', 'array-contains', S.email)));
  ['clientes', 'recursos', 'usuarios', 'config'].forEach(c => escuchar(c, FB.collection(fs, c)));
  escuchar('maletas', FB.query(FB.collection(fs, 'maletas'), FB.where('ts', '>=', addDays(new Date(), -120).toISOString())));
  if (S.rol === 'admin') {
    escuchar('bandeja', FB.collection(fs, 'bandeja'));
    escuchar('eventos', FB.query(FB.collection(fs, 'eventos'), FB.where('ts', '>=', addDays(new Date(), -14).toISOString())));
    escuchar('presencia', FB.collection(fs, 'presencia'));
  }
}
export async function entrar() {
  if (S.modo !== 'firebase') return;
  const prov = new FB.GoogleAuthProvider(); prov.setCustomParameters({ prompt: 'select_account' });
  try { await FB.signInWithPopup(auth, prov); }
  catch (e) { if (e.code === 'auth/popup-blocked' || e.code === 'auth/operation-not-supported-in-this-environment') await FB.signInWithRedirect(auth, prov); else throw e; }
}
export async function salir() { if (S.modo === 'firebase') await FB.signOut(auth); else { localStorage.removeItem('ips-demo-user'); location.reload(); } }

const limpio = o => JSON.parse(JSON.stringify(o, (k, v) => v === undefined ? null : v));
export async function guardar(col, obj) {
  const o = limpio({ ...obj, actualizado: new Date().toISOString(), actualizadoPor: S.email });
  S.data[col].set(o.id, o); onChangeCb(col);
  if (S.modo === 'firebase') { const { id, ...rest } = o; await FB.setDoc(FB.doc(fs, col, id), rest); } else guardarDemo();
  return o;
}
export async function actualizar(col, id, campos) { // actualización parcial (lo que pueden hacer los técnicos)
  const prev = S.data[col].get(id); if (!prev) return;
  const c = limpio({ ...campos, actualizado: new Date().toISOString(), actualizadoPor: S.email });
  S.data[col].set(id, { ...prev, ...c }); onChangeCb(col);
  if (S.modo === 'firebase') await FB.updateDoc(FB.doc(fs, col, id), c); else guardarDemo();
}
export async function borrar(col, id) {
  S.data[col].delete(id); onChangeCb(col);
  if (S.modo === 'firebase') await FB.deleteDoc(FB.doc(fs, col, id)); else guardarDemo();
}
export async function lote(ops) { // [{col, obj}] escritura en grupo
  for (const { col, obj } of ops) S.data[col].set(obj.id, limpio(obj));
  onChangeCb('lote');
  if (S.modo === 'firebase') {
    for (let i = 0; i < ops.length; i += 400) {
      const b = FB.writeBatch(fs);
      ops.slice(i, i + 400).forEach(({ col, obj }) => { const { id, ...rest } = limpio({ ...obj, actualizado: new Date().toISOString(), actualizadoPor: S.email }); b.set(FB.doc(fs, col, id), rest); });
      await b.commit();
    }
  } else guardarDemo();
}
// Datos privados de un proyecto (costos y proveedores): solo administradores.
export async function leerPrivado(proyId) {
  if (S.modo === 'firebase') { const s = await FB.getDoc(FB.doc(fs, 'proyectos', proyId, 'privado', 'costos')); return s.exists() ? s.data() : {}; }
  return JSON.parse(localStorage.getItem('ips-priv-' + proyId) || '{}');
}
export async function guardarPrivado(proyId, data) {
  if (S.modo === 'firebase') await FB.setDoc(FB.doc(fs, 'proyectos', proyId, 'privado', 'costos'), limpio(data));
  else localStorage.setItem('ips-priv-' + proyId, JSON.stringify(data));
}
// Fotos del registro de campo: subcolección proyectos/{id}/fotos (imagen comprimida dentro del documento).
const fotosDemo = pid => { try { return JSON.parse(localStorage.getItem('ips-fotos-' + pid) || '[]'); } catch (e) { return []; } };
const demoFotoCb = {};
export function escucharFotos(pid, cb) {
  if (S.modo !== 'firebase') { demoFotoCb[pid] = cb; cb(fotosDemo(pid)); return () => { delete demoFotoCb[pid]; }; }
  return FB.onSnapshot(FB.query(FB.collection(fs, 'proyectos', pid, 'fotos'), FB.orderBy('ts', 'desc')),
    s => cb(s.docs.map(d => ({ ...d.data(), id: d.id }))), e => { console.warn('fotos', e.code); cb([], e); });
}
export function guardarFoto(pid, foto) { // no se espera la confirmación: sin señal queda en cola y se envía después
  const o = limpio({ ...foto, por: S.email, ts: new Date().toISOString() });
  if (S.modo === 'firebase') { const { id, ...rest } = o; return FB.setDoc(FB.doc(fs, 'proyectos', pid, 'fotos', id), rest); }
  const l = fotosDemo(pid); l.unshift(o); localStorage.setItem('ips-fotos-' + pid, JSON.stringify(l)); if (demoFotoCb[pid]) demoFotoCb[pid](l); return Promise.resolve();
}
export function actualizarFoto(pid, id, campos, quitarImg) { // pasa la foto a Drive: guarda el id y quita la imagen pesada
  if (S.modo !== 'firebase') return Promise.resolve();
  const c = limpio(campos); if (quitarImg) c.img = FB.deleteField();
  return FB.updateDoc(FB.doc(fs, 'proyectos', pid, 'fotos', id), c);
}
export async function tokenSesion() { return S.modo === 'firebase' && auth.currentUser ? auth.currentUser.getIdToken() : null; }
export function borrarFoto(pid, id) {
  if (S.modo === 'firebase') return FB.deleteDoc(FB.doc(fs, 'proyectos', pid, 'fotos', id));
  const l = fotosDemo(pid).filter(f => f.id !== id); localStorage.setItem('ips-fotos-' + pid, JSON.stringify(l)); if (demoFotoCb[pid]) demoFotoCb[pid](l); return Promise.resolve();
}

// Programación pública (link sin cuenta)
export async function publicar(token, contenido) {
  const doc = { json: JSON.stringify(contenido), publicado: new Date().toISOString() };
  if (S.modo === 'firebase') await FB.setDoc(FB.doc(fs, 'publico', token), doc);
  else localStorage.setItem('ips-pub-' + token, JSON.stringify(doc));
}

/* ---------- Modo demostración ---------- */
function iniciarDemo(onAuth) {
  S.modo = 'demo';
  try { const raw = JSON.parse(localStorage.getItem('ips-demo') || '{}'); COLS.forEach(c => (raw[c] || []).forEach(o => S.data[c].set(o.id, o))); } catch (e) {}
  const u = localStorage.getItem('ips-demo-user');
  if (u) { S.email = u; S.rol = 'admin'; S.listo = true; onAuth('entrada'); } else onAuth('salida');
}
export function entrarDemo(email) { localStorage.setItem('ips-demo-user', email); S.email = email; S.rol = 'admin'; S.listo = true; }
function guardarDemo() { const o = {}; COLS.forEach(c => o[c] = [...S.data[c].values()]); try { localStorage.setItem('ips-demo', JSON.stringify(o)); } catch (e) {} }
