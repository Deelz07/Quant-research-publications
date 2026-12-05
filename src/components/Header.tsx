import type { ReactNode } from "react";
import { Link } from "react-router-dom";

export function Header({ children }: { children?: ReactNode }) {
  return (
    <header className="flex items-end justify-between gap-4 border-b border-line px-5 py-4">
      <Link to="/" className="block">
        <div className="font-display text-3xl leading-none tracking-tight">Floor</div>
        <div className="mt-1 text-[11px] uppercase tracking-[0.18em] text-muted">Finance society</div>
      </Link>
      {children}
    </header>
  );
}
