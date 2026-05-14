# Aplikacja do śledzenia posiłków

Aplikacja podobna do Fitatu, MyFitnessPal itp., w której mamy bazę produktów
i możemy dodawać posiłki do naszej diety z uwzględnieniem kosztów.

---

## 1. Produkty i baza danych

- Dodawanie własnych produktów do bazy
- Każdy produkt posiada: nazwę, wagę, kaloryczność, zawartość białka, tłuszczy
  i węglowodanów
- Rozmiary porcji z opakowań (np. "1 opakowanie = 500g")
- Tagi produktów: wegańskie, bezglutenowe, wysokobiałkowe itp.
- Każdy produkt ma cenę
- Ten sam produkt może mieć kilka cen z różnych sklepów (Biedronka, Lidl itp.)
  - użytkownik wybiera skąd kupił
- Historia zmian cen produktu w czasie

---

## 2. Posiłki i dieta

- Tworzenie własnych posiłków (zestaw produktów)
- Tworzenie własnych diet
- Dodawanie posiłków do diety na wybrany dzień
- Użytkownik może wybrać dowolną datę, do której chce dodać posiłki
- Ulubione posiłki - szybkie ponowne dodanie jednym tapnięciem
- Meal prep mode - zaznaczasz że gotujesz na X porcji i rozkłada koszt

---

## 3. Dziennik i śledzenie

- Śledzenie kalorii, białka, tłuszczy i węglowodanów dla każdego dnia
- Podsumowanie kosztu i kalorii dla każdego posiłku i każdego dnia
- Śledzenie nawodnienia (woda)
- Śledzenie postępów w czasie

---

## 4. Cele i użytkownik

- Kalkulator BMR/TDEE na podstawie danych użytkownika
- Automatyczne sugestie dziennego zapotrzebowania kalorycznego
- Ustawianie dokładnych celów kalorii, makroskładników oraz liczby posiłków
- Cele makro (np. 2g białka na kg masy ciała) z paskiem postępu

---

## 5. Planowanie

- Tygodniowy planer posiłków - przeciągaj posiłki na dni tygodnia
- Możliwość kopiowania planu z innych dni
- Automatyczne generowanie listy zakupów z planu na tydzień

---

## 6. Budżet i finanse

- Dzienny/tygodniowy/miesięczny limit wydatków na jedzenie z alertem
  przy przekroczeniu
- Ranking "najtańszego źródła białka/kalorii" - koszt per 100g białka,
  kaloria za złotówkę

---

## 7. Analiza i statystyki

- Wykresy makroskładników (kołowy, słupkowy dzienny/tygodniowy)
- Trend kalorii i kosztu w czasie
- Tygodniowe i miesięczne podsumowania kalorii i kosztów
- Porównanie tygodnia do tygodnia
- Najczęściej jedzone produkty i posiłki

---

## 8. AI i skanowanie

- Opcja wykonania zdjęcia i wysłania zapytania do AI (Gemini przez API key),
  które rozpoznaje produkty na zdjęciu i dodaje je do wybranego posiłku

---

## 9. Eksport i raportowanie

- Eksport posiłków/dni do CSV
- Eksport raportu wydatków do PDF/CSV (miesiąc, tydzień)