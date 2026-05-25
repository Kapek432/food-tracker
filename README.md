# Food App — śledzenie posiłków i kosztów

Lokalna aplikacja w stylu Fitatu / MyFitnessPal: produkty z makrami i cenami, posiłki, dziennik dzienny, statystyki, planer, lista zakupów, eksport CSV, asystent AI do rozpoznawania zdjęć i podsuwania propozycji posiłków.

## Stack

- **Backend**: Node.js + Express + TypeScript + Prisma + SQLite + zod
- **Frontend**: React 18 + Vite + TypeScript + Tailwind CSS + Radix UI + Recharts + TanStack Query + React Router

## Wymagania

- Node.js ≥ 20
- npm ≥ 10

## Start (pierwsze uruchomienie)

```bash
npm run setup    # instaluje zależności, migruje bazę, dodaje seed
npm run dev      # backend (:3001) + frontend (:5173)
```

Otwórz [http://localhost:5173](http://localhost:5173). Vite proxy przekazuje `/api` na backend (`127.0.0.1:3001`).

## Codzienne uruchamianie

```bash
npm run dev
```

## Funkcjonalności

### Dashboard

- Dzienne podsumowanie kalorii i makr (białko / tłuszcz / węglowodany) z wykresami pierścieni i pasków celów.
- Lista wpisów z bieżącego dnia, licznik wody, mini-wykres 7 dni.
- Skróty do dodawania wpisów do dziennika i otwierania profilu.

### Produkty

- Pełny CRUD produktów z makrami na 100 g, oznaczaniem **ulubionych** i tagami.
- **Porcje opakowań** — dowolna nazwa + gramy (np. „opakowanie 500 g”, „kromka 30 g”).
- **Ceny w sklepach** + historia cen, automatyczne obliczanie ceny za gram i za 100 g.
- **Open Food Facts** — wyszukiwanie po nazwie (przez backend-proxy, z poprawnym `User-Agent`), import do lokalnej bazy jednym kliknięciem.

### Posiłki

- Tworzenie i edycja posiłków z listy produktów, gramy na każdy składnik.
- **Meal-prep**: dowolna **ułamkowa** liczba porcji (np. `0.5`, `1.25`, `2.75`) — makra i koszty „na porcję” liczone automatycznie.
- Ulubione, wyszukiwanie, podgląd kosztu całości i porcji.
- **AI: Zaproponuj posiłek** — wybór smaku (słodko / słono / mix / bez preferencji), opcjonalne składniki i uwagi, propozycja Gemini z dopasowaniem do produktów w bazie i nowymi pomysłami; możliwość dodania nowego składnika do bazy z szacowanymi makrami; ocena pozytywna / negatywna + komentarz i generowanie ponownie.

### Dziennik

- Dowolna data (przewijanie dzień w przód / wstecz, skrót „Dziś”).
- Sloty posiłków (Śniadanie, Drugie śniadanie, Obiad, Podwieczorek, Kolacja, Przekąski) — **zwijanie i rozwijanie** klikiem w nagłówek.
- Wpis może być pełnym **posiłkiem z bazy** (z liczbą porcji, ułamki dozwolone) lub zestawem **ad-hoc** (produkty + gramy).
- **Kopiowanie dnia** (lub wybranych slotów) z innej daty.
- **Zapis slotu jako posiłek** — szybkie utworzenie szablonu z bieżącego dnia.
- **Edycja istniejącego wpisu**: zmiana porcji, składników, gramatury.
- **Licznik wody** z celem dziennym.
- **Alerty budżetowe** — banner gdy dzień / tydzień / miesiąc przekroczy próg.
- **AI: Skanuj zdjęcie** — rozpoznanie składników z fotki dania (Gemini Vision), dopasowanie do produktów z bazy, edycja gramów, dodanie do dziennika.

### Planer

- Widok tygodnia z drag-and-drop wpisów między slotami i dniami.
- Szybkie dodawanie posiłku z bazy do wybranego dnia / slotu.
- Kopiowanie zawartości dnia do innego dnia.

### Lista zakupów

- Agregacja produktów z wybranego zakresu dat z dziennika.
- Grupowanie **po sklepie** (najtańszy sklep dla danego produktu).
- Szacowany koszt całości na podstawie cen w sklepach.

### Statystyki

- Podsumowania **tygodniowe** i **miesięczne**: kalorie, makra, koszt, woda.
- Średnie dzienne i totale, wykresy makr.
- **Porównanie** bieżącego okresu z poprzednim (procentowe delty).
- **Top** produkty i posiłki w wybranym zakresie.
- **Rankingi** produktów: najtańsze źródło białka / kalorii.

### Raporty

- Eksport CSV: dziennik (z wybraną datą od–do) i posiłki.
- Drukowalny raport wydatków (CSS `@media print`).

### Cele

- Kalkulator BMR i TDEE z profilu (wzrost, waga, wiek, płeć, aktywność).
- Ustawianie celów dziennych: kalorie, białko, tłuszcz, węglowodany, liczba posiłków, woda.
- Budżet dzienny / tygodniowy / miesięczny w PLN.

### Profil

- Imię, płeć, data urodzenia, wzrost, waga, poziom aktywności — wszystkie dane bazowe dla kalkulatora i celów.

### UX

- **Pole wagi** (gramy) zaczyna od pustego (bez wymuszania `0`), wpisywanie przecinka / kropki, zaznaczanie wartości przy focusie.
- Tryb **jasny i ciemny** (toggle w sidebarze, zapamiętywany w `localStorage`).
- Pełna nawigacja po klawiaturze, focus ring, responsywne layouty (desktop sidebar + mobile top-nav).

## API (główne endpointy)


| Obszar          | Endpoint                                                                    |
| --------------- | --------------------------------------------------------------------------- |
| Produkty        | `GET/POST/PUT/DELETE /api/products`, `…/favorite`, `…/portions`, `…/prices` |
| Tagi            | `GET/POST/DELETE /api/tags`                                                 |
| Sklepy          | `GET/POST /api/stores`                                                      |
| Posiłki         | `GET/POST/PUT/DELETE /api/meals`, `…/favorite`                              |
| Dziennik        | `GET/POST/PATCH/DELETE /api/diary`, `POST /api/diary/copy`                  |
| Woda            | `GET/POST/DELETE /api/water`                                                |
| Profil          | `GET/PUT /api/profile` (z BMR/TDEE)                                         |
| Statystyki      | `GET /api/stats/macros`, `…/summary`, `…/compare`, `…/top`, `…/rankings`    |
| Budżet          | `GET /api/budget/status`                                                    |
| Lista zakupów   | `GET /api/shopping-list`                                                    |
| AI              | `POST /api/ai/recognize`, `…/suggest-meal`, `…/suggest-meal/feedback`       |
| Eksport         | `GET /api/export/diary.csv`, `…/meals.csv`                                  |
| Open Food Facts | `GET /api/openfoodfacts/search`                                             |


## AI (Gemini)

Wymaga `**GEMINI_API_KEY`** w `backend/.env` (opcjonalnie `**GEMINI_MODEL**`, domyślnie `gemini-2.5-flash`).


| Funkcja                                                             | Endpoint                             | UI                                                                       |
| ------------------------------------------------------------------- | ------------------------------------ | ------------------------------------------------------------------------ |
| Rozpoznanie składników ze zdjęcia                                   | `POST /api/ai/recognize`             | Dziennik → **Skanuj zdjęcie**                                            |
| Propozycja nowego posiłku (kontekst: baza + posiłki + nowe pomysły) | `POST /api/ai/suggest-meal`          | Posiłki → **Zaproponuj z AI**                                            |
| Feedback do propozycji                                              | `POST /api/ai/suggest-meal/feedback` | przyciski oceny (pozytywna / negatywna) + komentarz w dialogu propozycji |


Brak klucza → endpoint zwraca `503` i UI pokazuje czytelny komunikat. Timeout requestu z frontu: 60 s.

## Open Food Facts

Wyszukiwanie zewnętrznej bazy idzie przez backend-proxy (poprawny `User-Agent`, brak problemów z CORS).

- **API**: `GET /api/openfoodfacts/search?q=<min. 2 znaki>&limit=<1–25>` — zwraca `{ results: [...] }` z nazwą, kodem, makrami / 100 g i `sourceUrl` do karty OFF.
- **UI**: w `ProductPicker` (dodawanie do dziennika / posiłku) po wpisaniu min. 2 znaków pojawia się sekcja OFF; **Dodaj** zapisuje produkt do lokalnej bazy.
- Dane wg licencji **ODbL** — patrz [Open Food Facts](https://world.openfoodfacts.org).

## Zmienne środowiskowe (`backend/.env`)


| Zmienna          | Wymagana | Opis                                                                 |
| ---------------- | -------- | -------------------------------------------------------------------- |
| `DATABASE_URL`   | tak      | np. `file:./dev.db`                                                  |
| `PORT`           | nie      | domyślnie `3001`                                                     |
| `GEMINI_API_KEY` | dla AI   | klucz Google AI Studio                                               |
| `GEMINI_MODEL`   | nie      | domyślnie `gemini-2.5-flash`                                         |
| `CORS_ORIGINS`   | nie      | lista po przecinku dla deploya (pusta = lokalnie wszystko dozwolone) |
| `OFF_USER_AGENT` | nie      | identyfikator klienta dla OFF                                        |
| `OFF_BASE_URL`   | nie      | inny host OFF, domyślnie `https://world.openfoodfacts.org`           |


## Skrypty npm


| Komenda                       | Opis                                                          |
| ----------------------------- | ------------------------------------------------------------- |
| `npm run setup`               | instalacja + `prisma db push` + seed                          |
| `npm run dev`                 | równolegle backend (`tsx watch`) i frontend (`vite`)          |
| `npm run build`               | build produkcyjny backendu (`tsc`) + frontendu (`vite build`) |
| `npm run seed`                | wypełnienie bazy danymi przykładowymi                         |
| `npm install`                 | po instalacji odpala `postinstall` → `prisma generate`        |
| `npm -w backend run db:reset` | usunięcie bazy, db push, seed (uważaj — kasuje dane)          |


## Struktura

```
food-app/
├── backend/                # Express + Prisma (REST API na :3001)
│   ├── src/
│   │   ├── routes/         # produkty, posiłki, dziennik, statystyki, AI, …
│   │   ├── lib/            # prisma client, fuzzy match, helpers
│   │   ├── schemas/        # zod
│   │   └── middleware/     # error handler
│   └── prisma/             # schema.prisma + seed.ts (+ lokalna baza .db)
└── frontend/               # Vite + React (UI na :5173, proxy /api → :3001)
    ├── src/
    │   ├── routes/         # strony (Dashboard, Produkty, Posiłki, …)
    │   ├── components/     # diary, meals, products, layout, ui
    │   ├── lib/            # api.ts, utils.ts, mealSlots.ts
    │   └── styles/         # Tailwind global
    └── index.html
```

## Migracja bazy po `git pull`

Po pobraniu zmian z polami liczbowymi (`prepPortions: Float`) wystarczy:

```bash
npm install
cd backend && npx prisma db push --accept-data-loss
```

`prisma db push` jest też wywoływany automatycznie przy `npm start` po stronie backendu (przydatne w środowiskach typu Railway / Docker).