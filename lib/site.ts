// Publiczny adres aplikacji. Potrzebuje go podgląd linku: komunikatory wymagają pełnego adresu obrazka.
// Kolejność: NEXT_PUBLIC_SITE_URL, potem adres, który Vercel podaje sam, na końcu komputer lokalny.
export function siteUrl(env: Record<string, string | undefined>): URL {
  for (const value of [env.NEXT_PUBLIC_SITE_URL, env.VERCEL_PROJECT_PRODUCTION_URL]) {
    const text = value?.trim();
    if (!text) continue;
    try {
      const url = new URL(/^https?:\/\//i.test(text) ? text : `https://${text}`);
      return new URL(url.origin);
    } catch {
      // Zły zapis w ustawieniach nie może zatrzymać publikacji.
    }
  }
  return new URL("http://localhost:3000");
}
