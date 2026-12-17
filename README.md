# 🩷 Mój Planer

Aplikacja webowa do planowania budżetu, śledzenia nawyków, planowania posiłków, treningów na siłowni i wagi — w jednym miejscu, na komputerze i telefonie.

**🔗 Demo:** https://kasix16.github.io/Planer/

![Budżet](docs/screenshots/budzet.png)

---

## Funkcje

| Moduł | Co robi |
|---|---|
| 💰 **Budżet** | Miesięczny plan vs. wykonanie dla przychodów, rachunków, wydatków, jedzenia, mody i oszczędności. Wykresy (pierścieniowy, słupkowy, kołowy) i ranking kategorii. Każdy miesiąc ma własne plany, kopiowane z poprzedniego. |
| 🧾 **Finanse** | Dziennik transakcji z automatyczną datą. Kwoty trafiają do właściwych kategorii budżetu. |
| ✅ **Habit Tracker** | Nawyki z celem tygodniowym, odhaczanie dni, procent realizacji i wykres dzienny. |
| 🍽️ **Jadłospis** | Plan posiłków na cały tydzień (śniadanie, na uczelnię, obiad, kolacja). Każdy tydzień zaczyna się od nowa, poprzednie zostają w historii; można skopiować plan z poprzedniego tygodnia. |
| 🏋️ **Trening** | Szablony treningów (serie × powtórzenia), zapis sesji z podpowiedzią ciężaru z ostatniego razu, kalendarz, historia i wykres progresji dla każdego ćwiczenia. |
| ⚖️ **Waga** | Pomiary wagi z notatką, cel, zmiana od początku i z ostatnich 30 dni, wykres z linią celu i wyborem okresu (30 dni / 3 mies. / rok / wszystko). |
| 🎁 **Wishlista** | Lista zakupów z priorytetem, ceną i linkiem. |

Dodatkowo:
- 🔐 **Logowanie przez Google** i **synchronizacja między urządzeniami** (Firebase Authentication + Cloud Firestore)
- 📴 Działa bez konta — dane zapisywane lokalnie w przeglądarce
- 👤 **Profil z awatarem** — własne zdjęcie (przycinane i zmniejszane w przeglądarce) albo zdjęcie z konta Google
- 🎨 Interfejs z akcentami 3D: warstwowe cienie, karta salda w perspektywie, menu boczne na komputerze i dolny pasek na telefonie
- 📱 **PWA z trybem offline** — można dodać do ekranu głównego telefonu; dzięki service workerowi otwiera się też bez internetu
- 🔄 **Synchronizacja bez utraty danych** — zmiany z kilku urządzeń (także robione offline) są scalane, a nie nadpisywane
- 🚀 Automatyczne wdrażanie na GitHub Pages przez GitHub Actions — tylko gdy lint i testy przejdą

## Technologie

| Warstwa | Technologie |
|---|---|
| Frontend | HTML5, CSS3 (Grid, Flexbox, zmienne CSS, transformacje 3D, RWD), JavaScript (ES2020, bez frameworka), Canvas API (obróbka awatara) |
| Wykresy | Chart.js |
| Backend (BaaS) | Firebase Authentication (Google), Cloud Firestore, Firestore Security Rules |
| Hosting / CI/CD | GitHub Pages, GitHub Actions, service worker (offline) |
| Jakość | `node:test` + jsdom (testy jednostkowe i interfejsu), pokrycie kodu, ESLint, emulator Firestore (testy reguł) |

## Architektura

```mermaid
flowchart LR
  U["Użytkownik (przeglądarka / telefon)"] --> F["Frontend (GitHub Pages)"]
  F -->|"zapis offline"| L[("localStorage")]
  F -->|"logowanie Google"| A["Firebase Auth"]
  F -->|"odczyt / zapis users/uid"| D[("Cloud Firestore")]
  R["Security Rules"] -.->|"chronią"| D
```

Więcej: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)

## Struktura repozytorium

```
.github/workflows/ci.yml  CI/CD — lint, testy, testy reguł, potem publikacja na GitHub Pages
frontend/                 aplikacja (HTML, CSS, JS — moduły ES, bez frameworka)
  ├─ index.html
  ├─ sw.js                service worker (tryb offline)
  ├─ css/style.css
  └─ js/
     ├─ main.js             punkt wejścia
     ├─ app.js              nawigacja i obsługa zdarzeń
     ├─ firebase-config.js  konfiguracja projektu Firebase
     ├─ core/               dane (store), synchronizacja (sync, cloud), UI, funkcje pomocnicze
     ├─ logic/              obliczenia budżetu (czyste funkcje)
     ├─ views/              widoki: budżet, finanse, nawyki, jadłospis, trening, waga, wishlista, profil
     └─ vendor/             Chart.js
scripts/build.mjs         przygotowanie wdrożenia z automatycznym wersjonowaniem plików
tests/                    unit/ (logika), ui/ (strona w jsdom), rules/ (reguły Firestore)
backend/                  konfiguracja Firebase: reguły bezpieczeństwa Firestore
docs/                     dokumentacja i zrzuty ekranu
```

## Uruchomienie lokalnie

```bash
cd frontend
python3 -m http.server 8000
# otwórz http://localhost:8000
```

Bez uzupełnionego `firebase-config.js` aplikacja działa w trybie lokalnym.
Na `localhost` service worker jest wyłączony, żeby zmiany w kodzie było widać od razu.

## Testy i jakość kodu

```bash
npm install
npm test               # testy jednostkowe i interfejsu (jsdom)
npm run test:coverage  # to samo + raport pokrycia (progi: 90% linii, 85% gałęzi, 90% funkcji)
npm run lint           # ESLint
npm run test:rules     # reguły Firestore na emulatorze (wymaga Javy 25+)
npm run build          # wersja do wdrożenia w dist/ (pliki z ?v=<commit>)
```

Wszystko to uruchamia GitHub Actions przy każdym pushu; strona jest publikowana tylko wtedy, gdy wszystko przejdzie.

## Wdrożenie

Instrukcja krok po kroku (GitHub Pages + Firebase): **[docs/SETUP.md](docs/SETUP.md)**

## Zrzuty ekranu

| Habit Tracker | Trening |
|---|---|
| ![Nawyki](docs/screenshots/nawyki.png) | ![Trening](docs/screenshots/trening.png) |

| Jadłospis |
|---|
| ![Jadłospis](docs/screenshots/jadlospis.png) |

| Waga |
|---|
| ![Waga](docs/screenshots/waga.png) |

| Finanse | Wishlista | Telefon |
|---|---|---|
| ![Finanse](docs/screenshots/finanse.png) | ![Wishlista](docs/screenshots/wishlista.png) | ![Telefon](docs/screenshots/mobile.png) |

<sub>Zrzuty przedstawiają przykładowe dane.</sub>
