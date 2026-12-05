# Backend — Firebase

Aplikacja nie ma własnego serwera. Backend to usługi Firebase:

| Usługa | Zastosowanie |
|---|---|
| **Firebase Authentication** | logowanie kontem Google |
| **Cloud Firestore** | baza danych — jeden dokument `users/{uid}` na osobę |
| **Security Rules** (`firestore.rules`) | dostęp tylko do własnych danych |

## Pliki

- `firestore.rules` — reguły bezpieczeństwa
- `firebase.json` — konfiguracja Firebase CLI
- `.firebaserc.example` — wzór pliku z ID projektu (skopiuj jako `.firebaserc`)

## Wdrożenie reguł

```bash
npm install -g firebase-tools
firebase login
cp .firebaserc.example .firebaserc   # wpisz ID projektu
firebase deploy --only firestore:rules
```

Albo ręcznie: Firebase Console → Firestore Database → Reguły → wklej zawartość `firestore.rules` → Opublikuj.

Pełna instrukcja: [../docs/SETUP.md](../docs/SETUP.md)
