import type { Metadata } from "next";
import Link from "next/link";
import { requireSession } from "@/lib/auth";
import { type ConversationSummary, listConversations } from "@/lib/conversations";
import EmptyState from "../EmptyState";
import PageHeader from "../PageHeader";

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
  const { user, db } = await requireSession("/history");

  let conversations: ConversationSummary[] | null = null;
  try {
    conversations = await listConversations(db);
  } catch (error) {
    console.error(error);
  }

  return (
    <main className="chat history">
      <PageHeader user={user} path="/history" title="Historia rozmów" tagline="Kliknij rozmowę, żeby do niej wrócić" />

      {conversations === null && (
        <p className="error" role="alert">
          Nie udało się wczytać historii z bazy. Odśwież stronę za chwilę.
        </p>
      )}
      {conversations?.length === 0 && (
        <EmptyState title="Nie masz jeszcze zapisanych rozmów" action={{ href: "/", label: "Zacznij rozmowę" }}>
          Rozmowa zapisze się tutaj sama po pierwszej odpowiedzi agenta.
        </EmptyState>
      )}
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
