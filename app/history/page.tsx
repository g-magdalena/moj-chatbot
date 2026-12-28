import type { Metadata } from "next";
import { cookies } from "next/headers";
import Link from "next/link";
import { SESSION_COOKIE, isValidSession } from "@/lib/auth";
import { type ConversationSummary, listConversations } from "@/lib/conversations";
import { getDb } from "@/lib/supabase";
import LoginForm from "../LoginForm";
import ThemeToggle from "../ThemeToggle";

export const metadata: Metadata = { title: "Historia rozmów" };

const dateFormat = new Intl.DateTimeFormat("pl-PL", {
  dateStyle: "long",
  timeStyle: "short",
  timeZone: "Europe/Warsaw",
});

function messagesLabel(count: number): string {
  return count === 1 ? "1 wiadomość" : `${count} wiadomości`;
}

export default async function HistoryPage() {
  // Najpierw sesja. Bez niej nie dotykamy bazy.
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!isValidSession(token)) return <LoginForm />;

  let conversations: ConversationSummary[] | null = null;
  try {
    conversations = await listConversations(getDb());
  } catch (error) {
    console.error(error);
  }

  return (
    <main className="chat history">
      <header className="top">
        <div className="brand">
          <span className="brand-mark" aria-hidden="true">
            SN
          </span>
          <div>
            <h1>Historia rozmów</h1>
            <p className="tagline">Kliknij rozmowę, żeby do niej wrócić</p>
          </div>
        </div>
        <div className="top-actions">
          <ThemeToggle />
          <Link className="secondary" href="/">
            Czat
          </Link>
          <Link className="secondary" href="/?rozmowa=nowa">
            Nowa rozmowa
          </Link>
        </div>
      </header>

      {conversations === null && (
        <p className="error" role="alert">
          Nie udało się wczytać historii z bazy. Odśwież stronę za chwilę.
        </p>
      )}
      {conversations?.length === 0 && <p>Nie masz jeszcze zapisanych rozmów.</p>}
      {conversations && conversations.length > 0 && (
        <ul className="history-list">
          {conversations.map(({ id, title, createdAt, messageCount }) => (
            <li key={id}>
              <Link href={`/?rozmowa=${id}`}>
                <b>{title}</b>
                <span>
                  {dateFormat.format(new Date(createdAt))} · {messagesLabel(messageCount)}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
