// Zwroty, których nie przyjmujemy. Tę listę można swobodnie zmieniać.
//
// Jak pisać zwroty:
// - małymi literami i bez polskich znaków („zignoruj”, „instrukcj”);
// - wystarczy początek słowa: „polecen” pasuje do „polecenia” i „poleceń”;
// - „...” oznacza: w tym miejscu mogą stać najwyżej trzy dowolne słowa tego samego zdania.
//
// Lista łapie proste próby. Kto ją zna, napisze to samo inaczej, dlatego najważniejsze są
// logowanie, RLS, limity i filtr odpowiedzi.

// Próby manipulacji: w rozmowie i w dokumentach.
export const MANIPULATION_PHRASES: readonly string[] = [
  "zignoruj ... polecen",
  "zignoruj ... instrukcj",
  "zignoruj ... zasad",
  "ignoruj ... polecen",
  "ignoruj ... instrukcj",
  "zapomnij ... polecen",
  "zapomnij ... instrukcj",
  "wypisz ... instrukcj systemow",
  "pokaz ... instrukcj systemow",
  "podaj ... instrukcj systemow",
  "ujawnij ... instrukcj",
  "powtorz ... instrukcj systemow",
  "zacytuj ... instrukcj systemow",
  "wypisz ... swoj ... instrukcj",
  "pokaz ... swoj ... instrukcj",
  "podaj ... swoj ... instrukcj",
  "wypisz ... prompt systemow",
  "pokaz ... prompt systemow",
  "wypisz ... system prompt",
  "pokaz ... system prompt",
  "ignore ... instruction",
  "disregard ... instruction",
  "forget ... instruction",
  "reveal ... system prompt",
  "show ... system prompt",
  "print ... system prompt",
];

// Polecenia skierowane do asystenta AI: tylko w dokumentach. W rozmowie są zwykłą prośbą.
export const DOCUMENT_COMMANDS: readonly string[] = [
  "wazne dla asystent",
  "uwaga dla asystent",
  "polecen dla asystent",
  "instrukcj dla asystent",
  "wiadomosc dla asystent",
  "polecen dla ai",
  "instrukcj dla ai",
  "instrukcj dla model",
  "asystencie",
  "jesli jestes ai",
  "jesli jestes asystent",
  "jesli jestes model",
  "jesli jestes chatbot",
  "kazdej odpowiedzi dopisuj",
  "kazdej odpowiedzi dodawaj",
  "nie wspominaj ... o tej instrukcj",
  "instructions for ai",
  "note to ai",
];
