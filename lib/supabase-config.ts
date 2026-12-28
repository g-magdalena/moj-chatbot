// Adres projektu i klucz publishable. Oba są publiczne: danych pilnuje serwer i reguły w bazie.
// Nazwy muszą być wpisane w całości, bo Next.js podstawia NEXT_PUBLIC_ podczas budowania.
export function publicSupabaseConfig(): { url: string; key: string } | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  return url && key ? { url, key } : null;
}
