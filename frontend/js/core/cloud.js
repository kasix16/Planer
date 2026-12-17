// Logowanie Google i synchronizacja z Cloud Firestore.
// Dane: users/{uid}/sections/{docId} — patrz toDocs() w sync.js.
// Stary format (jeden dokument users/{uid} z polem `data`) jest wczytywany raz i scalany.
import { toDocs, fromDocs } from './sync.js';

const FB_VERSION = '13.2.0';
const PUSH_DELAY = 800;

export function message(e) {
  const code = (e && e.code) || '';
  if (code.includes('unauthorized-domain')) return 'Dodaj adres tej strony w Firebase → Authentication → Ustawienia → Autoryzowane domeny.';
  if (code.includes('permission-denied')) return 'Baza odrzuciła zapis — sprawdź reguły Firestore (plik firestore.rules).';
  if (code.includes('popup-closed')) return '';
  return (e && e.message) || 'Wystąpił błąd synchronizacji.';
}

/**
 * Łączy Store z Firestore. `sdk` można podmienić w testach.
 * @param {ReturnType<import('./store.js').createStore>} store
 * @param {object} cfg konfiguracja Firebase
 * @param {{ sdk?: () => Promise<{app: object, auth: object, fs: object}>, setTimeout?: Function, clearTimeout?: Function }} [opts]
 */
export async function connectCloud(store, cfg, opts = {}) {
  if (!cfg || !cfg.apiKey || !cfg.projectId) return null;
  const set = opts.setTimeout || setTimeout, clear = opts.clearTimeout || clearTimeout;
  const status = (s, err) => { store.cloud.status = s; if (err !== undefined) store.cloud.error = err; store.emit(); };
  store.cloud.enabled = true;
  status('connecting');

  let sdk;
  try {
    sdk = await (opts.sdk || loadSdk)();
  } catch (e) {
    console.error(e);
    status('error', 'Nie udało się połączyć z Firebase (brak internetu?). Dane zapisują się lokalnie.');
    return null;
  }
  const { app: appMod, auth, fs } = sdk;
  const app = appMod.initializeApp(cfg);
  const a = auth.getAuth(app);
  const db = fs.getFirestore(app);

  let unsub = null, timer = null;
  let pushed = {}; // docId → ostatnio wysłana/odebrana treść

  const sections = (u) => fs.collection(db, 'users', u.uid, 'sections');

  async function push() {
    const user = store.cloud.user;
    if (!user) return;
    const docs = toDocs(store.data, store.stamps);
    const changed = Object.keys(docs).filter((id) => docs[id] !== pushed[id]);
    const removed = Object.keys(pushed).filter((id) => !(id in docs));
    if (!changed.length && !removed.length) { status('synced'); return; }
    try {
      status('saving');
      const batch = fs.writeBatch(db);
      for (const id of changed) batch.set(fs.doc(sections(user), id), { json: docs[id], updatedAt: store.data.updatedAt || 0 });
      for (const id of removed) batch.delete(fs.doc(sections(user), id));
      await batch.commit();
      pushed = docs;
      status('synced', '');
    } catch (e) { status('error', message(e)); }
  }
  const schedule = () => { if (!store.cloud.user) return; clear(timer); timer = set(push, PUSH_DELAY); };
  store.afterSave = schedule;

  const readDocs = (snap) => { const out = {}; snap.docs.forEach((d) => { out[d.id] = d.data().json; }); return out; };

  function receive(docs) {
    if (!Object.keys(docs).length) return true;
    pushed = { ...docs };
    const { data, stamps } = fromDocs(docs);
    return store.applyRemote(data, stamps);
  }

  async function onUser(user) {
    if (unsub) { unsub(); unsub = null; }
    pushed = {};
    store.cloud.user = user ? { uid: user.uid, email: user.email || '', name: user.displayName || '', photo: user.photoURL || '' } : null;
    if (!user) { status('signedout'); return; }
    try {
      const docs = readDocs(await fs.getDocs(sections(user)));
      let needPush;
      if (Object.keys(docs).length) {
        if (!store.data.updatedAt) { // nic tu jeszcze nie zapisano — bierzemy dane z chmury w całości
          const { data, stamps } = fromDocs(docs);
          pushed = { ...docs };
          store.replace(data, stamps);
          needPush = false;
        } else needPush = receive(docs);
      } else {
        const legacy = await fs.getDoc(fs.doc(db, 'users', user.uid));
        const old = legacy.exists() ? legacy.data() : null;
        if (old && old.data) {
          const data = JSON.parse(old.data);
          if (!store.data.updatedAt) store.replace(data); else store.applyRemote(data, {});
        }
        needPush = true;
      }
      if (needPush) await push(); else status('synced', '');
      unsub = fs.onSnapshot(sections(user), (snap) => {
        if (snap.metadata.hasPendingWrites) return;
        const incoming = readDocs(snap);
        if (Object.keys(incoming).every((id) => incoming[id] === pushed[id]) && Object.keys(pushed).every((id) => id in incoming)) return;
        if (receive(incoming)) schedule();
      });
    } catch (e) { status('error', message(e)); }
  }

  store.signIn = async () => {
    const provider = new auth.GoogleAuthProvider();
    try { await auth.signInWithPopup(a, provider); } catch (e) {
      if (e && (e.code === 'auth/popup-blocked' || e.code === 'auth/operation-not-supported-in-this-environment')) await auth.signInWithRedirect(a, provider);
      else status(store.cloud.status, message(e));
    }
  };
  store.signOut = async () => { await auth.signOut(a); };

  auth.onAuthStateChanged(a, onUser);
  try { await auth.getRedirectResult(a); } catch { /* pomiń */ }
  return { push };
}

async function loadSdk() {
  const base = `https://www.gstatic.com/firebasejs/${FB_VERSION}/`;
  const [app, auth, fs] = await Promise.all([
    import(base + 'firebase-app.js'),
    import(base + 'firebase-auth.js'),
    import(base + 'firebase-firestore.js')
  ]);
  return { app, auth, fs };
}
