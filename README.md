# Food App

Food App to lokalna aplikacja do planowania posiłków i kontrolowania wydatków na jedzenie. Zapisujesz produkty i przepisy, układasz jadłospis, a z planu tworzysz listę zakupów z uwzględnieniem zapasów. Dziennik pokazuje, ile kalorii, makroskładników i pieniędzy przypada na każdy posiłek.

![Widok Dzisiaj z bilansem kalorii, budżetem, nawodnieniem i kartami posiłków](docs/screenshots/today.png)

[Uruchomienie](#uruchomienie) · [Funkcje](#funkcje) · [Galeria](#galeria) · [Konfiguracja](#konfiguracja) · [Rozwój i testy](#rozwój-i-testy)

## Uruchomienie

Przygotuj Node.js 22.13+ lub 24 LTS oraz npm 10 lub nowszy. Przy pierwszym uruchomieniu wykonaj w katalogu głównym projektu poniższe polecenia. Jeśli masz własny plik `backend/.env`, pomiń kopiowanie.

```bash
cp -n backend/.env.example backend/.env
npm run setup
npm run dev
```

Otwórz [localhost:5173](http://localhost:5173). Vite przekazuje żądania `/api` do serwera na porcie 3001. Instalator tworzy bazę SQLite, stosuje migracje i dodaje przykładowy profil, 15 produktów, 6 tagów i 5 sklepów. Do kolejnych uruchomień wystarczy `npm run dev`.

**Na początek** uzupełnij profil i cele, a w zakładce **Posiłki** utwórz pierwszy przepis. Jeśli ugotujesz cztery porcje o łącznej masie 1200 g, możesz zapisać w dzienniku jedną porcję lub odważyć 300 g. Obie ilości odpowiadają jednej czwartej kalorii i kosztu przepisu.

## Funkcje

### Dzisiaj i dziennik

- **Dzisiaj** pokazuje kalorie pozostałe do celu lub nadwyżkę, spożycie białka, tłuszczu i węglowodanów, nawodnienie oraz budżet dnia, tygodnia lub miesiąca. Karty posiłków otwierają szczegóły wpisów. Z wykresu kalorii lub kosztów za ostatnie 7 dni przejdziesz do wybranej daty.
- **Dziennik** ma sześć zwijanych sekcji od śniadania do kolacji. Do każdej dodasz przepis, zestaw produktów lub jeden z ostatnio jedzonych posiłków z zapamiętaną ilością. Możesz wyszukać przepis, zmienić gramy lub liczbę porcji i zapisać zawartość sekcji jako przepis.
- Wpisy można przenosić między sekcjami, a cały dzień lub wybrane posiłki kopiować na inną datę. Przycisk **Cofnij** w powiadomieniu pozwala odwrócić dodanie, edycję, usunięcie, przeniesienie, kopiowanie lub zapis jadłospisu.
- Licznik wody pozwala dodawać i korygować ilości. Alerty budżetowe sygnalizują przekroczenie limitów. Symbol `(~)` przy koszcie sekcji oznacza, że tylko część wpisów ma znaną cenę.
- **Aktywność** pozwala zapisać datę i czas treningu. Dla biegu podajesz dystans i widzisz tempo w min/km. Przy treningu siłowym możesz oznaczyć górę lub dół ciała. Wpisy można edytować i usuwać.

### Produkty i ceny

- Własna baza produktów obsługuje dodawanie, wyszukiwanie, edycję, usuwanie, tagi i ulubione. Każdy produkt ma wartości odżywcze na 100 g. Możesz uzupełnić błonnik, cukry, tłuszcze nasycone, sól, alergeny i kod EAN.
- Nazwane porcje pozwalają przeliczać kromki, sztuki i opakowania na gramy. Dla produktu można zapisać ceny w różnych sklepach, przejrzeć historię i porównać koszt za 100 g.
- Wyszukiwarka [Open Food Facts](https://world.openfoodfacts.org) obsługuje nazwę od dwóch znaków oraz kod kreskowy wpisany ręcznie lub zeskanowany aparatem. Wybrany produkt można zaimportować do lokalnej bazy. Dane Open Food Facts są dostępne na licencji ODbL.

### Posiłki i przepisy

- Przepis zawiera składniki z gramaturą, liczbę porcji, opcjonalną masę po przygotowaniu, czas wykonania i ocenę. Aplikacja przelicza wartości odżywcze i koszty całego dania oraz porcji. Możesz podać ułamkową liczbę porcji, np. 1,25.
- Instrukcję przygotowania zapiszesz w Markdown. Podgląd wyświetla m.in. nagłówki, listy i tabele. Przepisy możesz wyszukiwać, oznaczać jako ulubione i przypinać do listy **Do zrobienia**.
- Aplikacja dobiera zdjęcie poglądowe z lokalnej galerii na podstawie nazwy i składników. Przy oddzielnych wpisach bierze pod uwagę produkty w całej sekcji. Jeśli nie rozpozna potrawy, wyświetla ikonę.
- Kliknięcie miniatury w dzienniku, szczegółach dnia lub edycji przepisu otwiera wybór zdjęcia. Możesz wrócić do dopasowania automatycznego lub wgrać JPG, PNG albo WebP do 15 MB. Przeglądarka zmniejsza dłuższy bok do maksymalnie 1000 px i zapamiętuje wybór niezależnie od gramatury.

### Planer i generator jadłospisu

Planer i dziennik korzystają z tych samych wpisów. W planerze wybierasz dzień tygodnia, sprawdzasz sumy dla posiłków i dodajesz przepisy. Wpisy możesz przenosić przeciągnięciem, kliknięciem lub klawiaturą. Możesz też skopiować dzień lub sekcję i przejść do zakupów na wybrany tydzień.

- **Uzupełnij dzień** dobiera porcje do pozostałych kalorii, makroskładników i budżetu. Dostępne są filtry zapasów, kosztu i powtórek.
- **Ułóż jadłospis** proponuje przepisy do pustych sekcji tygodnia od dziś, zachowując istniejące wpisy. W podglądzie możesz zablokować wybrane dania, ponowić losowanie pozostałych i zapisać cały plan jednocześnie.
- Generator działa lokalnie na zapisanych przepisach. Uwzględnia do sześciu posiłków dziennie, oceny, ulubione, historię, zapasy, preferowane i wykluczone składniki oraz czas przygotowania. Może preferować wspólny obiad na dwa dni.

<details>
<summary>Jak generator dobiera porcje i uwzględnia budżet?</summary>

Porcje mieszczą się w zakresie od 0,5 do 2 ze skokiem 0,25. Cele kaloryczne i makroskładniki służą do oceny dopasowania. Generator wybiera najniższy z dostępnych limitów dziennych wyliczonych z budżetu dnia, tygodnia podzielonego przez 7 i miesiąca podzielonego przez 30. Sprawdza też środki pozostałe na tydzień i miesiąc. Przy ustalonym budżecie pomija przepisy bez ceny. Brak cen we wcześniejszych wpisach może zaniżać oszacowanie wydatków.

Filtry składników dopasowują fragmenty nazw. Przy ustawionym limicie czasu generator pomija przepisy bez podanego czasu przygotowania.

</details>

### Zakupy i spiżarnia

1. **Utwórz listę** dla wybranego okresu. Aplikacja sumuje składniki, uwzględnia zapasy i minimalne rezerwy oraz sugeruje pełne opakowania. Zapisana lista zachowuje stan z chwili utworzenia. Po zmianie planu możesz ją wygenerować ponownie.
2. **Podczas zakupów** dodawaj własne pozycje, zmieniaj ilości i sklepy, odhaczaj produkty i usuwaj kupione pozycje. Listę roboczą możesz przełączyć w tryb zakupów, zakończyć i dodać zakupy do spiżarni.
3. **W spiżarni** ustaw ilość w gramach, minimalny zapas i termin ważności. Filtry pokazują niski stan, produkty po terminie i te z terminem w ciągu trzech dni. Funkcja **Co mogę ugotować?** wyszukuje dania z dostępnych składników. Rejestr strat podaje masę i szacunkowy koszt wyrzuconej żywności.
4. **Odlicz ze spiżarni** odejmuje dostępne składniki wpisu. Zmiana ilości przelicza zużycie, a usunięcie wpisu zwraca gramy do istniejących zapasów. Możesz włączyć domyślne odliczanie dla dzisiaj i wcześniejszych dni. Planowanie i kopiowanie pozostawiają zapasy bez zmian. Kolejne listy zakupów pomijają rozliczone wpisy.

### Profil, cele i postępy

- Na podstawie płci, daty urodzenia, wzrostu, masy ciała i aktywności aplikacja szacuje podstawową przemianę materii (BMR) i całkowite dzienne zapotrzebowanie energetyczne (TDEE).
- Możesz ustawić kalorie na podstawie TDEE, wybrać ilość białka na kilogram masy ciała i proporcje makroskładników lub wpisać własne cele. Pozostałe ustawienia obejmują wodę, liczbę posiłków, docelową wagę, planowaną zmianę tygodniową i trzy limity wydatków w PLN.
- **Postępy** pokazują historię masy ciała i obwodów talii, klatki piersiowej, bioder, uda i ramienia, wykresy dla wybranego okresu oraz średnie z 7 i 30 dni.

### Statystyki, raporty i kopie danych

- Podsumowania tygodniowe i miesięczne obejmują kalorie, makroskładniki, koszty, wodę i dodatkowe składniki odżywcze. W bieżącym okresie średnie obejmują dni do dziś. Możesz porównać okresy, sprawdzić najczęściej wybierane produkty i posiłki oraz rankingi kosztu białka i kalorii.
- **Analiza i kalendarz** pokazuje 14 tygodni z odnośnikami do dziennika, zestawienia 7 i 30 dni oraz bieżącego miesiąca. Obejmuje rozkład kalorii, koszt 100 g białka, różnorodność produktów, dni treningowe i bez treningu oraz zależność między spożyciem energii a wagą.
- **Raporty** umożliwiają eksport dziennika z zakresu dat i posiłków do CSV oraz wydruk raportu wydatków i jakości diety.
- Kopia JSON obejmuje dane z bazy SQLite. Import pokazuje podgląd liczby rekordów i po potwierdzeniu **zastępuje bieżące dane**. Własne zdjęcia w IndexedDB i preferencje przeglądarki pozostają poza kopią.

### Wygląd i nawigacja

- Do wyboru masz jasny i ciemny motyw, 10 palet, tryb kompaktowy, gradienty, widoczność zdjęć, awatar i powitanie. Karty widoku **Dzisiaj** możesz ukrywać, przestawiać przeciągnięciem lub strzałkami i przywracać do układu domyślnego.
- **Mój ogród** pokazuje regularność wpisów. Opcjonalne odznaki nagradzają tworzenie przepisów, regularność i różnorodność dań.
- Na komputerze możesz zwinąć panel boczny. **Cmd+K** lub **Ctrl+K** otwiera wyszukiwarkę sekcji, przepisów i produktów. Na telefonie służy do tego menu **Więcej**. Przycisk **+** w dolnej nawigacji uwzględnia dzień wybrany w planerze.

### Opcjonalny asystent Gemini

| Miejsce | Co możesz zrobić |
| --- | --- |
| Produkty | Prześlij zdjęcie etykiety lub opis. Sprawdź wartości na 100 g, sugerowany sklep, cenę i masę opakowania przed zapisem. |
| Dziennik | Zeskanuj zdjęcie dania, dopasuj składniki do lokalnej bazy i popraw gramaturę. |
| Posiłki | Wybierz smak, składniki i uwagi. Oceń propozycję, dodaj komentarz, wygeneruj kolejną wersję lub zapisz nowe składniki z szacowanymi wartościami. |

Funkcje AI przekazują zdjęcia lub kontekst zapytania do Gemini. Propozycje wymagają sprawdzenia. Planer, dobór zdjęć z galerii i dziennik działają bez klucza API.

## Galeria

Zrzuty przedstawiają aplikację z przykładowymi danymi. Kliknij obraz, aby zobaczyć szczegóły.

| Dziennik i aktywność | Przepisy |
| --- | --- |
| ![Dziennik z posiłkami i biegiem](docs/screenshots/diary.png) | ![Karty przepisów z czasem i wartościami na porcję](docs/screenshots/meals.png) |
| **Plan tygodnia** | **Spiżarnia** |
| ![Planer z podsumowaniem dni](docs/screenshots/planner.png) | ![Zapasy, terminy i minimalne ilości](docs/screenshots/pantry.png) |
| **Statystyki** | **Postępy** |
| ![Wykresy spożycia makroskładników](docs/screenshots/stats.png) | ![Historia pomiarów i trend wagi](docs/screenshots/progress.png) |

| Dzisiaj na telefonie | Przepisy | Ustawienia |
| --- | --- | --- |
| ![Mobilny bilans dnia](docs/screenshots/mobile.png) | ![Mobilna lista przepisów](docs/screenshots/mobile-meals.png) | ![Palety i personalizacja](docs/screenshots/mobile-settings.png) |

## Konfiguracja

Skopiuj [backend/.env.example](backend/.env.example) do `backend/.env`. Aplikacja jest przeznaczona do pracy lokalnej z jednym profilem. Backend nasłuchuje na `127.0.0.1`. W przeglądarce korzystaj ze względnych adresów `/api` przez proxy Vite. Serwer odrzuca żądania z nagłówkiem `Origin` wskazującym inny adres lub port. API nie wymaga logowania, więc nie wystawiaj go publicznie.

| Zmienna | Znaczenie |
| --- | --- |
| `DATABASE_URL` | Wymagana ścieżka SQLite. `file:./dev.db` wskazuje na `backend/prisma/dev.db`. |
| `PORT` | Port API, domyślnie 3001. Jeśli go zmieniasz, ustaw też `BACKEND_PORT` w środowisku procesu Vite. |
| `GEMINI_API_KEY` | Klucz potrzebny do funkcji AI. Bez niego żądania generowania zwracają HTTP 503. |
| `GEMINI_MODEL` | Domyślnie `gemini-2.5-flash`. |
| `OFF_USER_AGENT` | Identyfikator klienta Open Food Facts. |
| `OFF_BASE_URL` | Adres Open Food Facts, domyślnie `https://world.openfoodfacts.org`. |

### Aktualizacja istniejącej bazy

Zatrzymaj aplikację i wykonaj kopię pliku bazy. Po pobraniu zmian uruchom w katalogu głównym projektu poniższe polecenia.

```bash
npm ci
npm -w backend run db:migrate
```

Jeśli baza powstała przez `prisma db push` i nie ma historii migracji, sprawdź zgodność jej schematu z [migracją bazową](backend/prisma/migrations/00000000000000_baseline/migration.sql). Tylko dla zgodnej bazy bez historii wykonaj `npm -w backend run db:baseline` przed `db:migrate`. Polecenie oznacza schemat bazowy jako zastosowany. Nie uruchamiaj go na pustej bazie.

## Rozwój i testy

Projekt korzysta z npm workspaces. W [frontend/src](frontend/src) znajdują się widoki React 18, komponenty i klient API. Interfejs wykorzystuje TypeScript, Vite, Tailwind CSS, Radix UI, React Router, TanStack Query i Recharts. [backend/src](backend/src) zawiera serwer Express, walidację Zod i logikę aplikacji. [backend/prisma](backend/prisma) zawiera schemat SQLite, migracje i dane startowe.

| Polecenie | Działanie |
| --- | --- |
| `npm run setup` | Instaluje zależności, przygotowuje bazę i dodaje dane startowe. |
| `npm run dev` | Uruchamia backend i frontend z automatycznym przeładowaniem. |
| `npm run build` | Kompiluje backend i buduje frontend do katalogów `dist`. |
| `npm test` / `npm run test:watch` | Uruchamia [testy Vitest](tests) jednorazowo lub po zmianach plików. |
| `npx playwright install chromium` | Instaluje przeglądarkę przed pierwszym uruchomieniem testów E2E. |
| `npm run test:e2e` | Buduje aplikację i uruchamia [Playwright](e2e) dla telefonu, tabletu i komputera na portach 3010 i 5180. |
| `npm run seed` | Dodaje dane startowe. Produkty są wstawiane tylko przy pustej tabeli produktów. |
| `npm -w backend run db:reset` | **Usuwa lokalny plik dev.db** i uruchamia konfigurację bazy. Używaj wyłącznie dla danych przeznaczonych do usunięcia. |

Vitest i Playwright przygotowują oddzielne tymczasowe bazy SQLite z migracjami, produktami, przepisem i wpisem w dzienniku. Testy nie wymagają własnego dziennika ani klucza Gemini.

<details>
<summary>Główne ścieżki REST API</summary>

Wszystkie ścieżki mają prefiks `/api`. Stan serwera sprawdzisz przez `GET /api/health`. Szczegóły metod i parametrów znajdują się w [kodzie tras](backend/src/routes).

| Obszar | Ścieżki |
| --- | --- |
| Produkty | `/products`, `/products/barcode/:barcode`, `/products/:id/portions`, `/products/:id/prices`, `/products/:id/favorite`, `/tags`, `/stores` |
| Przepisy | `/meals`, `/meals/:id`, `/meals/:id/favorite` |
| Dziennik i planer | `/diary`, `/diary/week`, `/diary/copy`, `/diary/recent`, `/diary/preferences`, `/diary/plan`, `/diary/undo-add`, `/diary/:id/stock` |
| Profil i aktywność | `/profile`, `/water`, `/activities`, `/measurements`, `/measurements/trend` |
| Analiza | `/stats/insights`, `/stats/activity`, `/stats/macros`, `/stats/nutrients`, `/stats/summary`, `/stats/compare`, `/stats/top`, `/stats/rankings`, `/budget/status` |
| Zakupy i zapasy | `/shopping-list`, `/shopping-list/lists`, `/shopping-list/items/:id`, `/pantry`, `/pantry/:productId`, `/pantry/waste`, `/pantry/complete-shopping` |
| Raporty i kopie | `/export/diary.csv`, `/export/meals.csv`, `/backup/export`, `/backup/import/preview`, `/backup/import` |
| Gemini | `/ai/recognize`, `/ai/suggest-product`, `/ai/suggest-meal`, `/ai/suggest-meal/feedback` |
| Open Food Facts | `/openfoodfacts/search`, `/openfoodfacts/barcode/:barcode` |

</details>
