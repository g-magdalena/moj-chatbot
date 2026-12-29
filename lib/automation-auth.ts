import { createHash, timingSafeEqual } from "node:crypto";

// Dostęp dla automatu (cron, webhook): nagłówek Authorization musi być równy „Bearer ” + sekret.
// Porównanie trwa tyle samo przy każdej pomyłce, więc czas odpowiedzi nie zdradza sekretu.
export function hasAutomationSecret(req: Request, secret: string | undefined): boolean {
  if (!secret) return false;
  const hash = (text: string) => createHash("sha256").update(text).digest();
  return timingSafeEqual(hash(req.headers.get("authorization") ?? ""), hash(`Bearer ${secret}`));
}

export const automationDenied = () =>
  Response.json({ message: "Brak dostępu. Ten adres jest tylko dla automatu z sekretem." }, { status: 401 });

export const missingEnv = (names: readonly string[], env: Record<string, string | undefined> = process.env) =>
  names.filter((name) => !env[name]);
