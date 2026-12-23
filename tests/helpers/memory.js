// Atrapy do testów jednostkowych: localStorage i Firebase SDK w pamięci.

export function memoryStorage(init = {}) {
  const m = new Map(Object.entries(init));
  return {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => { m.set(k, String(v)); },
    removeItem: (k) => { m.delete(k); },
    dump: () => Object.fromEntries(m)
  };
}

/**
 * Minimalna atrapa Firestore + Auth (tylko funkcje używane przez cloud.js).
 * Jedna „baza” może być współdzielona przez kilka „urządzeń” (fakeSdk(db)).
 */
export function fakeDb() {
  // fail: kolejka błędów — kolejne operacje (getDocs/getDoc/commit) rzucą je po kolei.
  return { docs: new Map(), listeners: new Set(), writes: 0, fail: [], tokenRefreshes: 0 };
}

export function fakeSdk(db, { user = null } = {}) {
  let authCb = null;
  const authObj = {
    get currentUser() { return auth.current && { ...auth.current, getIdToken: async (force) => { if (force) db.tokenRefreshes++; return 'token'; } }; }
  };
  const failIfQueued = () => { if (db.fail.length) throw db.fail.shift(); };
  const auth = {
    current: user,
    getAuth: () => authObj,
    GoogleAuthProvider: class {},
    signInWithPopup: async () => { auth.current = user || { uid: 'u1', email: 'a@b.c', displayName: 'Ala', photoURL: '' }; await authCb(auth.current); },
    signInWithRedirect: async () => {},
    signOut: async () => { auth.current = null; await authCb(null); },
    onAuthStateChanged: (_a, cb) => { authCb = cb; Promise.resolve().then(() => cb(auth.current)); },
    getRedirectResult: async () => null
  };
  const pathOf = (ref) => ref.path;
  const snapOf = (prefix) => ({
    metadata: { hasPendingWrites: false },
    docs: [...db.docs.entries()].filter(([p]) => p.startsWith(prefix + '/') && !p.slice(prefix.length + 1).includes('/'))
      .map(([p, v]) => ({ id: p.slice(prefix.length + 1), data: () => v }))
  });
  const notify = () => { for (const l of db.listeners) l.cb(snapOf(l.prefix)); };
  const fs = {
    getFirestore: () => ({}),
    collection: (_db, ...parts) => ({ path: parts.join('/') }),
    doc: (a, ...parts) => ({ path: (a.path ? [a.path, ...parts] : parts).join('/') }),
    getDocs: async (col) => { failIfQueued(); return snapOf(col.path); },
    getDoc: async (ref) => (failIfQueued(), { exists: () => db.docs.has(pathOf(ref)), data: () => db.docs.get(pathOf(ref)) }),
    writeBatch: () => {
      const ops = [];
      return {
        set: (ref, v) => ops.push(() => db.docs.set(pathOf(ref), v)),
        delete: (ref) => ops.push(() => db.docs.delete(pathOf(ref))),
        commit: async () => { failIfQueued(); ops.forEach((op) => op()); db.writes++; notify(); }
      };
    },
    onSnapshot: (col, cb) => { const l = { prefix: col.path, cb }; db.listeners.add(l); return () => db.listeners.delete(l); }
  };
  return { app: { initializeApp: () => ({}) }, auth, fs };
}

/** Czeka, aż skończą się zaległe obietnice i timery 0 ms. */
export const flush = async (n = 5) => { for (let i = 0; i < n; i++) await new Promise((r) => setImmediate(r)); };
