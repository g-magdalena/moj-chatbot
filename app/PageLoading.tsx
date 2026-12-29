// Widok na czas wczytywania strony. Używają go pliki loading.tsx.
export default function PageLoading() {
  return (
    <main className="chat page-loading" role="status">
      <p>Wczytuję stronę…</p>
      <span aria-hidden="true" />
      <span aria-hidden="true" />
      <span aria-hidden="true" />
    </main>
  );
}
