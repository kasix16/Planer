# Architektura

## Przegląd

Aplikacja to **statyczny frontend** (HTML/CSS/moduły ES, bez frameworka) hostowany na GitHub Pages.
Rolę backendu pełni **Firebase** (model *Backend as a Service*): uwierzytelnianie, baza danych i reguły dostępu.

```mermaid
sequenceDiagram
  participant U as Użytkownik
  participant F as Frontend
  participant L as localStorage
  participant A as Firebase Auth
  participant D as Firestore

  U->>F: zmiana (np. nowy wydatek)
  F->>L: zapis danych + znaczniki zmian
  F->>D: zapis zmienionych dokumentów po 800 ms (jeśli zalogowana)
  U->>F: logowanie
  F->>A: signInWithPopup (Google)
  A-->>F: uid
  F->>D: getDocs(users/uid/sections)
  D-->>F: dokumenty → scalenie z danymi lokalnymi
  D-->>F: onSnapshot — zmiany z innych urządzeń, scalane na bieżąco
```

## Warstwy

| Plik | Odpowiedzialność |
|---|---|
| `frontend/js/main.js` | Punkt wejścia: tworzy Store, uruchamia interfejs, łączy z Firebase, rejestruje service worker |
| `frontend/js/app.js` | Nawigacja między zakładkami, delegacja zdarzeń (kliknięcia, zmiany, Enter, Esc) do widoków |
| `frontend/js/views/*.js` | Widoki modułów; każdy eksportuje `render`, `actions` (przyciski `data-act`) i `change` (pola) |
| `frontend/js/logic/budget.js` | Obliczenia budżetu, zmiana nazwy / usuwanie / przywracanie kategorii — czyste funkcje |
| `frontend/js/core/store.js` | Model danych, wartości domyślne, zapis do `localStorage`, znaczniki zmian, `applyRemote()` |
| `frontend/js/core/sync.js` | Wykrywanie zmian (`diff`), scalanie (`merge`), podział na dokumenty Firestore (`toDocs`/`fromDocs`) |
| `frontend/js/core/cloud.js` | Logowanie Google, wysyłka i odbiór dokumentów, migracja ze starego formatu |
| `frontend/js/core/ui.js`, `utils.js` | Toast, okno modalne, wykresy; formatowanie dat, kwot, escapowanie HTML |
| `frontend/sw.js` | Service worker: pliki aplikacji „najpierw sieć, potem cache”, czcionki i SDK „najpierw cache” |
| `scripts/build.mjs` | Kopia do `dist/` z `?v=<commit>` w odnośnikach i importach + lista plików offline dla `sw.js` |
| `backend/firestore.rules` | Reguły bezpieczeństwa bazy |

Widoki dostają wspólny kontekst (`ctx`: dane, zapis, stan widoku, toast, modal, wykresy, „dziś”),
więc nie mają stanu na poziomie modułu i dają się testować na świeżym oknie jsdom.

## Model danych

```text
budget
  groups[]        grupy (przychody, rachunki, wydatki, jedzenie, moda, oszczędności) i ich kategorie
  months{YYYY-MM} saldo początkowe, plany kategorii, opłacone rachunki — osobno dla każdego miesiąca
  due{}           terminy rachunków
  tx[]            transakcje: data, opis, grupa, kategoria, kwota
habits
  list[]          nawyki: nazwa, kategoria, cel tygodniowy
  checks{YYYY-MM} odhaczone dni dla każdego nawyku
gym
  templates[]     szablony: nazwa, ćwiczenia (serie × powtórzenia)
  logs[]          zapisane treningi: data, ćwiczenia, serie (kg × powtórzenia)
meals
  weeks{YYYY-MM-DD} posiłki tygodnia (klucz = poniedziałek)
weight
  goal, entries[] cel i pomiary
wishlist
  items[]         rzecz, kategoria, priorytet, cena, link, kupione
profile           imię, awatar
```

### Firestore: dokument na moduł

`users/{uid}/sections/{docId}`, każdy dokument to `{ json, updatedAt }`:

| docId | Zawartość |
|---|---|
| `meta` | wersja, `updatedAt` |
| `budget`, `habits`, `gym`, `meals`, `weight`, `wishlist`, `profile` | dane modułu (bez list dzielonych na lata) |
| `budget.tx.YYYY`, `gym.logs.YYYY`, `weight.entries.YYYY` | transakcje / treningi / pomiary z danego roku |

Dzięki temu żaden dokument nie zbliża się do limitu 1 MB (awatar ma osobny dokument `profile`,
a transakcje rosną po roku), a przy zmianie wysyłane są tylko zmienione dokumenty.
Stary format (jeden dokument `users/{uid}`) jest przy pierwszym logowaniu wczytywany i scalany.

### Scalanie zmian z kilku urządzeń

Każdy `save()` porównuje dane z poprzednim stanem i zapisuje znacznik czasu dla każdej zmienionej
ścieżki, np. `/budget/tx/<id>` lub `/budget/months/2026-03/plans/jedzenie|Kawa`. Listy obiektów z `id`
są traktowane jak słowniki, więc dwa urządzenia mogą równolegle dodawać wpisy. Usunięcie zostawia
znacznik bez wartości (tombstone). Przy scalaniu:

- element dodany na jednym urządzeniu zostaje, chyba że drugie usunęło go **później** niż ostatnia zmiana,
- przy konflikcie na tej samej wartości wygrywa nowsza zmiana,
- znaczniki starsze niż 60 dni są usuwane (urządzenie offline dłużej może „przywrócić” usunięty element).

## Decyzje projektowe

- **Brak frameworka** — moduły ES ładowane bezpośrednio przez przeglądarkę; „build” tylko kopiuje pliki i dopisuje wersje.
- **Offline-first** — każda zmiana trafia najpierw do `localStorage`; service worker pozwala otworzyć aplikację bez internetu.
- **Scalanie zamiast „nowszy wygrywa”** — zmiany robione offline na dwóch urządzeniach nie giną.
- **Bezpieczeństwo po stronie bazy** — klucz konfiguracyjny Firebase jest publiczny z założenia; reguły wpuszczają tylko właściciela i tylko znane dokumenty w poprawnym kształcie.
- **Testy na prawdziwym HTML** — testy interfejsu ładują `index.html` i moduły w jsdom i klikają jak użytkownik.

## Możliwe rozszerzenia

- Własne API (np. Node.js/Express lub FastAPI + PostgreSQL) zamiast Firebase
- Powiadomienia o terminach rachunków
