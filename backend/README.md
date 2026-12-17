# Backend — Firebase

Aplikacja nie ma własnego serwera. Backend to usługi Firebase:

| Usługa | Zastosowanie |
|---|---|
| **Firebase Authentication** | logowanie kontem Google |
| **Cloud Firestore** | baza danych — dokumenty `users/{uid}/sections/{moduł}` (np. `budget`, `budget.tx.2026`) |
| **Security Rules** (`firestore.rules`) | dostęp tylko do własnych danych |

## Pliki

- `firestore.rules` — reguły bezpieczeństwa
- `firebase.json` — konfiguracja Firebase CLI
- `.firebaserc.example` — wzór pliku z ID projektu (skopiuj jako `.firebaserc`)

## Testy reguł

```bash
npm run test:rules   # w katalogu głównym repozytorium; wymaga Javy 25+
```

Testy (`tests/rules/`) sprawdzają na emulatorze, że: każda osoba widzi tylko swoje dane,
niezalogowani nie mają dostępu, zapis przyjmuje tylko znane dokumenty w poprawnym kształcie,
a reszta bazy jest zamknięta. Uruchamia je też GitHub Actions.

## Wdrożenie reguł

```bash
npm install -g firebase-tools
firebase login
cp .firebaserc.example .firebaserc   # wpisz ID projektu
firebase deploy --only firestore:rules
```

Albo ręcznie: Firebase Console → Firestore Database → Reguły → wklej zawartość `firestore.rules` → Opublikuj.

Pełna instrukcja: [../docs/SETUP.md](../docs/SETUP.md)
