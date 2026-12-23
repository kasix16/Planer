// Logowanie Google i synchronizacja z Cloud Firestore.
// Dane: users/{uid}/sections/{docId} — patrz toDocs() w sync.js.
// Stary format (jeden dokument users/{uid} z polem `data`) jest wczytywany raz i scalany.
import { toDocs, fromDocs } from './sync.js';

const FB_VERSION = '13.2.0';
const PUSH_DELAY = 800;

const isDenied = (e) => ((e && e.code) || '').includes('permission-denied');
const isTooLarge = (e) => /exceeds the maximum|too large|too big|payload size/i.test((e && e.message) || '');
const isOffline = (e) => /unavailable|network-request-failed|offline/i.test(((e && e.code) || '') + ' ' + ((e && e.message) || ''));

/** Komunikat dla użytkownika — konkretny dla najczęstszych przyczyn. */
export function message(e) {
  const code = (e && e.code) || '';
  if (code.includes('unauthorized-domain')) return 'Dodaj adres tej strony w Firebase → Authentication → Ustawienia → Autoryzowane domeny.';
  if (code.includes('popup-closed')) return '';
  if (isDenied(e)) return 'Baza odmówiła dostępu. Wyloguj się i zaloguj ponownie; jeśli to nie pomoże, sprawdź reguły Firestore (backend/firestore.rules).';
  if (isTooLarge(e)) return 'Dane są za duże, żeby zapisać je w chmurze (np. duże zdjęcie profilu). Zmniejsz zdjęcie albo usuń stare wpisy — lokalnie wszystko jest zapisane.';
  if (isOffline(e)) return 'Brak internetu — zmiany są zapisane w tej przeglądarce i wyślą się po połączeniu.';
  return (e && e.message) || 'Wystąpił błąd synchronizacji.';
}

/** Dokładna przyczyna błędu w konsoli (do diagnozy). */
export function logError(where, e) {
  console.error(`[Planer] ${where}:`, (e && e.code) || '(bez kodu)', (e && e.message) || '', e);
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
    logError('ładowanie Firebase SDK', e);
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

  /**
   * Gdy baza odmówi dostępu, odświeża token logowania i próbuje jeszcze raz
   * (pomaga, gdy sesja wygasła albo „zepsuła się”). Drugi błąd idzie dalej.
   */
  async function withAuthRetry(where, fn) {
    try { return await fn(); } catch (e) {
      if (!isDenied(e) || !a.currentUser) throw e;
      logError(`${where} — odmowa dostępu, odświeżam logowanie i ponawiam`, e);
      await a.currentUser.getIdToken(true);
      return fn();
    }
  }

  async function push() {
    const user = store.cloud.user;
    if (!user) return;
    const docs = toDocs(store.data, store.stamps);
    const changed = Object.keys(docs).filter((id) => docs[id] !== pushed[id]);
    const removed = Object.keys(pushed).filter((id) => !(id in docs));
    if (!changed.length && !removed.length) { status('synced'); return; }
    try {
      status('saving');
      await withAuthRetry('zapis', () => {
        const batch = fs.writeBatch(db);
        for (const id of changed) batch.set(fs.doc(sections(user), id), { json: docs[id], updatedAt: store.data.updatedAt || 0 });
        for (const id of removed) batch.delete(fs.doc(sections(user), id));
        return batch.commit();
      });
      pushed = docs;
      status('synced', '');
    } catch (e) { logError('zapis', e); status('error', message(e)); }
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
      const docs = readDocs(await withAuthRetry('odczyt', () => fs.getDocs(sections(user))));
      let needPush;
      if (Object.keys(docs).length) {
        if (!store.data.updatedAt) { // nic tu jeszcze nie zapisano — bierzemy dane z chmury w całości
          const { data, stamps } = fromDocs(docs);
          pushed = { ...docs };
          store.replace(data, stamps);
          needPush = false;
        } else needPush = receive(docs);
      } else {
        const legacy = await withAuthRetry('odczyt starego dokumentu', () => fs.getDoc(fs.doc(db, 'users', user.uid)));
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
      }, (e) => { logError('nasłuch zmian', e); status('error', message(e)); });
    } catch (e) { logError('logowanie / pierwszy odczyt', e); status('error', message(e)); }
  }

  store.signIn = async () => {
    const provider = new auth.GoogleAuthProvider();
    try { await auth.signInWithPopup(a, provider); } catch (e) {
      if (e && (e.code === 'auth/popup-blocked' || e.code === 'auth/operation-not-supported-in-this-environment')) await auth.signInWithRedirect(a, provider);
      else { if (message(e)) logError('logowanie', e); status(store.cloud.status, message(e)); }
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
