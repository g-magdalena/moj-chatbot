import Link from "next/link";
import { EXAMPLE_QUESTION, PRODUCT_NAME } from "@/lib/product";
import { type Limits, numberLabel } from "@/lib/rate-limit";
import { MAX_MAILS } from "@/lib/triage";
import ThemeToggle from "./ThemeToggle";
import styles from "./landing.module.css";

// Strona powitalna dla niezalogowanych (lekcja 11). Nie wywołuje modelu i nie czyta bazy.
// Każde zdanie o możliwościach musi zgadzać się z kodem. Opis produktu: PRODUKT.md.

const SIGNUP = "/login?tryb=rejestracja";

const DRAFT = [
  "Dzień dobry,",
  "konsultacja online trwa 45 minut i kosztuje 150 zł brutto. Termin na jutro potwierdzi pracownik.",
  "Pozdrawiam, Studio Nova",
];

// Słowa pojawiają się po kolei samym CSS-em. Bez animacji tekst jest po prostu widoczny.
function Typed({ text, from }: { text: string; from: number }) {
  return text.split(" ").map((word, i) => (
    <span key={i} className={styles.word} style={{ "--i": from + i } as React.CSSProperties}>
      {word}{" "}
    </span>
  ));
}

function Demo() {
  let count = 0;
  return (
    <figure className={styles.demo}>
      <figcaption>Przykład</figcaption>
      <p className={styles.ask}>{EXAMPLE_QUESTION}</p>
      <div className={styles.sheet}>
        <h2>Szkic odpowiedzi</h2>
        {DRAFT.map((line) => {
          const from = count;
          count += line.split(" ").length;
          return (
            <p key={line}>
              <Typed text={line} from={from} />
            </p>
          );
        })}
        <p className={styles.check}>
          <b>Do sprawdzenia:</b> wolny termin na jutro
        </p>
      </div>
    </figure>
  );
}

// Kartki w tle: czysta ozdoba, ukryta przed czytnikami ekranu.
function Papers() {
  return (
    <div className={styles.papers} aria-hidden="true">
      {[1, 2, 3].map((n) => (
        <svg key={n} viewBox="0 0 200 250" className={styles[`paper${n}`]}>
          <rect x="1" y="1" width="198" height="248" rx="14" />
          <path d="M28 48h84M28 84h144M28 108h144M28 132h112M28 178h144M28 202h70" />
        </svg>
      ))}
    </div>
  );
}

const SITUATIONS = [
  ["Poniedziałek rano, skrzynka po weekendzie", `Wklejasz do ${MAX_MAILS} maili naraz i zaczynasz od najpilniejszego.`],
  ["Klient prosi o rabat, a zasad nie ma", "Szkic nie zgaduje zasad i wskazuje, co musisz ustalić."],
  ["Wybierasz nowy program albo dostawcę", "Porównujesz trzy firmy w jednej tabeli, z linkami do źródeł."],
];

