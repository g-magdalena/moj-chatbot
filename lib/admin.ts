// Administrator to osoba, której adres jest w zmiennej ADMIN_EMAILS (adresy po przecinku).
// Adres musi pochodzić ze sprawdzonej sesji, nigdy z przeglądarki.
export function isAdminEmail(email: string, list: string | undefined): boolean {
  const wanted = email.trim().toLowerCase();
  return wanted !== "" && (list ?? "").split(",").some((item) => item.trim().toLowerCase() === wanted);
}
