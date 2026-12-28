import type { SupabaseClient } from "@supabase/supabase-js";
import { titleFrom } from "./conversation-text.ts";

// Zapis i odczyt rozmów (lekcja 5). Wołają to wyłącznie endpointy i strony serwera,
// zawsze po sprawdzeniu sesji.

const MAX_LOADED_MESSAGES = 200;
const MAX_LISTED = 100;

export type StoredMessage = { id: number; role: "user" | "assistant"; content: string };
export type StoredConversation = { id: number; title: string; messages: StoredMessage[] };
export type ConversationSummary = { id: number; title: string; createdAt: string; messageCount: number };

// Zapisuje jedną wymianę: pytanie i gotową odpowiedź. Bez numeru rozmowy tworzy nową.
// Oba wiersze idą w jednym zapytaniu, więc nie da się zapisać samej połowy.
export async function saveExchange(
  db: SupabaseClient,
  { conversationId, question, answer }: { conversationId: number | null; question: string; answer: string },
): Promise<number> {
  let id = conversationId;
  if (id === null) {
    const created = await db.from("conversations").insert({ title: titleFrom(question) }).select("id").single();
    if (created.error) throw new Error(`Nie utworzono rozmowy: ${created.error.message}`);
    id = created.data.id as number;
  }
  const { error } = await db.from("messages").insert([
    { conversation_id: id, role: "user", content: question },
    { conversation_id: id, role: "assistant", content: answer },
  ]);
  if (error) {
    // Nie zostawiamy pustej rozmowy, którą utworzyliśmy przed chwilą.
    if (conversationId === null) await db.from("conversations").delete().eq("id", id);
    throw new Error(`Nie zapisano wiadomości: ${error.message}`);
  }
  return id;
}

// Ostatnia rozmowa to ta, w której napisano najnowszą wiadomość.
export async function latestConversationId(db: SupabaseClient): Promise<number | null> {
  const { data, error } = await db
    .from("messages")
    .select("conversation_id")
    .order("id", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw new Error(`Nie odczytano ostatniej rozmowy: ${error.message}`);
  return (data?.conversation_id as number | undefined) ?? null;
}

// Czy ta rozmowa należy do zalogowanej osoby. Cudzych baza nie pokazuje.
export async function hasConversation(db: SupabaseClient, id: number): Promise<boolean> {
  const { data, error } = await db.from("conversations").select("id").eq("id", id).maybeSingle();
  if (error) throw new Error(`Nie sprawdzono rozmowy: ${error.message}`);
  return data !== null;
}

export async function loadConversation(db: SupabaseClient, id: number): Promise<StoredConversation | null> {
  const conversation = await db.from("conversations").select("id, title").eq("id", id).maybeSingle();
  if (conversation.error) throw new Error(`Nie odczytano rozmowy: ${conversation.error.message}`);
  if (!conversation.data) return null;
  // Od najnowszych, żeby bardzo długa rozmowa straciła początek, a nie koniec. Kolejność wyznacza id.
  const { data, error } = await db
    .from("messages")
    .select("id, role, content")
    .eq("conversation_id", id)
    .order("id", { ascending: false })
    .limit(MAX_LOADED_MESSAGES);
  if (error) throw new Error(`Nie odczytano wiadomości: ${error.message}`);
  const messages = data
    .filter((row) => (row.role === "user" || row.role === "assistant") && row.content)
    .map((row) => ({ id: row.id, role: row.role, content: row.content }) as StoredMessage)
    .reverse();
  return { id, title: conversation.data.title ?? "Rozmowa bez tytułu", messages };
}

export async function listConversations(db: SupabaseClient): Promise<ConversationSummary[]> {
  const { data, error } = await db
    .from("conversations")
    .select("id, title, created_at, messages(count)")
    .order("id", { ascending: false })
    .limit(MAX_LISTED);
  if (error) throw new Error(`Nie odczytano listy rozmów: ${error.message}`);
  return data.map((row) => ({
    id: row.id,
    title: row.title || "Rozmowa bez tytułu",
    createdAt: row.created_at,
    messageCount: (row.messages as unknown as { count: number }[])[0]?.count ?? 0,
  }));
}
