<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## Zasady dostępu w tym projekcie

- Każda strona i każdy endpoint dla człowieka najpierw sprawdza zalogowaną osobę. Bez niej 401 albo /login, zanim ruszy baza lub model.
- Rozmowy, wiadomości, profile, notatki i dokumenty czytamy wyłącznie jako zalogowana osoba (`createUserDb`), więc pilnuje ich RLS.
- Wyjątek 1: tabela `briefings` jest wspólna i korzysta z klucza secret, tylko przez `briefingsTable` w `lib/supabase.ts`.
- Wyjątek 2: endpointy dla automatu (`/api/cron/*`, `/api/webhook`) zamiast zalogowanej osoby sprawdzają sekret z nagłówka Authorization. Bez niego 401.
- Wyjątek 3: tabela `api_usage` (licznik wywołań) korzysta z klucza secret, tylko przez `usageTable` w `lib/supabase.ts` i dopiero po sprawdzeniu zalogowanej osoby.
- Wyjątek 4: tabela `security_events` (dziennik blokad) korzysta z klucza secret, tylko przez `securityEventsTable`. Zapisuje ją `reportEvent`, a czyta tylko panel `/admin/security` po sprawdzeniu administratora. Nie trafia tam treść wiadomości ani rozmów.
- O tym, czyje są dane, decyduje sesja sprawdzona na serwerze, nigdy model ani przeglądarka. Danych osób nie trzymamy w pamięci serwera.
- Każde nowe miejsce, w którym człowiek wywołuje model albo płatną usługę, woła `limitCall` zaraz po sprawdzeniu logowania, przed walidacją. Tokeny z AI SDK przekazuje do `onUsage`, które stamtąd dostanie. Niczego nie szacujemy.
- `limitCall` pilnuje dwóch niezależnych limitów: 50 wywołań na godzinę i 10 000 tokenów na dzień (od północy, Europe/Warsaw).
- Każda nowa blokada zapisuje zdarzenie przez `reportEvent`.
- Wiadomości i dokumenty sprawdza `lib/input-guard.ts` (zwroty w `lib/blocked-phrases.ts`), a odpowiedzi `lib/output-guard.ts`, zanim trafią na ekran lub do bazy.
- Dokumenty dodaje i usuwa tylko administrator (`ADMIN_EMAILS`), sprawdzany na serwerze.
- Agent niczego nie wysyła na zewnątrz. Wartości z `.env.local` nie czytamy, nie wypisujemy i nie zapisujemy w kodzie.
- Wyjątek 6: panel `/admin/*` czyta kluczem secret daty i właścicieli rozmów (`conversationDates`, bez tytułów i treści) oraz konta (`accountsAdmin`), dopiero po sprawdzeniu administratora. `limitCall` używa `accountsAdmin().get` tylko do sprawdzenia, czy własne konto osoby nie jest zablokowane.
- Klucz secret nie wychodzi z `lib/supabase.ts`. Każda strona i akcja panelu sama sprawdza administratora na serwerze (`loadForAdmin`, `requireAdmin`). Konta administratorów nie da się zablokować.
- Ceny modeli są tylko w `lib/pricing.ts`. Koszt zawsze podpisujemy „szacunek”, a nieznany pokazujemy jako „brak danych”.
- Wyjątek 5: strona powitalna pod `/` jest dostępna bez logowania. Nie czyta bazy i nie wywołuje modelu. Zalogowana osoba widzi pod `/` czat.
- Teksty o produkcie zaczynaj od przeczytania `PRODUKT.md`. Strona powitalna opisuje tylko to, co naprawdę jest w kodzie.
- Wyjątek 7: bez logowania dostępne są też ikony (`/icon/*`, `/apple-icon`, `/favicon.ico`), podgląd linku (`/opengraph-image`) i `/manifest.webmanifest`. Nie zawierają żadnych danych.
- Wyjątek 8: dokumenty kont z tabeli `company_editors` (wspólny cennik) może czytać każda zalogowana osoba. Pilnuje tego RLS. Listę kont zmienia tylko właściciel projektu w Supabase, nigdy aplikacja. Zmieniać i usuwać dokument może tylko jego właściciel.
- Misja „Oferta dla klienta” łączy bazę wiedzy, profil i narzędzia (`lib/mission-facts.ts`). Do oferty trafiają wyniki narzędzi, a nie słowa modelu.
- Zmianę struktury bazy dopisz w `baza.sql`, bo z niego odtwarza się projekt. Instrukcja uruchomienia jest w `README.md`.
- Wygląd: strony po zalogowaniu używają `app/PageHeader.tsx`, a puste miejsca `app/EmptyState.tsx`. Odstępy, rozmiary tekstu i kolory bierz ze zmiennych w `app/globals.css`.
