import Link from "next/link";
import type { ReactNode } from "react";

// Puste miejsce zawsze mówi, co zrobić dalej.
export default function EmptyState({ title, children, action }: { title: string; children: ReactNode; action?: { href: string; label: string } }) {
  return (
    <div className="empty-state">
      <h2>{title}</h2>
      <p>{children}</p>
      {action && (
        <Link className="secondary" href={action.href}>
          {action.label}
        </Link>
      )}
    </div>
  );
}
