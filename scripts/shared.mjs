// Wspólna część skryptów testowych. Sekrety są czytane z .env.local i nigdy nie trafiają na ekran.
export function fail(message) {
  console.error(message);
  process.exit(1);
}

export function loadSecret(name) {
  try {
    process.loadEnvFile(".env.local");
  } catch {
    fail("Nie ma pliku .env.local. Uruchom polecenie w folderze projektu.");
  }
  return process.env[name] || fail(`W .env.local brakuje ${name}.`);
}

export function getBaseUrl(prod) {
  if (!prod) return "http://localhost:3000";
  // Sekret wysyłamy tylko szyfrowanym połączeniem i tylko pod adres aplikacji.
  const url = process.env.APP_URL ?? "";
  if (!URL.canParse(url) || !url.startsWith("https://")) {
    fail("Dopisz do .env.local adres aplikacji na Vercel, np. APP_URL=https://twoja-aplikacja.vercel.app");
  }
  return new URL(url).origin;
}

// `expected`: kod, który w tym teście oznacza sukces, np. 401 dla złego sekretu.
export async function callApp({ prod, path, secret, body, expected = 200 }) {
  try {
    const response = await fetch(`${getBaseUrl(prod)}${path}`, {
      method: body ? "POST" : "GET",
      headers: { Authorization: `Bearer ${secret}`, ...(body && { "Content-Type": "application/json" }) },
      body: body && JSON.stringify(body),
      redirect: "manual",
      signal: AbortSignal.timeout(120_000),
    });
    const data = await response.json().catch(() => null);
    console.log(`Odpowiedź serwera: ${response.status}${expected === 200 ? "" : ` (oczekiwane: ${expected})`}`);
    if (response.status === 401 && expected !== 401) {
      console.log(prod ? "Sekret na Vercel jest inny niż w .env.local albo publikacja jest starsza niż ta zmienna." : "Uruchom serwer ponownie, żeby wczytał sekret z .env.local.");
    }
    if (data?.status) console.log(`Wpis nr ${data.id ?? "–"} | ${data.wyzwalacz} | ${data.status} | ${data.godzina}`);
    console.log(`\n${data?.tresc ?? data?.message ?? "Serwer nie zwrócił treści."}`);
    if (response.status !== expected) process.exitCode = 1;
  } catch (error) {
    console.error(
      error.name === "TimeoutError"
        ? "Serwer nie odpowiedział w ciągu 2 minut."
        : prod
          ? "Aplikacja nie odpowiada. Sprawdź APP_URL i połączenie z internetem."
          : "Serwer nie odpowiada. Uruchom go w drugim terminalu: npm.cmd run dev",
    );
    process.exitCode = 1;
  }
}
