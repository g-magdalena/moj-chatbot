import type { BriefingRow } from "./briefing";
import { briefingsTable } from "./supabase";

// Zapis raportów agenta. Raporty są wspólne dla wszystkich zalogowanych.
export async function saveBriefing(row: BriefingRow): Promise<{ id: number }> {
  const { data, error } = await briefingsTable().insert(row).select("id").single();
  if (error) throw new Error(`Nie zapisano briefingu: ${error.message}`);
  return data as { id: number };
}
