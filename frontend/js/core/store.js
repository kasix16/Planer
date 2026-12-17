// Model danych i zapis w przeglądarce (localStorage). Synchronizację z chmurą robi cloud.js.
import { diff, merge, mergeStamps, pruneStamps } from './sync.js';

export const KEY = 'planer-data-v1';
export const STAMPS_KEY = 'planer-stamps-v1';

export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);

export function defaultData() {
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
      // Stałe id: dwa nowe urządzenia nie zdublują szablonów przy scalaniu.
      templates: [
        { id: 'tpl-back', name: 'back workout', emoji: '💙', exercises: [
          { name: 'Podciąganie na maszynie odciążającej', sets: 3, reps: '10' },
          { name: 'Ściąganie drążka z wyciągu górnego nachwytem', sets: 4, reps: '10' },
          { name: 'Wiosłowanie na wyciągu dolnym siedząc', sets: 4, reps: '10' },
          { name: 'Przyciąganie linki wyciągu górnego do bioder', sets: 3, reps: '12' },
          { name: 'Przyciąganie liny z wyciągu do twarzy siedząc', sets: 4, reps: '10' },
          { name: 'Wyciskanie nad głowę na maszynie', sets: 4, reps: '10' }
        ] },
        { id: 'tpl-lower-2', name: 'lower body workout 2', emoji: '❤️', exercises: [
          { name: 'Wypychanie bioder ze sztangą', sets: 3, reps: '8–12' },
          { name: 'Przysiad ze sztangą', sets: 3, reps: '8–12' },
          { name: 'Wypychanie nóg na suwnicy poziomej', sets: 3, reps: '8–12' }
        ] },
        { id: 'tpl-lower', name: 'lower body workout', emoji: '💜', exercises: [
          { name: 'Rumuński martwy ciąg na maszynie Smitha', sets: 4, reps: '10' },
          { name: 'Wejście na skrzynię z hantlami', sets: 6, reps: '10' },
          { name: 'Prostowanie nóg na maszynie siedząc', sets: 4, reps: '10' },
          { name: 'Odwodzenie nóg na maszynie siedząc', sets: 4, reps: '10' },
          { name: 'Odwodzenie nogi w tył z linką wyciągu dolnego', sets: 6, reps: '10' }
        ] },
        { id: 'tpl-upper', name: 'upper body workout', emoji: '💗', exercises: [
          { name: 'Prostowanie ramion z gryfem wyciągu górnego', sets: 4, reps: '10' },
          { name: 'Uginanie przedramion z drążkiem wyciągu dolnego', sets: 4, reps: '10' },
          { name: 'Uginanie przedramion chwytem młotkowym', sets: 3, reps: '8–12' },
          { name: 'Wyciskanie na maszynie', sets: 4, reps: '10' }
        ] }
      ],
      logs: []
    },
    profile: { name: '', avatar: '' },
    meals: { weeks: {} },
    weight: { goal: 0, entries: [] },
    wishlist: {
      cats: ['Moda', 'Kosmetyki', 'Elektronika', 'Dom', 'Książki', 'Prezenty', 'Inne'],
      items: []
    }
  };
}

/** Uzupełnia brakujące pola (np. po aktualizacji strony), nie ruszając zapisanych danych. */
export function fill(target, defaults) {
  if (Array.isArray(defaults)) return Array.isArray(target) ? target : defaults;
  if (defaults && typeof defaults === 'object') {
    const out = (target && typeof target === 'object' && !Array.isArray(target)) ? target : {};
    for (const k of Object.keys(defaults)) out[k] = (k in out) ? fill(out[k], defaults[k]) : defaults[k];
    return out;
  }
  return target === undefined ? defaults : target;
}

const withoutTime = (d) => { const { updatedAt, ...rest } = d || {}; return rest; };
const readJSON = (storage, key) => { try { return JSON.parse(storage.getItem(key) || 'null'); } catch { return null; } };

/**
 * @param {{ storage: Storage, clock?: () => number }} deps
 */
export function createStore({ storage, clock = () => Date.now() }) {
  const listeners = new Set();
  let snap = '{}'; // stan po ostatnim zapisie — do wykrywania zmian

  const store = {
    data: null,
    stamps: {},
    dataChanged: false,
    uid,
    cloud: { enabled: false, user: null, status: 'local', error: '' },
    /** Wywoływane po każdym save() — tu cloud.js podpina wysyłkę do Firestore. */
    afterSave: null,

    onChange(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    emit() { listeners.forEach((fn) => { try { fn(); } catch (e) { console.error(e); } }); },

    load() {
      const parsed = readJSON(storage, KEY);
      this.data = parsed && typeof parsed === 'object' ? fill(parsed, defaultData()) : defaultData();
      this.stamps = readJSON(storage, STAMPS_KEY) || {};
      snap = JSON.stringify(withoutTime(this.data));
    },
    /** Zapisuje znaczniki dla zmian od ostatniego zapisu (bez zapisu do localStorage). */
    capture() {
      const cur = withoutTime(this.data);
      const now = clock();
      diff(JSON.parse(snap), cur, now, this.stamps);
      this.stamps = pruneStamps(this.stamps, now);
      snap = JSON.stringify(cur);
    },
    persist() {
      try {
        storage.setItem(KEY, JSON.stringify(this.data));
        storage.setItem(STAMPS_KEY, JSON.stringify(this.stamps));
      } catch (e) { console.warn('Nie udało się zapisać lokalnie', e); }
    },
    save() {
      this.capture();
      this.data.updatedAt = clock();
      this.persist();
      if (this.afterSave) this.afterSave();
    },
    /** Podmienia wszystkie dane (np. pierwsze logowanie na nowym urządzeniu). */
    replace(obj, stamps = {}) {
      this.data = fill(obj && typeof obj === 'object' ? obj : {}, defaultData());
      this.stamps = { ...stamps };
      snap = JSON.stringify(withoutTime(this.data));
      this.persist();
      this.dataChanged = true;
      this.emit();
    },
    /**
     * Scala dane z innego urządzenia z lokalnymi.
     * @returns {boolean} true, jeśli wynik różni się od wersji zdalnej (trzeba ją wysłać).
     */
    applyRemote(remote, remoteStamps = {}) {
      this.capture();
      const local = this.data;
      const preferRemote = (remote.updatedAt || 0) > (local.updatedAt || 0);
      const merged = merge(withoutTime(local), withoutTime(remote), this.stamps, remoteStamps, preferRemote);
      merged.updatedAt = Math.max(local.updatedAt || 0, remote.updatedAt || 0);
      const before = JSON.stringify(withoutTime(local));
      this.data = fill(merged, defaultData());
      this.stamps = mergeStamps(this.stamps, remoteStamps);
      const after = JSON.stringify(withoutTime(this.data));
      snap = after;
      this.persist();
      if (after !== before) { this.dataChanged = true; this.emit(); }
      return after !== JSON.stringify(withoutTime(fill(JSON.parse(JSON.stringify(remote)), defaultData())));
    },
    async signIn() {},
    async signOut() {}
  };
  store.load();
  return store;
}
