import assert from "node:assert/strict";
import { test } from "node:test";
import { authErrorMessage, checkCredentials, loginPath, safeNextPath } from "./login.ts";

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
  ]) {
    assert.equal(safeNextPath(bad), "/", String(bad));
  }
});

test("adres logowania pamięta, dokąd ktoś chciał wejść", () => {
  assert.equal(loginPath("/"), "/login");
  assert.equal(loginPath("/?rozmowa=5"), "/login?next=%2F%3Frozmowa%3D5");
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
