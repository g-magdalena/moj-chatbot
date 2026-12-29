// npm run briefing:test — uruchamia briefing na lokalnym serwerze i pokazuje wynik.
// npm run briefing:prod — to samo na opublikowanej aplikacji (adres APP_URL z .env.local).
// Sekret jest czytany z .env.local i nigdy nie trafia na ekran.
const PROD = process.argv[2] === "prod";

try {
  process.loadEnvFile(".env.local");
} catch {
  console.error("Nie ma pliku .env.local. Uruchom polecenie w folderze projektu.");
  process.exit(1);
}
if (!process.env.CRON_SECRET) {
  console.error("W .env.local brakuje CRON_SECRET.");
  process.exit(1);
}

let baseUrl = "http://localhost:3000";
if (PROD) {
  // Sekret wysyłamy tylko szyfrowanym połączeniem i tylko pod adres aplikacji.
  if (!URL.canParse(process.env.APP_URL ?? "") || !process.env.APP_URL.startsWith("https://")) {
    console.error("Dopisz do .env.local adres aplikacji na Vercel, np. APP_URL=https://twoja-aplikacja.vercel.app");
    process.exit(1);
  }
  baseUrl = new URL(process.env.APP_URL).origin;
}

console.log(`Uruchamiam briefing: ${baseUrl} …`);
try {
  const response = await fetch(`${baseUrl}/api/cron/morning`, {
    headers: { Authorization: `Bearer ${process.env.CRON_SECRET}` },
    redirect: "manual",
    signal: AbortSignal.timeout(120_000),
  });
  const data = await response.json().catch(() => null);
  console.log(`Odpowiedź serwera: ${response.status}`);
  if (PROD && response.status === 401) console.log("Sekret na Vercel jest inny niż w .env.local albo publikacja jest starsza niż ta zmienna.");
  if (data?.status) console.log(`Wpis nr ${data.id ?? "–"} | ${data.wyzwalacz} | ${data.status} | ${data.godzina}`);
  console.log(`\n${data?.tresc ?? data?.message ?? "Serwer nie zwrócił briefingu."}`);
  if (!response.ok) process.exitCode = 1;
} catch (error) {
  console.error(
    error.name === "TimeoutError"
      ? "Serwer nie odpowiedział w ciągu 2 minut."
      : PROD
        ? "Aplikacja nie odpowiada. Sprawdź APP_URL i połączenie z internetem."
        : "Serwer nie odpowiada. Uruchom go w drugim terminalu: npm.cmd run dev",
  );
  process.exitCode = 1;
}
