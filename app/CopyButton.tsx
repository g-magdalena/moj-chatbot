"use client";

import { useState } from "react";

export default function CopyButton({ text, label }: { text: string; label: string }) {
  const [state, setState] = useState<"ready" | "copied" | "failed">("ready");

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(text);
      setState("copied");
    } catch {
      setState("failed");
    }
    setTimeout(() => setState("ready"), 2500);
  }

  return (
    <button type="button" className="secondary" onClick={handleCopy} aria-live="polite">
      {state === "copied" ? "Skopiowano ✓" : state === "failed" ? "Zaznacz tekst i skopiuj ręcznie" : label}
    </button>
  );
}