export default function Landing({ limits }: { limits: Limits }) {
  const questions = [
    [
      "Czy odpowiedzi wysyłają się same?",
      "Nie. Powstaje tylko szkic, a model AI może się pomylić. Czytasz go, poprawiasz i wysyłasz ze swojej skrzynki.",
    ],
    [
      "Czy agent zna ceny mojej firmy?",
      "Jeszcze nie. To wersja pokazowa z danymi przykładowej firmy Studio Nova. Własnego cennika na nowym koncie nie dodasz.",
    ],
    [
      "Co dzieje się z tym, co wkleję?",
      "Rozmowy z czatu zapisują się na Twoim koncie i inni użytkownicy ich nie widzą. Treść trafia do modelu AI przez usługę OpenRouter, dlatego nie wklejaj danych osobowych ani poufnych.",
    ],
    [
      "Jakie są limity?",
      `Do ${limits.callsPerHour} zapytań na godzinę i ${numberLabel(limits.tokensPerDay)} tokenów na dobę. Tokeny to miara długości tekstu. Długie zadanie może zużyć cały dzienny limit, a nowy zaczyna się o północy.`,
    ],
    ["Czy muszę coś instalować?", "Nie. Wystarczy przeglądarka w komputerze albo telefonie i darmowe konto."],
  ];

  return (
    <div className={styles.page}>
      <header className={styles.bar}>
        <span className="brand">
          <span className="brand-mark" aria-hidden="true">
            SN
          </span>
          <b className={styles.name}>{PRODUCT_NAME}</b>
        </span>
        <span className={styles.barActions}>
          <ThemeToggle />
          <Link className="secondary" href="/login">
            Zaloguj się
          </Link>
        </span>
      </header>

      <main>
        <section className={styles.hero}>
          <Papers />
          <div className={styles.lead}>
            <h1>
              <span>Klient napisał.</span> <span>Szkic odpowiedzi jest gotowy.</span>
            </h1>
            <p>
              Wklej wiadomość, a {PRODUCT_NAME} przygotuje odpowiedź. Ty ją sprawdzasz i wysyłasz.
            </p>
            <Link className={styles.cta} href={SIGNUP}>
              Zacznij za darmo
            </Link>
          </div>
          <Demo />
        </section>

        <section className={styles.shift}>
          <div className={styles.before}>
            <h2>Dziś</h2>
            <p>Wiadomości przybywa, a każdą odpowiedź piszesz od zera. Między jednym klientem a drugim.</p>
          </div>
          <div className={styles.after}>
            <h2>Ze {PRODUCT_NAME}</h2>
            <p>Zaczynasz od gotowego szkicu. Widzisz też, czego w nim brakuje, zanim cokolwiek wyślesz.</p>
          </div>
        </section>

        <section className={styles.features}>
          <h2>Co zrobi za Ciebie</h2>
          <article className={styles.wide}>
            <div>
              <h3>Napisze szkic odpowiedzi</h3>
              <p>Zamiast zgadywać ceny i terminy, wypisuje pod szkicem, co trzeba sprawdzić.</p>
            </div>
            <ul className={styles.gaps} aria-label="Przykład informacji do sprawdzenia">
              <li>wolny termin na jutro</li>
              <li>zasady rabatu</li>
              <li>status zwrotu</li>
            </ul>
          </article>
          <article className={styles.mails}>
            <h3>Ułoży maile według pilności</h3>
            <ol aria-label="Przykład kolejności maili">
              <li>
                <span>Nie działa logowanie</span> <b className="priority wysoki">wysoki</b>
              </li>
              <li>
                <span>Pytanie o fakturę</span> <b className="priority średni">średni</b>
              </li>
              <li>
                <span>Podziękowanie</span> <b className="priority">niski</b>
              </li>
            </ol>
            <p>Do każdego maila dostajesz priorytet z uzasadnieniem i propozycję odpowiedzi.</p>
          </article>
          <article className={styles.report}>
            <h3>Przygotuje raport albo porównanie</h3>
            <table aria-label="Przykład porównania">
              <tbody>
                <tr>
                  <th scope="row">Firma A</th>
                  <td>wersja darmowa [1]</td>
                </tr>
                <tr>
                  <th scope="row">Firma B</th>
                  <td>tylko płatna [2]</td>
                </tr>
                <tr>
                  <th scope="row">Firma C</th>
                  <td>brak danych</td>
                </tr>
              </tbody>
            </table>
            <p>Szuka w internecie i podaje numery źródeł. Gdy czegoś nie znajdzie, pisze „brak danych”.</p>
          </article>
        </section>

        <section className={styles.steps}>
          <h2>Pierwszy szkic w trzech krokach</h2>
          <ol>
            <li>
              <h3>Załóż konto</h3>
              <p>E-mailem albo przez Google.</p>
            </li>
            <li>
              <h3>Kliknij przykład</h3>
              <p>Czeka w czacie, nic nie wpisujesz.</p>
            </li>
            <li>
              <h3>Zadaj własne pytanie</h3>
              <p>Wklej wiadomość, na którą trzeba odpisać.</p>
            </li>
          </ol>
        </section>

        <section className={styles.situations}>
          <h2>Przyda się, gdy</h2>
          <dl>
            {SITUATIONS.map(([when, what]) => (
              <div key={when}>
                <dt>{when}</dt>
                <dd>{what}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section className={styles.faq}>
          <h2>Pytania przed startem</h2>
          <div>
            {questions.map(([question, answer]) => (
              <details key={question}>
                <summary>{question}</summary>
                <p>{answer}</p>
              </details>
            ))}
          </div>
        </section>

        <section className={styles.last}>
          <h2>Zacznij od jednej wiadomości</h2>
          <Link className={styles.cta} href={SIGNUP}>
            Zacznij za darmo
          </Link>
        </section>
      </main>

      <footer className={styles.footer}>
        <b>{PRODUCT_NAME}</b>
        <span>Projekt z kursu „Agenci AI”. Dane firmy są przykładowe.</span>
      </footer>
    </div>
  );
}
