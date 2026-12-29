// npm run briefing:test — uruchamia briefing na lokalnym serwerze i pokazuje wynik.
// Sekret jest czytany z .env.local i nigdy nie trafia na ekran.
const BASE_URL = "http://localhost:3000";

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

console.log(`Uruchamiam briefing: ${BASE_URL} …`);
try {
  const response = await fetch(`${BASE_URL}/api/cron/morning`, {
    headers: { Authorization: `Bearer ${process.env.CRON_SECRET}` },
    redirect: "manual",
    signal: AbortSignal.timeout(120_000),
  });
  const data = await response.json().catch(() => null);
  console.log(`Odpowiedź serwera: ${response.status}`);
  if (data?.status) console.log(`Wpis nr ${data.id} | ${data.wyzwalacz} | ${data.status} | ${data.godzina}`);
  console.log(`\n${data?.tresc ?? data?.message ?? "Serwer nie zwrócił briefingu."}`);
  if (!response.ok) process.exitCode = 1;
} catch (error) {
  console.error(
    error.name === "TimeoutError"
      ? "Serwer nie odpowiedział w ciągu 2 minut."
      : "Serwer nie odpowiada. Uruchom go w drugim terminalu: npm.cmd run dev",
  );
  process.exitCode = 1;
}
