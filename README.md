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

Otwórz [https://localhost:5173](https://localhost:5173) (pierwszy raz zaakceptuj ostrzeżenie o certyfikacie deweloperskim).

## Codzienne uruchamianie

```bash
npm run dev
```

## Dostęp z telefonu (ta sama sieć Wi‑Fi)

W trybie **`npm run dev`** frontend Vite używa **HTTPS** z automatycznym certyfikatem deweloperskim (`@vitejs/plugin-basic-ssl`) — Chrome i Android nie powinny już zgłaszać `ERR_SSL_PROTOCOL_ERROR` przy wymuszonym HTTPS.

1. Uruchom `npm run dev` na komputerze (backend `:3001` + Vite `:5173`).
2. W logu **frontendu** znajdź **Network** — adres będzie typu **`https://192.168.x.x:5173/`** (albo `https://localhost:5173/` na PC).
3. Telefon i PC w **tym samym Wi‑Fi**.
4. W Chrome użyj **paska adresu u góry** (nie wyszukiwarki Google na środku ekranu). Wklej **`https://192.168.x.x:5173`**.
5. **Pierwsza wizyta:** ostrzeżenie o certyfikacie (niezaufany, lokalny) — na Androidzie: *Zaawansowane* / *Kontynuuj mimo to* (formuła zależy od wersji Chrome). To normalne tylko dla dev.
6. Ruch `/api` nadal idzie przez proxy Vite na `http://127.0.0.1:3001` na komputerze — backend zostaje po HTTP w LAN.

**Na komputerze:** `https://127.0.0.1:5173` lub `https://localhost:5173` — ten sam krok z akceptacją certyfikatu.

**„Same cyfry”:** jeśli wpisujesz IP w polu Google (szukanie), strona się nie otworzy — zawsze **górny pasek adresu** albo **zakładka** z pełnym `https://…`.

**Typowe problemy:** zły IP z logu Vite, drugi proces na porcie 3001 (`EADDRINUSE`), telefon w innej sieci niż PC.

**Ograniczenie:** tylko w domowej sieci, przy włączonym PC — produkcja w internecie to osobny hosting z prawdziwym certyfikatem (np. Let's Encrypt).

## AI (Gemini)

Wymaga **`GEMINI_API_KEY`** w `backend/.env` (opcjonalnie **`GEMINI_MODEL`**, domyślnie `gemini-2.5-flash`).

| Funkcja | Endpoint | UI |
|--------|----------|-----|
| Skan zdjęcia → składniki do dziennika | `POST /api/ai/recognize` | Dziennik → „Skanuj zdjęcie” |
| Propozycja nowego posiłku (baza + nowe składniki) | `POST /api/ai/suggest-meal` | Posiłki → „Zaproponuj z AI” |
| Feedback do propozycji | `POST /api/ai/suggest-meal/feedback` | 👍 / 👎 w dialogu propozycji |

**Ręczny test propozycji posiłku:** (1) brak klucza API → komunikat 503, (2) pusta baza produktów → propozycja z dopasowaniem ręcznym, (3) baza + posiłki → nazwy z listy produktów, (4) 👎 + komentarz + „Generuj ponownie” → inna propozycja, (5) „Utwórz posiłek” → widoczny na liście Posiłków.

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
