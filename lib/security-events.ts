// Zdarzenia bezpieczeństwa (lekcja 10): kto i kiedy został zatrzymany. Nigdy treść wiadomości ani rozmowy.

export type EventKind =
  | "odrzucone wejście"
  | "odrzucony dokument"
  | "zatrzymana odpowiedź"
  | "limit godzinowy"
  | "limit dzienny"
  | "brak dostępu"
  // Próba użycia agenta przez zablokowaną osobę.
  | "zablokowane konto"
  // Decyzje administratora: osoba to administrator, a adres konta jest w powodzie.
  | "blokada konta"
  | "odblokowanie konta";

// `reason` to krótki, stały opis z naszego kodu.
export type ReportEvent = (kind: EventKind, reason: string) => Promise<void>;

export type NewEvent = { userId: string; email: string; kind: EventKind; reason: string };
export type EventStore = {
  add: (event: NewEvent) => Promise<number>;
  // Czy ta osoba ma już wcześniejsze zdarzenie tego rodzaju od podanej chwili.
  hasEarlier: (query: { userId: string; kind: EventKind; since: Date; before: number }) => Promise<boolean>;
  remove: (id: number) => Promise<void>;
};

const ONCE_PER_MS = 10 * 60 * 1000;
const REPEATED: readonly EventKind[] = ["limit godzinowy", "limit dzienny", "zablokowane konto"];

// Przekroczenie limitu i próby zablokowanego konta zapisujemy najwyżej raz na 10 minut, żeby jedna osoba nie zasypała panelu.
// Zapis zdarzenia nigdy nie zmienia decyzji: gdy baza nie działa, blokada i tak obowiązuje.
export async function recordEvent(store: EventStore, event: NewEvent, now: () => Date = () => new Date()): Promise<void> {
  try {
    const id = await store.add(event);
    if (!REPEATED.includes(event.kind)) return;
    const since = new Date(now().getTime() - ONCE_PER_MS);
    const { userId, kind } = event;
    if (await store.hasEarlier({ userId, kind, since, before: id })) await store.remove(id);
  } catch (error) {
    console.error(error);
  }
}
