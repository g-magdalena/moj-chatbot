// npm run webhook:test — wysyła fikcyjną opinię klienta na lokalny serwer.
// npm run webhook:test:bad-secret — zły sekret, oczekiwane 401.
// npm run webhook:test:bad-data — zdarzenie bez pola type, oczekiwane 400.
// Te same polecenia z „prod” zamiast „test” działają na opublikowanej aplikacji (APP_URL z .env.local).
import { callApp, getBaseUrl, loadSecret } from "./shared.mjs";

const EVENT = {
  event_id: "evt-101",
  type: "nowa_opinia",
  data: {
    klient: "Irena Sowa",
    ocena: 2,
    tresc: "Kurs był ciekawy, ale kubek pękł po tygodniu i nikt nie odpisał na moją reklamację.",
  },
};

const prod = process.argv.includes("prod");
const badSecret = process.argv.includes("bad-secret");
const badData = process.argv.includes("bad-data");
const secret = loadSecret("WEBHOOK_SECRET");
const { type, ...withoutType } = EVENT;

console.log(`Wysyłam zdarzenie ${EVENT.event_id}${badSecret ? " ze złym sekretem" : badData ? " bez pola type" : ""}: ${getBaseUrl(prod)} …`);
await callApp({
  prod,
  path: "/api/webhook",
  secret: badSecret ? "celowo-zly-sekret" : secret,
  body: badData ? withoutType : EVENT,
  expected: badSecret ? 401 : badData ? 400 : 200,
});
