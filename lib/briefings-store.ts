import type { BriefingRow } from "./briefing";
import { briefingsTable } from "./supabase";

// Zapis raportów agenta. Raporty są wspólne dla wszystkich zalogowanych.

const UNIQUE_VIOLATION = "23505"; // Postgres: taki event_id już jest w tabeli

// null = wpis o tym numerze już istnieje, więc baza nie przyjęła drugiego.
export async function saveBriefing(row: BriefingRow): Promise<{ id: number } | null> {
  const { data, error } = await briefingsTable().insert(row).select("id").single();
  if (error?.code === UNIQUE_VIOLATION) return null;
  if (error) throw new Error(`Nie zapisano briefingu: ${error.message}`);
  return data as { id: number };
}

export async function briefingExists(eventId: string): Promise<boolean> {
  const { data, error } = await briefingsTable().select("id").eq("event_id", eventId).limit(1);
  if (error) throw new Error(`Nie sprawdzono, czy briefing już jest: ${error.message}`);
  return data.length > 0;
}

export type SavedBriefing = { id: number; created_at: string; content: string; status: string; trigger_type: string };

// Wywołuj dopiero po sprawdzeniu zalogowanej osoby: ta tabela nie ma własnych reguł dostępu.
export async function listBriefings(limit = 20): Promise<SavedBriefing[]> {
  const { data, error } = await briefingsTable()
    .select("id,created_at,content,status,trigger_type")
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) throw new Error(`Nie wczytano briefingów: ${error.message}`);
  return data;
}
