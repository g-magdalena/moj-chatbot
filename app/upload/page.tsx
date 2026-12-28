import type { Metadata } from "next";
import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { type DocumentSummary, listDocuments } from "@/lib/knowledge";
import { getDb } from "@/lib/supabase";
import ThemeToggle from "../ThemeToggle";
import UserMenu from "../UserMenu";
import DocumentList from "./DocumentList";
import UploadForm from "./UploadForm";

export const metadata: Metadata = { title: "Baza wiedzy" };

export default async function UploadPage() {
  // Najpierw sesja. Bez niej nie dotykamy bazy.
  const user = await requireUser("/upload");

  let documents: DocumentSummary[] | null = null;
  try {
    documents = await listDocuments(getDb());
  } catch (error) {
    console.error(error);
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

      <UploadForm />

      <h2>Dokumenty w bazie</h2>
      {documents === null ? (
        <p className="error" role="alert">
          Nie udało się wczytać listy dokumentów. Odśwież stronę za chwilę.
        </p>
      ) : (
        <DocumentList documents={documents} />
      )}
    </main>
  );
}
