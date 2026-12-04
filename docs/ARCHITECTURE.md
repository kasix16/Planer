# Architektura

## Przegląd

Aplikacja to **statyczny frontend** (HTML/CSS/JS bez etapu budowania) hostowany na GitHub Pages.
Rolę backendu pełni **Firebase** (model *Backend as a Service*): uwierzytelnianie, baza danych i reguły dostępu.

```mermaid
sequenceDiagram
  participant U as Użytkownik
  participant F as Frontend
  participant L as localStorage
  participant A as Firebase Auth
  participant D as Firestore

  U->>F: zmiana (np. nowy wydatek)
  F->>L: zapis natychmiast
  F->>D: zapis po 800 ms (debounce), jeśli zalogowana
  U->>F: logowanie
  F->>A: signInWithPopup (Google)
  A-->>F: uid
  F->>D: getDoc(users/uid)
  D-->>F: dane (nowsze wygrywają)
  D-->>F: onSnapshot — zmiany z innych urządzeń na żywo
```

## Warstwy

| Plik | Odpowiedzialność |
|---|---|
| `frontend/js/store.js` | Model danych, wartości domyślne, zapis do `localStorage`, synchronizacja z Firestore, eksport/import JSON |
| `frontend/js/app.js` | Widoki i logika modułów (Budżet, Finanse, Nawyki, Trening, Wishlista), wykresy, obsługa zdarzeń |
| `frontend/css/style.css` | Wygląd, paleta kolorów, układ responsywny |
| `backend/firestore.rules` | Reguły bezpieczeństwa bazy |

## Model danych

Dane jednej osoby to jeden dokument `users/{uid}` w Firestore (pole `data` z JSON-em i `updatedAt` do rozstrzygania konfliktów).

```text
budget
  groups[]        grupy (przychody, rachunki, wydatki, jedzenie, moda, oszczędności) i ich kategorie
  months{YYYY-MM} saldo początkowe, plany kategorii, opłacone rachunki — osobno dla każdego miesiąca
  tx[]            transakcje: data, opis, grupa, kategoria, kwota
habits
  list[]          nawyki: nazwa, kategoria, cel tygodniowy
  checks{YYYY-MM} odhaczone dni dla każdego nawyku
gym
  templates[]     szablony: nazwa, ćwiczenia (serie × powtórzenia)
  logs[]          zapisane treningi: data, ćwiczenia, serie (kg × powtórzenia)
wishlist
  items[]         rzecz, kategoria, priorytet, cena, link, kupione
```

## Decyzje projektowe

- **Brak frameworka i etapu budowania** — prosty deploy na GitHub Pages, łatwy do zrozumienia kod.
- **Offline-first** — każda zmiana trafia najpierw do `localStorage`, więc aplikacja działa bez konta i bez internetu.
- **Jeden dokument na użytkownika** — mało odczytów/zapisów (mieści się w darmowym limicie Firebase); wystarczające dla danych jednej osoby.
- **Rozwiązywanie konfliktów „nowszy wygrywa”** po polu `updatedAt`.
- **Bezpieczeństwo po stronie bazy** — klucz konfiguracyjny Firebase jest publiczny z założenia; dostęp ogranicza reguła `request.auth.uid == userId`.

## Możliwe rozszerzenia

- Własne API (np. Node.js/Express lub FastAPI + PostgreSQL) zamiast Firebase
- Testy jednostkowe logiki budżetu (np. Vitest)
- Podział danych na kolekcje przy dużej liczbie transakcji
- Powiadomienia o terminach rachunków
