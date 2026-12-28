"use client";

import { useState } from "react";

// Zdjęcie z konta Google. Gdy go nie ma albo się nie wczyta: kółko z pierwszą literą.
export default function Avatar({ url, label }: { url: string | null; label: string }) {
  const [isBroken, setIsBroken] = useState(false);

  if (!url || isBroken) {
    return (
      <span className="user-avatar" aria-hidden="true">
        {(Array.from(label.trim())[0] ?? "?").toLocaleUpperCase("pl")}
      </span>
    );
  }
  return (
    <img
      className="user-avatar"
      src={url}
      alt=""
      width={32}
      height={32}
      // Google nie zawsze wydaje zdjęcie, gdy widzi adres obcej strony.
      referrerPolicy="no-referrer"
      onError={() => setIsBroken(true)}
      // Błąd mógł się zdarzyć, zanim React zaczął nasłuchiwać.
      ref={(image) => {
        if (image?.complete && image.naturalWidth === 0) setIsBroken(true);
      }}
    />
  );
}
