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
- O tym, czyje są dane, decyduje sesja sprawdzona na serwerze, nigdy model ani przeglądarka. Danych osób nie trzymamy w pamięci serwera.
- Każde nowe miejsce, w którym człowiek wywołuje model albo płatną usługę, woła `limitCall` zaraz po sprawdzeniu logowania, przed walidacją.
- Wiadomości i dokumenty sprawdza `lib/input-guard.ts` (zwroty w `lib/blocked-phrases.ts`), a odpowiedzi `lib/output-guard.ts`, zanim trafią na ekran lub do bazy.
- Dokumenty dodaje i usuwa tylko administrator (`ADMIN_EMAILS`), sprawdzany na serwerze.
- Agent niczego nie wysyła na zewnątrz. Wartości z `.env.local` nie czytamy, nie wypisujemy i nie zapisujemy w kodzie.
