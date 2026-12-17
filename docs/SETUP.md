# Instrukcja wdrożenia

## Krok 1. Wrzuć projekt na GitHub i włącz GitHub Pages

1. Załóż konto na <https://github.com> (jeśli jeszcze go nie masz).
2. Kliknij **+** (prawy górny róg) → **New repository**.
   - Nazwa: np. `planer`
   - **Public** (darmowe GitHub Pages działa z publicznymi repozytoriami)
   - **Create repository**
3. Wgraj pliki — jeden z dwóch sposobów:
   - **Przez przeglądarkę:** na stronie repozytorium kliknij **uploading an existing file**, przeciągnij zawartość rozpakowanego folderu (`frontend`, `backend`, `docs`, `README.md`) → **Commit changes**.
     Folder `.github` (ukryty) dodaj osobno: **Add file → Create new file**, wpisz nazwę `.github/workflows/ci.yml` i wklej zawartość tego pliku z paczki.
   - **Przez terminal (git):**
     ```bash
     cd planer
     git init
     git add .
     git commit -m "feat: initial version of planner app"
     git branch -M main
     git remote add origin https://github.com/TWOJA-NAZWA/planer.git
     git push -u origin main
     ```
4. **Settings → Pages → Build and deployment → Source: GitHub Actions.**
5. Zakładka **Actions** — po chwili workflow „CI / Deploy” zaświeci się na zielono (najpierw lint i testy, potem wdrożenie).
   Strona będzie pod adresem `https://TWOJA-NAZWA.github.io/planer/`.

Każda zmiana w folderze `frontend/` na gałęzi `main` publikuje się automatycznie.

> 🔒 Kod jest publiczny, ale **dane użytkownika nie trafiają na GitHub** — zostają w przeglądarce albo w Twojej bazie Firebase.

---

## Krok 2. Włącz synchronizację (Firebase) — opcjonalnie

Dzięki temu te same dane zobaczysz na telefonie i komputerze.

### 2.1 Utwórz projekt
1. Wejdź na <https://console.firebase.google.com> i zaloguj się kontem Google.
2. **Utwórz projekt** → nazwa np. `moj-planer` → Google Analytics możesz wyłączyć → **Utwórz**.

### 2.2 Włącz logowanie Google
1. Menu po lewej: **Build → Authentication** → **Rozpocznij**.
2. Zakładka **Sign-in method** → **Google** → włącz → wybierz swój e-mail → **Zapisz**.
3. Zakładka **Settings → Authorized domains** → **Add domain** → wpisz `TWOJA-NAZWA.github.io` → **Add**.

### 2.3 Utwórz bazę danych
1. Menu: **Build → Firestore Database** → **Utwórz bazę danych**.
2. Lokalizacja: np. `eur3 (europe-west)` → tryb **produkcyjny** → **Utwórz**.
3. Zakładka **Reguły (Rules)** → usuń wszystko i wklej zawartość pliku `backend/firestore.rules` → **Opublikuj**.
   Dzięki tym regułom tylko Ty (po zalogowaniu) możesz czytać i zapisywać swoje dane.

### 2.4 Połącz stronę z Firebase
1. W Firebase kliknij zębatkę → **Ustawienia projektu** → na dole „Twoje aplikacje” → ikonka **</>** (Web).
2. Nazwa: `planer` → **Zarejestruj aplikację** (Hosting nie zaznaczaj).
3. Zobaczysz kod z `const firebaseConfig = { apiKey: "...", ... }`. Skopiuj te wartości.
4. Na GitHubie otwórz plik `frontend/js/firebase-config.js` → ikonka ołówka (Edit) → wklej wartości w odpowiednie miejsca, np.:

   ```js
   export const firebaseConfig = {
     apiKey: "AIza...",
     authDomain: "moj-planer.firebaseapp.com",
     projectId: "moj-planer",
     storageBucket: "moj-planer.firebasestorage.app",
     messagingSenderId: "123456789",
     appId: "1:123456789:web:abc123"
   };
   ```
5. **Commit changes**. Po minucie odśwież stronę — w prawym górnym rogu pojawi się **„Zaloguj przez Google”**.

> Te klucze mogą być publiczne — to normalne w Firebase. Dane chronią reguły z kroku 2.3.

Jeśli przed zalogowaniem miałaś już dane w przeglądarce, po pierwszym logowaniu zostaną wysłane do bazy.

---

### 2.5 (opcjonalnie) Wgrywanie reguł z terminala

Zamiast wklejać reguły ręcznie, możesz użyć Firebase CLI:

```bash
npm install -g firebase-tools
firebase login
cd backend
cp .firebaserc.example .firebaserc   # wpisz w nim ID swojego projektu
firebase deploy --only firestore:rules
```

> **Aktualizacja do wersji z podziałem danych na dokumenty:** najpierw opublikuj nowe reguły
> (`backend/firestore.rules`), dopiero potem wypchnij nową wersję strony. Stare reguły pozwalają
> zapisywać tylko `users/{uid}`, więc nowa wersja dostałaby błąd „Baza odrzuciła zapis”.
> Dane ze starego dokumentu zostaną przeniesione automatycznie przy pierwszym logowaniu.

---

## Na telefonie jak aplikacja

- **iPhone (Safari):** otwórz stronę → przycisk Udostępnij → **Do ekranu początkowego**.
- **Android (Chrome):** menu ⋮ → **Dodaj do ekranu głównego**.

---

## Jak korzystać

| Zakładka | Co robi |
|---|---|
| **Budżet** | Plany na miesiąc, saldo początkowe, wykresy i ranking wydatków. Nowy miesiąc kopiuje plany z poprzedniego. Strzałkami przełączasz miesiące. |
| **Finanse** | Tu dopisujesz każdy wydatek, przychód i oszczędność — data wstawia się sama. Kwoty trafiają do odpowiednich tabel w Budżecie. |
| **Nawyki** | Habit tracker: dodaj nawyk, cel na tydzień i odhaczaj dni. |
| **Trening** | Twoje szablony treningów. „Zacznij trening” → wpisujesz ciężar i powtórzenia (ciężar podpowiada się z ostatniego razu). Wykres postępu i kalendarz. |
| **Wishlista** | Rzeczy do kupienia z ceną, priorytetem i linkiem. |

**Kopia zapasowa:** na dole strony „Eksportuj kopię” pobiera plik z wszystkimi danymi, „Importuj kopię” go wczytuje.
Bez Firebase rób ją co jakiś czas — wyczyszczenie danych przeglądarki usuwa wpisy.
