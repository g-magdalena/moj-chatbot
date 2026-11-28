// Narzędzie „kalkulator” (lekcja 4). Liczy na liczbach podanych jako osobne argumenty.
// Nie przyjmuje i nie wykonuje żadnego wpisanego kodu ani wyrażeń tekstowych.

import { fetchedAtLabel } from "./http.ts";

export const OPERATIONS = ["dodaj", "odejmij", "pomnoz", "podziel", "potega", "procent"] as const;
export type Operation = (typeof OPERATIONS)[number];

const SYMBOLS: Record<Operation, string> = {
  dodaj: "+",
  odejmij: "−",
  pomnoz: "×",
  podziel: "÷",
  potega: "^",
  procent: "% z",
};

export type CalculatorResult =
  | { dzialanie: string; wynik: number; pobrano: string }
  | { blad: string };

// Zaokrąglenie usuwa błędy zapisu liczb (np. 0,1 + 0,2 = 0,30000000000000004).
const tidy = (value: number) => Math.round(value * 1e10) / 1e10;
const fmt = (value: number) => String(value).replace(".", ",");

export function calculate(
  { operacja, liczby }: { operacja: Operation; liczby: number[] },
  now: () => Date = () => new Date(),
): CalculatorResult {
  if (!OPERATIONS.includes(operacja)) return { blad: "Nieznane działanie." };
  if (!Array.isArray(liczby) || liczby.length < 2) return { blad: "Podaj co najmniej dwie liczby." };
  if (liczby.some((n) => typeof n !== "number" || !Number.isFinite(n))) {
    return { blad: "Wszystkie argumenty muszą być liczbami." };
  }
  if ((operacja === "potega" || operacja === "procent") && liczby.length !== 2) {
    return { blad: "To działanie przyjmuje dokładnie dwie liczby." };
  }

  let wynik: number;
  switch (operacja) {
    case "dodaj":
      wynik = liczby.reduce((a, b) => a + b);
      break;
    case "odejmij":
      wynik = liczby.reduce((a, b) => a - b);
      break;
    case "pomnoz":
      wynik = liczby.reduce((a, b) => a * b);
      break;
    case "podziel":
      if (liczby.slice(1).some((n) => n === 0)) return { blad: "Nie można dzielić przez zero." };
      wynik = liczby.reduce((a, b) => a / b);
      break;
    case "potega":
      wynik = liczby[0] ** liczby[1];
      break;
    case "procent":
      wynik = (liczby[0] / 100) * liczby[1]; // np. 23 % z 400
      break;
  }

  if (!Number.isFinite(wynik)) return { blad: "Wynik jest za duży do policzenia." };
  wynik = tidy(wynik);

  const dzialanie =
    operacja === "procent"
      ? `${fmt(liczby[0])}% z ${fmt(liczby[1])} = ${fmt(wynik)}`
      : `${liczby.map(fmt).join(` ${SYMBOLS[operacja]} `)} = ${fmt(wynik)}`;

  return { dzialanie, wynik, pobrano: fetchedAtLabel(now()) };
}
