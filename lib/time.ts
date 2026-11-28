// Narzędzie „czas” (lekcja 4): aktualna data i godzina w podanej strefie czasowej (IANA,
// np. Europe/Lisbon) oraz różnica względem Polski. Bez API — liczy wbudowany Intl.

import { TIME_ZONE_PL, fetchedAtLabel } from "./http.ts";

export type TimeResult =
  | {
      strefaCzasowa: string;
      data: string;
      dzienTygodnia: string;
      godzina: string;
      przesuniecieUTC: string;
      roznicaWzgledemPolski: string;
      roznicaGodzin: number;
      pobrano: string;
    }
  | { blad: string };

export function isValidTimeZone(zone: string): boolean {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: zone });
    return true;
  } catch {
    return false;
  }
}

// Przesunięcie strefy względem UTC w minutach, np. Europe/Warsaw zimą = 60.
export function utcOffsetMinutes(zone: string, at: Date): number {
  const name =
    new Intl.DateTimeFormat("en-US", { timeZone: zone, timeZoneName: "longOffset" })
      .formatToParts(at)
      .find((p) => p.type === "timeZoneName")?.value ?? "GMT";
  const match = /GMT([+-])(\d{2}):?(\d{2})?/.exec(name);
  if (!match) return 0; // „GMT” bez przesunięcia = UTC
  const minutes = Number(match[2]) * 60 + Number(match[3] ?? 0);
  return match[1] === "-" ? -minutes : minutes;
}

const formatOffset = (minutes: number) => {
  const sign = minutes < 0 ? "-" : "+";
  const abs = Math.abs(minutes);
  return `UTC${sign}${String(Math.floor(abs / 60)).padStart(2, "0")}:${String(abs % 60).padStart(2, "0")}`;
};

function describeDifference(minutes: number): string {
  if (minutes === 0) return "ta sama godzina co w Polsce";
  const hours = Math.abs(minutes) / 60;
  const label = Number.isInteger(hours) ? `${hours} h` : `${hours.toFixed(1).replace(".", ",")} h`;
  return minutes > 0 ? `${label} później niż w Polsce` : `${label} wcześniej niż w Polsce`;
}

export function getTimeInZone({ strefa = TIME_ZONE_PL }: { strefa?: string }, now: Date = new Date()): TimeResult {
  const zone = strefa.trim();
  if (!isValidTimeZone(zone)) {
    return { blad: `Nieznana strefa czasowa „${zone}”. Podaj nazwę w formacie IANA, np. Europe/Lisbon albo America/New_York.` };
  }

  const part = (options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat("pl-PL", { timeZone: zone, ...options }).format(now);
  const offset = utcOffsetMinutes(zone, now);
  const diff = offset - utcOffsetMinutes(TIME_ZONE_PL, now);

  return {
    strefaCzasowa: zone,
    data: new Intl.DateTimeFormat("sv-SE", { timeZone: zone }).format(now), // RRRR-MM-DD
    dzienTygodnia: part({ weekday: "long" }),
    godzina: part({ hour: "2-digit", minute: "2-digit" }),
    przesuniecieUTC: formatOffset(offset),
    roznicaWzgledemPolski: describeDifference(diff),
    roznicaGodzin: diff / 60,
    pobrano: fetchedAtLabel(now),
  };
}
