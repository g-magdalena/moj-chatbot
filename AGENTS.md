<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## Zasady dostępu w tym projekcie

- Każda strona i każdy endpoint dla człowieka najpierw sprawdza zalogowaną osobę. Bez niej 401 albo /login, zanim ruszy baza lub model.
- Rozmowy, wiadomości, profile i dokumenty czytamy wyłącznie jako zalogowana osoba (`createUserDb`), więc pilnuje ich RLS.
- Wyjątek 1: tabela `briefings` jest wspólna i korzysta z klucza secret, tylko przez `briefingsTable` w `lib/supabase.ts`.
- Wyjątek 2: endpointy dla automatu (`/api/cron/*`, `/api/webhook`) zamiast zalogowanej osoby sprawdzają sekret z nagłówka Authorization. Bez niego 401.
- Agent niczego nie wysyła na zewnątrz. Wartości z `.env.local` nie czytamy, nie wypisujemy i nie zapisujemy w kodzie.
