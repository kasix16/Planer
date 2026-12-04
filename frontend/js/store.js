/* Przechowywanie danych: przeglądarka (localStorage) + opcjonalnie Firebase. */
(function () {
  const KEY = 'planer-data-v1';
  const FB_VERSION = '13.2.0';
  const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);

  function defaultData() {
    return {
      version: 1,
      updatedAt: 0,
      budget: {
        groups: [
          { id: 'przychody', name: 'Przychody', type: 'income', cats: ['Stypendium', 'Wypłata', 'Korepetycje', 'Vinted', 'Prezenty', 'Inne'] },
          { id: 'rachunki', name: 'Rachunki', type: 'bill', cats: ['Czynsz', 'Cloud', 'Spotify', 'Chmura Apple'] },
          { id: 'wydatki', name: 'Wydatki', type: 'expense', cats: ['Transport', 'Kosmetyki', 'Rozrywka', 'Zdrowie', 'Prezenty', 'Osobiste', 'Inne'] },
          { id: 'jedzenie', name: 'Jedzenie', type: 'expense', cats: ['Zakupy spożywcze', 'Jedzenie na mieście', 'Kawa i przekąski', 'Dostawy jedzenia'] },
          { id: 'moda', name: 'Moda', type: 'expense', cats: ['Ubrania', 'Buty', 'Dodatki', 'Biżuteria'] },
          { id: 'oszczednosci', name: 'Oszczędności', type: 'saving', cats: ['Fundusz awaryjny', 'Wakacje'] }
        ],
        months: {},
        due: {},
        tx: []
      },
      habits: {
        cats: ['Zdrowie i forma', 'Finanse', 'Nauka i kariera', 'Rozwój osobisty', 'Dom', 'Kreatywność', 'Hobby'],
        list: [],
        checks: {}
      },
      gym: {
        templates: [
          { id: uid(), name: 'back workout', emoji: '💙', exercises: [
            { name: 'Podciąganie na maszynie odciążającej', sets: 3, reps: '10' },
            { name: 'Ściąganie drążka z wyciągu górnego nachwytem', sets: 4, reps: '10' },
            { name: 'Wiosłowanie na wyciągu dolnym siedząc', sets: 4, reps: '10' },
            { name: 'Przyciąganie linki wyciągu górnego do bioder', sets: 3, reps: '12' },
            { name: 'Przyciąganie liny z wyciągu do twarzy siedząc', sets: 4, reps: '10' },
            { name: 'Wyciskanie nad głowę na maszynie', sets: 4, reps: '10' }
          ] },
          { id: uid(), name: 'lower body workout 2', emoji: '❤️', exercises: [
            { name: 'Wypychanie bioder ze sztangą', sets: 3, reps: '8–12' },
            { name: 'Przysiad ze sztangą', sets: 3, reps: '8–12' },
            { name: 'Wypychanie nóg na suwnicy poziomej', sets: 3, reps: '8–12' }
          ] },
          { id: uid(), name: 'lower body workout', emoji: '💜', exercises: [
            { name: 'Rumuński martwy ciąg na maszynie Smitha', sets: 4, reps: '10' },
            { name: 'Wejście na skrzynię z hantlami', sets: 6, reps: '10' },
            { name: 'Prostowanie nóg na maszynie siedząc', sets: 4, reps: '10' },
            { name: 'Odwodzenie nóg na maszynie siedząc', sets: 4, reps: '10' },
            { name: 'Odwodzenie nogi w tył z linką wyciągu dolnego', sets: 6, reps: '10' }
          ] },
          { id: uid(), name: 'upper body workout', emoji: '💗', exercises: [
            { name: 'Prostowanie ramion z gryfem wyciągu górnego', sets: 4, reps: '10' },
            { name: 'Uginanie przedramion z drążkiem wyciągu dolnego', sets: 4, reps: '10' },
            { name: 'Uginanie przedramion chwytem młotkowym', sets: 3, reps: '8–12' },
            { name: 'Wyciskanie na maszynie', sets: 4, reps: '10' }
          ] }
        ],
        logs: []
      },
      wishlist: {
        cats: ['Moda', 'Kosmetyki', 'Elektronika', 'Dom', 'Książki', 'Prezenty', 'Inne'],
        items: []
      }
    };
  }

  // Uzupełnia brakujące pola (np. po aktualizacji strony), nie ruszając zapisanych danych.
  function fill(target, defaults) {
    if (Array.isArray(defaults)) return Array.isArray(target) ? target : defaults;
    if (defaults && typeof defaults === 'object') {
      const out = (target && typeof target === 'object' && !Array.isArray(target)) ? target : {};
      for (const k of Object.keys(defaults)) out[k] = (k in out) ? fill(out[k], defaults[k]) : defaults[k];
      return out;
    }
    return target === undefined ? defaults : target;
  }

  const listeners = new Set();
  const Store = {
    data: null,
    uid,
    cloud: { enabled: false, user: null, status: 'local', error: '' },
    onChange(fn) { listeners.add(fn); },
    emit() { listeners.forEach(fn => { try { fn(); } catch (e) { console.error(e); } }); },

    load() {
      let parsed = null;
      try { parsed = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { parsed = null; }
      this.data = parsed ? fill(parsed, defaultData()) : defaultData();
    },
    save() {
      this.data.updatedAt = Date.now();
      try { localStorage.setItem(KEY, JSON.stringify(this.data)); } catch (e) { console.warn('Nie udało się zapisać lokalnie', e); }
      scheduleCloudSave();
    },
    replace(obj) {
      this.data = fill(obj, defaultData());
      try { localStorage.setItem(KEY, JSON.stringify(this.data)); } catch (e) { /* pomiń */ }
      this.dataChanged = true;
      this.emit();
    },
    exportJSON() { return JSON.stringify(this.data, null, 2); },
    importJSON(text) {
      const obj = JSON.parse(text);
      if (!obj || typeof obj !== 'object' || !obj.budget) throw new Error('To nie jest kopia planera.');
      this.replace(obj);
      this.save();
    },
    async signIn() { if (fb) await fb.signIn(); },
    async signOut() { if (fb) await fb.signOut(); }
  };

  // ───────── Firebase (ładowany tylko, gdy uzupełniono konfigurację) ─────────
  let fb = null;
  let saveTimer = null;
  function scheduleCloudSave() {
    if (!fb || !Store.cloud.user) return;
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => fb.push(), 800);
  }

  async function initFirebase() {
    const cfg = window.FIREBASE_CONFIG || {};
    if (!cfg.apiKey || !cfg.projectId) return;
    Store.cloud.enabled = true;
    Store.cloud.status = 'connecting';
    Store.emit();
    try {
      const base = `https://www.gstatic.com/firebasejs/${FB_VERSION}/`;
      const [{ initializeApp }, auth, fs] = await Promise.all([
        import(base + 'firebase-app.js'),
        import(base + 'firebase-auth.js'),
        import(base + 'firebase-firestore.js')
      ]);
      const app = initializeApp(cfg);
      const a = auth.getAuth(app);
      const db = fs.getFirestore(app);
      let unsub = null;

      fb = {
        async signIn() {
          const provider = new auth.GoogleAuthProvider();
          try { await auth.signInWithPopup(a, provider); }
          catch (e) {
            if (e && (e.code === 'auth/popup-blocked' || e.code === 'auth/operation-not-supported-in-this-environment')) {
              await auth.signInWithRedirect(a, provider);
            } else { Store.cloud.error = komunikat(e); Store.emit(); }
          }
        },
        async signOut() { await auth.signOut(a); },
        async push() {
          if (!Store.cloud.user) return;
          try {
            Store.cloud.status = 'saving'; Store.emit();
            await fs.setDoc(fs.doc(db, 'users', Store.cloud.user.uid), {
              data: JSON.stringify(Store.data), updatedAt: Store.data.updatedAt
            });
            Store.cloud.status = 'synced'; Store.cloud.error = ''; Store.emit();
          } catch (e) { Store.cloud.status = 'error'; Store.cloud.error = komunikat(e); Store.emit(); }
        }
      };

      auth.onAuthStateChanged(a, async (user) => {
        if (unsub) { unsub(); unsub = null; }
        Store.cloud.user = user ? { uid: user.uid, email: user.email || '', name: user.displayName || '' } : null;
        if (!user) { Store.cloud.status = 'signedout'; Store.emit(); return; }
        const ref = fs.doc(db, 'users', user.uid);
        try {
          const snap = await fs.getDoc(ref);
          const remote = snap.exists() ? snap.data() : null;
          if (remote && remote.data && (remote.updatedAt || 0) >= (Store.data.updatedAt || 0)) {
            Store.replace(JSON.parse(remote.data));
          } else {
            await fb.push();
          }
          Store.cloud.status = 'synced'; Store.emit();
          // Zmiany z innego urządzenia pojawiają się na bieżąco.
          unsub = fs.onSnapshot(ref, (s) => {
            if (s.metadata.hasPendingWrites || !s.exists()) return;
            const r = s.data();
            if (r && r.data && (r.updatedAt || 0) > (Store.data.updatedAt || 0)) Store.replace(JSON.parse(r.data));
          });
        } catch (e) { Store.cloud.status = 'error'; Store.cloud.error = komunikat(e); Store.emit(); }
      });
      try { await auth.getRedirectResult(a); } catch (e) { /* pomiń */ }
    } catch (e) {
      console.error(e);
      Store.cloud.status = 'error';
      Store.cloud.error = 'Nie udało się połączyć z Firebase. Sprawdź konfigurację w js/firebase-config.js.';
      Store.emit();
    }
  }

  function komunikat(e) {
    const code = (e && e.code) || '';
    if (code.includes('unauthorized-domain')) return 'Dodaj adres tej strony w Firebase → Authentication → Ustawienia → Autoryzowane domeny.';
    if (code.includes('permission-denied')) return 'Baza odrzuciła zapis — sprawdź reguły Firestore (plik firestore.rules).';
    if (code.includes('popup-closed')) return '';
    return (e && e.message) || 'Wystąpił błąd synchronizacji.';
  }

  Store.load();
  window.Store = Store;
  window.addEventListener('load', initFirebase);
})();
