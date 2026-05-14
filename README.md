# Food App — śledzenie posiłków i kosztów

Lokalna aplikacja w stylu Fitatu/MyFitnessPal: produkty z makrami i cenami, posiłki, dziennik dzienny, cele kaloryczne/makro z kalkulatorem BMR/TDEE.

## Stack

- **Backend**: Node.js + Express + TypeScript + Prisma + SQLite + zod
- **Frontend**: React 18 + Vite + TypeScript + Tailwind CSS + Radix UI + Recharts + TanStack Query

## Wymagania

- Node.js ≥ 20
- npm ≥ 10

## Start (pierwsze uruchomienie)

```bash
npm run setup    # instaluje zależności, migruje bazę, dosypuje seed
npm run dev      # uruchamia backend (:3001) + frontend (:5173)
```

Otwórz [http://localhost:5173](http://localhost:5173).

## Codzienne uruchamianie

```bash
npm run dev
```

## Inne polecenia

- `npm run seed` — ponowne wypełnienie bazy danymi przykładowymi
- `npm run build` — build produkcyjny backendu + frontendu

## Open Food Facts (wyszukiwanie po nazwie)

Wyszukiwanie zewnętrznej bazy **tylko po nazwie** idzie przez backend (proxy), żeby ustawić poprawny `User-Agent` i uniknąć problemów z CORS.

- **API**: `GET /api/openfoodfacts/search?q=<min. 2 znaki>&limit=<1–25>` — zwraca `{ results: [...] }` z nazwą, kodem, makrami / 100 g i `sourceUrl` do karty OFF.
- **UI**: w `ProductPicker` (np. dodawanie produktów do dziennika / posiłku) przy wpisaniu co najmniej dwóch znaków pojawia się sekcja OFF; **Dodaj** tworzy produkt w lokalnej bazie (dane według licencji **ODbL** — patrz [Open Food Facts](https://world.openfoodfacts.org)).
- **Opcjonalne zmienne w `backend/.env`**:
  - `OFF_USER_AGENT` — identyfikator klienta wymagany przez OFF (sensowna wartość domyślna jest w kodzie).
  - `OFF_BASE_URL` — inny host OFF (np. staging), domyślnie `https://world.openfoodfacts.org`.

## Struktura

```
food-app/
├── backend/      # Express + Prisma (REST API na :3001)
└── frontend/     # Vite + React (UI na :5173, proxy /api -> :3001)
```

## Zakres MVP

Pokryte (sekcje 1–4 z `description.md`):

- Produkty z makrami, tagami, porcjami opakowań i cenami w sklepach + historia cen
- Posiłki z meal-prep porcjami i ulubionymi
- Dziennik dzienny z dowolną datą, slotami posiłków, ad-hoc produktami i licznikiem wody
- Profil + kalkulator BMR/TDEE + cele kalorii/makro
- Dashboard z dziennym progresem i mini-wykresem 7 dni

Sekcje 5–9 (planer, budżet, statystyki rozszerzone, AI, eksport) — poza zakresem MVP.
