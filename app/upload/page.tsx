import type { Metadata } from "next";
import Link from "next/link";
import { requireSession } from "@/lib/auth";
import { type DocumentSummary, listDocuments } from "@/lib/knowledge";
import { reportEvent } from "@/lib/usage";
import ThemeToggle from "../ThemeToggle";
import UserMenu from "../UserMenu";
import DocumentList from "./DocumentList";
import UploadForm from "./UploadForm";

export const metadata: Metadata = { title: "Baza wiedzy" };

export default async function UploadPage() {
  // Najpierw sesja. Bez niej nie dotykamy bazy.
  const { user, db } = await requireSession("/upload");

  let documents: DocumentSummary[] | null = null;
  if (user.isAdmin) {
    try {
      documents = await listDocuments(db);
    } catch (error) {
      console.error(error);
    }
  } else {
    await reportEvent(user, "brak dostępu", "wejście na stronę bazy wiedzy");
  }

  return (
    <main className="chat upload">
      <header className="top">
        <div className="brand">
          <span className="brand-mark" aria-hidden="true">
            SN
          </span>
          <div>
            <h1>Baza wiedzy</h1>
            <p className="tagline">Dokumenty, z których ma korzystać agent</p>
          </div>
        </div>
        <div className="top-actions">
          <ThemeToggle />
          <Link className="secondary" href="/">
            Czat
          </Link>
          <UserMenu user={user} />
        </div>
      </header>

      {user.isAdmin ? (
        <>
          <UploadForm />
          <h2>Dokumenty w bazie</h2>
          {documents === null ? (
            <p className="error" role="alert">
              Nie udało się wczytać listy dokumentów. Odśwież stronę za chwilę.
            </p>
          ) : (
            <DocumentList documents={documents} />
          )}
        </>
      ) : (
        <p className="error" role="alert">
          Brak dostępu. Dokumentami zarządza administrator.
        </p>
      )}
    </main>
  );
}
