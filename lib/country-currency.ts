// Waluta kraju (kod ISO 3166-1 → ISO 4217). Dashboard potrzebuje jej, żeby zapytać NBP o kurs.
// Kraju spoza listy nie zgadujemy — karta walut pokaże wtedy „Brak danych”.

const EURO_COUNTRIES = "AD AT BE BG CY DE EE ES FI FR GR HR IE IT LT LU LV MC ME MT NL PT SI SK SM VA XK".split(" ");

const OTHER: Record<string, string> = {
  AE: "AED", AL: "ALL", AM: "AMD", AR: "ARS", AU: "AUD", AZ: "AZN", BA: "BAM", BD: "BDT", BH: "BHD", BO: "BOB",
  BR: "BRL", CA: "CAD", CH: "CHF", CL: "CLP", CN: "CNY", CO: "COP", CR: "CRC", CU: "CUP", CZ: "CZK", DK: "DKK",
  DO: "DOP", DZ: "DZD", EG: "EGP", ET: "ETB", GB: "GBP", GE: "GEL", GH: "GHS", GL: "DKK", GT: "GTQ", HK: "HKD",
  HU: "HUF", ID: "IDR", IL: "ILS", IN: "INR", IS: "ISK", JM: "JMD", JO: "JOD", JP: "JPY", KE: "KES", KH: "KHR",
  KR: "KRW", KW: "KWD", KZ: "KZT", LB: "LBP", LI: "CHF", LK: "LKR", MA: "MAD", MD: "MDL", MK: "MKD", MN: "MNT",
  MU: "MUR", MV: "MVR", MX: "MXN", MY: "MYR", NG: "NGN", NO: "NOK", NP: "NPR", NZ: "NZD", OM: "OMR", PA: "USD",
  PE: "PEN", PH: "PHP", PK: "PKR", PL: "PLN", PR: "USD", PY: "PYG", QA: "QAR", RO: "RON", RS: "RSD", SA: "SAR",
  SE: "SEK", SG: "SGD", SN: "XOF", TH: "THB", TN: "TND", TR: "TRY", TW: "TWD", TZ: "TZS", UA: "UAH", UG: "UGX",
  US: "USD", UY: "UYU", UZ: "UZS", VN: "VND", ZA: "ZAR", ZM: "ZMW",
};

export function currencyOf(countryCode: string | null | undefined): string | null {
  if (!countryCode) return null;
  return EURO_COUNTRIES.includes(countryCode) ? "EUR" : (OTHER[countryCode] ?? null);
}
