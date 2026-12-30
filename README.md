# Studio Nova

Agent AI dla małych firm usługowych, które same odpisują klientom. Wklejasz wiadomość od klienta, a agent przygotowuje szkic odpowiedzi albo oferty. Ty go sprawdzasz i wysyłasz.

**Demo:** https://moj-chatbot-gold.vercel.app (darmowe konto, dane firmy są przykładowe)

Projekt końcowy kursu LABA „AI Agents”.

## Własna misja: Oferta dla klienta

**Misje → Oferta dla klienta → Wstaw przykład → Uruchom misję.** W jednym procesie działają:

1. **RAG:** agent szuka cen i zasad w bazie wiedzy (cennik, FAQ).
2. **Narzędzia:** sam wybiera, co sprawdzić: firmę po NIP, dni wolne, obliczenia, kursy walut.
3. **Pamięć:** bierze imię do podpisu i styl odpowiedzi z profilu zalogowanej osoby.
4. **Kontrola:** serwer usuwa informacje bez źródła i ostrzega o kwocie, której nie ma w danych.

Pod szkicem widać, z czego agent skorzystał. Agent niczego nie wysyła.

## Co jeszcze jest w aplikacji

- Czat z narzędziami, bazą wiedzy, pamięcią, zdjęciami i historią rozmów
- Sortowanie maili od najpilniejszego, raport ze źródłami i porównanie trzech firm
- Poranny briefing z harmonogramu i webhook dla innych systemów
- Panel administratora: użycie, szacowany koszt, konta i blokady

## Uruchomienie od zera

Potrzebujesz [Node.js](https://nodejs.org) 22.18 lub nowszego oraz kont w [Supabase](https://supabase.com) i [OpenRouter](https://openrouter.ai). Model w OpenRouter jest płatny.

1. **Pobierz kod i zainstaluj pakiety.**
   ```
   git clone https://github.com/g-magdalena/moj-chatbot.git
   cd moj-chatbot
   npm install
   ```
2. **Utwórz bazę.** W nowym projekcie Supabase otwórz SQL Editor, wklej cały plik [`baza.sql`](baza.sql) i uruchom.
3. **Ustaw logowanie.** W Supabase → Authentication → URL Configuration wpisz Site URL `http://localhost:3000` i dodaj Redirect URL `http://localhost:3000/**`. Logowanie przez Google jest opcjonalne i wymaga włączenia w Providers.
4. **Uzupełnij ustawienia.** Skopiuj `.env.example` jako `.env.local` i wpisz wartości. Każda ma opis w pliku. Model musi obsługiwać narzędzia i odpowiedzi w schemacie JSON. Pliku `.env.local` nie dodawaj do repozytorium.
5. **Uruchom aplikację.**
   ```
   npm run dev
   ```
   Otwórz http://localhost:3000 i załóż konto z adresem wpisanym w `ADMIN_EMAILS`.
6. **Udostępnij wspólny cennik.** Na końcu `baza.sql` jest zakomentowane polecenie `insert into public.company_editors`. Wpisz adres konta administratora i uruchom je w SQL Editor. Potem na stronie **Baza wiedzy** dodaj cennik, na przykład:
   ```
   Pakiet Start kosztuje 490 zł netto miesięcznie. Obejmuje jednego agenta.

   Pakiet Zespół kosztuje 1290 zł netto miesięcznie. Obejmuje trzech agentów.
   ```

### Publikacja na Vercel

Zaimportuj repozytorium w [Vercel](https://vercel.com), dodaj te same zmienne co w `.env.local` i opublikuj. Adres aplikacji dopisz w Supabase (Site URL i Redirect URLs). Harmonogram briefingu jest w `vercel.json`.

### Testy

```
npm test
npm run build
```

Testy nie łączą się z modelem ani z bazą.

## Najważniejsze decyzje

| Decyzja | Dlaczego |
|---|---|
| Dostępu pilnuje baza (RLS), a nie tylko kod | Błąd w kodzie strony nie pokaże cudzych rozmów |
| Cennik jest wspólny, a rozmowy, profile i notatki prywatne | Nowa osoba od razu może wypróbować misję |
| Wspólne konto wskazuje się tylko w Supabase | Nikt nie podsunie innym dokumentu z poleceniami dla agenta |
| Do oferty trafiają wyniki narzędzi, nie słowa modelu | Kwoty i daty można sprawdzić |
| Dwa limity na osobę: wywołania na godzinę i tokeny na dzień | Otwarta rejestracja nie wygeneruje dużego rachunku |
| Agent przygotowuje tylko szkice | Decyzja o wysłaniu zostaje po stronie człowieka |

## Ograniczenia

- Model może się pomylić, dlatego każdy szkic trzeba przeczytać.
- Zwykłe konto nie doda własnego cennika. To wersja pokazowa z jedną firmą.
- Limit tokenów jest sprawdzany przed wywołaniem, więc ostatnia odpowiedź może go przekroczyć.
- Koszt w panelu to szacunek z cennika modelu, a nie rachunek.
- Wynik misji nie zapisuje się w historii.
