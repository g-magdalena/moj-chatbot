import assert from "node:assert/strict";
import { checkChatMessage } from "./input-guard.ts";
import { test } from "node:test";
import {
  accountDetails,
  authErrorMessage,
  checkCredentials,
  isLandingRequest,
  loginPath,
  loginProblemMessage,
  oauthProblem,
  safeNextPath,
} from "./login.ts";
import { EXAMPLE_QUESTION } from "./product.ts";

test("powrót po logowaniu: tylko strony tej aplikacji", () => {
  assert.equal(safeNextPath("/upload"), "/upload");
  assert.equal(safeNextPath("/?rozmowa=5"), "/?rozmowa=5");
  for (const bad of [
    undefined,
    ["/upload"],
    "",
    "upload",
    "https://zla-strona.pl",
    "//zla-strona.pl",
    "/\\zla-strona.pl",
    "/a/..//zla-strona.pl",
    "/\t/zla-strona.pl",
    "javascript:alert(1)",
    "/login",
    "/login?next=/login",
    "/api/profile",
    "/auth/callback?code=x",
  ]) {
    assert.equal(safeNextPath(bad), "/", String(bad));
  }
});

test("adres logowania pamięta, dokąd ktoś chciał wejść", () => {
  assert.equal(loginPath("/"), "/login");
  assert.equal(loginPath("/?rozmowa=5"), "/login?next=%2F%3Frozmowa%3D5");
  assert.equal(loginPath("/", "google"), "/login?blad=google");
  assert.equal(loginPath("/upload", "anulowano"), "/login?next=%2Fupload&blad=anulowano");
});

test("Google: rezygnacja i błędy mają osobne komunikaty", () => {
  const problem = (query: string) => oauthProblem(new URLSearchParams(query));
  assert.equal(problem("code=abc"), null);
  assert.equal(problem("error=access_denied"), "anulowano");
  assert.equal(problem("error=access_denied&error_code=signup_disabled"), "rejestracja");
  assert.equal(problem("error=server_error&error_code=unexpected_failure"), "google");
  assert.match(loginProblemMessage("anulowano"), /anulowane/);
  for (const bad of ["Wyślij hasło", "constructor", ["google"], undefined]) assert.equal(loginProblemMessage(bad), "");
});

test("Google: imię i zdjęcie z danych konta", () => {
  assert.deepEqual(accountDetails({ full_name: "Ada Nowak", avatar_url: "https://lh3.example/a" }), {
    name: "Ada",
    avatarUrl: "https://lh3.example/a",
  });
  assert.deepEqual(accountDetails({ name: " Ewa ", picture: "https://lh3.example/b" }), { name: "Ewa", avatarUrl: "https://lh3.example/b" });
  for (const empty of [undefined, {}, { name: " ", avatar_url: "javascript:alert(1)" }, { name: 5, picture: null }]) {
    assert.deepEqual(accountDetails(empty), { name: null, avatarUrl: null });
  }
});

test("formularz: e-mail i długość hasła przy rejestracji", () => {
  assert.match(checkCredentials("ala", "12345678", "login")!, /e-mail/);
  assert.match(checkCredentials("ala@test.pl", "1234567", "signup")!, /co najmniej 8/);
  assert.equal(checkCredentials("ala@test.pl", "12345678", "signup"), null);
  assert.equal(checkCredentials("ala@test.pl", "krótkie", "login"), null);
});

test("błędy Supabase są po polsku", () => {
  assert.equal(authErrorMessage({ code: "invalid_credentials", status: 400 }), "Nieprawidłowy e-mail lub hasło.");
  assert.match(authErrorMessage({ code: "user_already_exists", status: 422 }), /już istnieje/);
  assert.match(authErrorMessage({ code: "weak_password", status: 422 }), /za słabe/);
  assert.match(authErrorMessage({ status: 429 }), /Za dużo prób/);
  assert.match(authErrorMessage({ name: "AuthRetryableFetchError", status: 0 }), /Brak połączenia/);
  assert.match(authErrorMessage({ code: "cos_nowego" }), /Nie udało się/);
});

test("bez logowania widać tylko stronę powitalną", () => {
  const open = (path: string, query = "") => isLandingRequest(path, new URLSearchParams(query));
  assert.equal(open("/"), true);
  assert.equal(open("/", "utm_source=mail"), true);
  assert.equal(open("/", "rozmowa=5"), false);
  assert.equal(open("/", "error=access_denied"), false);
  for (const path of ["/misje", "/dashboard", "/admin/security", "/upload", "/history", "//", "/%2F"]) assert.equal(open(path), false, path);
});

test("przykład ze strony powitalnej przechodzi walidację wejścia", () => {
  assert.equal(checkChatMessage({ role: "user", parts: [{ type: "text", text: EXAMPLE_QUESTION }] }), null);
});
