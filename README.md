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
- 📱 **PWA** — można dodać do ekranu głównego telefonu
- 🚀 Automatyczne wdrażanie na GitHub Pages przez GitHub Actions

## Technologie

| Warstwa | Technologie |
|---|---|
| Frontend | HTML5, CSS3 (Grid, Flexbox, zmienne CSS, transformacje 3D, RWD), JavaScript (ES2020, bez frameworka), Canvas API (obróbka awatara) |
| Wykresy | Chart.js |
| Backend (BaaS) | Firebase Authentication (Google), Cloud Firestore, Firestore Security Rules |
| Hosting / CI/CD | GitHub Pages, GitHub Actions |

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
.github/workflows/   CI/CD — publikacja frontendu na GitHub Pages
frontend/            aplikacja (HTML, CSS, JS)
  ├─ index.html
  ├─ css/style.css
  └─ js/
     ├─ app.js              logika modułów i widoków
     ├─ store.js            warstwa danych: localStorage + synchronizacja z Firestore
     ├─ firebase-config.js  konfiguracja projektu Firebase
     └─ vendor/             Chart.js
backend/             konfiguracja Firebase: reguły bezpieczeństwa Firestore
docs/                dokumentacja i zrzuty ekranu
```

## Uruchomienie lokalnie

```bash
cd frontend
python3 -m http.server 8000
# otwórz http://localhost:8000
```

Bez uzupełnionego `firebase-config.js` aplikacja działa w trybie lokalnym.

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
