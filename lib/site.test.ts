import assert from "node:assert/strict";
import { test } from "node:test";
import { siteUrl } from "./site.ts";

test("adres strony: zmienna, potem Vercel, na końcu komputer lokalny", () => {
  const vercel = "moj-chatbot.vercel.app";
  assert.equal(siteUrl({ NEXT_PUBLIC_SITE_URL: "https://example.com/login?x=1", VERCEL_PROJECT_PRODUCTION_URL: vercel }).href, "https://example.com/");
  assert.equal(siteUrl({ NEXT_PUBLIC_SITE_URL: " example.com/ " }).href, "https://example.com/");
  assert.equal(siteUrl({ NEXT_PUBLIC_SITE_URL: "https://", VERCEL_PROJECT_PRODUCTION_URL: vercel }).href, `https://${vercel}/`);
  assert.equal(siteUrl({}).href, "http://localhost:3000/");
});
