"use client";

import Link from "next/link";

/** Wraps a name or avatar so it opens that person's profile. Stops the click from reaching a parent card. */
export default function ProfileLink({ id, children, className }: { id: number; children: React.ReactNode; className?: string }) {
  return (
    <Link href={`/u/${id}`} className={className ? `profile-link ${className}` : "profile-link"} onClick={(e) => e.stopPropagation()}
      onDoubleClick={(e) => e.stopPropagation()} onPointerUp={(e) => e.stopPropagation()}>
      {children}
    </Link>
  );
}
