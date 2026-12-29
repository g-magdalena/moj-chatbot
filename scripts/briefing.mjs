// npm run briefing:test — uruchamia briefing na lokalnym serwerze i pokazuje wynik.
// npm run briefing:prod — to samo na opublikowanej aplikacji (adres APP_URL z .env.local).
import { callApp, getBaseUrl, loadSecret } from "./shared.mjs";

const prod = process.argv.includes("prod");
const secret = loadSecret("CRON_SECRET");
console.log(`Uruchamiam briefing: ${getBaseUrl(prod)} …`);
await callApp({ prod, path: "/api/cron/morning", secret });
