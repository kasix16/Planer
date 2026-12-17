// Testy reguł bezpieczeństwa Firestore na emulatorze.
// Uruchom: npm run test:rules (wymaga Javy; emulator startuje i kończy się sam).
import { test, before, after, beforeEach } from 'node:test';
import fs from 'node:fs';
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { doc, getDoc, setDoc, deleteDoc, collection, getDocs } from 'firebase/firestore';

let env;
const section = (json = '{"d":{},"s":{}}') => ({ json, updatedAt: 1 });

before(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-planer',
    firestore: { rules: fs.readFileSync(new URL('../../backend/firestore.rules', import.meta.url), 'utf8') }
  });
});
after(async () => { await env.cleanup(); });
beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await setDoc(doc(db, 'users/alice'), { data: '{}', updatedAt: 1 });
    await setDoc(doc(db, 'users/alice/sections/budget'), section());
    await setDoc(doc(db, 'users/bob/sections/budget'), section());
  });
});

const alice = () => env.authenticatedContext('alice').firestore();
const guest = () => env.unauthenticatedContext().firestore();

test('właścicielka czyta i zapisuje swoje dokumenty', async () => {
  const db = alice();
  await assertSucceeds(getDoc(doc(db, 'users/alice/sections/budget')));
  await assertSucceeds(getDocs(collection(db, 'users/alice/sections')));
  await assertSucceeds(setDoc(doc(db, 'users/alice/sections/budget.tx.2026'), section()));
  await assertSucceeds(setDoc(doc(db, 'users/alice/sections/meta'), section()));
  await assertSucceeds(deleteDoc(doc(db, 'users/alice/sections/budget')));
});

test('stary dokument users/{uid} — tylko właścicielka', async () => {
  await assertSucceeds(getDoc(doc(alice(), 'users/alice')));
  await assertSucceeds(setDoc(doc(alice(), 'users/alice'), { data: '{}', updatedAt: 2 }));
  await assertFails(getDoc(doc(alice(), 'users/bob')));
  await assertFails(getDoc(doc(guest(), 'users/alice')));
});

test('nie da się czytać ani zmieniać cudzych danych', async () => {
  const db = alice();
  await assertFails(getDoc(doc(db, 'users/bob/sections/budget')));
  await assertFails(getDocs(collection(db, 'users/bob/sections')));
  await assertFails(setDoc(doc(db, 'users/bob/sections/budget'), section()));
  await assertFails(deleteDoc(doc(db, 'users/bob/sections/budget')));
});

test('niezalogowany nie ma dostępu do niczego', async () => {
  const db = guest();
  await assertFails(getDoc(doc(db, 'users/alice/sections/budget')));
  await assertFails(setDoc(doc(db, 'users/alice/sections/budget'), section()));
});

test('zapis odrzuca nieznane dokumenty i zły kształt danych', async () => {
  const db = alice();
  await assertFails(setDoc(doc(db, 'users/alice/sections/hacked'), section()));
  await assertFails(setDoc(doc(db, 'users/alice/sections/budget.tx.26'), section()));
  await assertFails(setDoc(doc(db, 'users/alice/sections/budget'), { json: '{}', updatedAt: 1, admin: true }));
  await assertFails(setDoc(doc(db, 'users/alice/sections/budget'), { json: { d: 1 }, updatedAt: 1 }));
  await assertFails(setDoc(doc(db, 'users/alice/sections/budget'), { json: '{}', updatedAt: 'wczoraj' }));
});

test('kolekcje poza users/ są zamknięte', async () => {
  await assertFails(getDoc(doc(alice(), 'admin/config')));
  await assertFails(setDoc(doc(alice(), 'public/x'), { a: 1 }));
  await assertFails(setDoc(doc(alice(), 'users/alice/inne/x'), { a: 1 }));
});
