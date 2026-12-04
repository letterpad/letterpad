"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import { activePublicationCookie } from "./utils";

type Publication = { id: string; name: string; slug: string; role: "owner" | "writer" };
export type PublicationRole = Publication["role"] | null;

export function PublicationSwitcher({ onActiveRoleChange }: { onActiveRoleChange: (role: PublicationRole) => void }) {
  const [items, setItems] = useState<Publication[]>([]);
  const [active, setActive] = useState("");
  useEffect(() => {
    fetch("/api/publications").then(async (r) => {
      if (!r.ok) return;
      const body = await r.json();
      const publications: Publication[] = body.publications || [];
      const activeId = body.activePublicationId || "";
      setItems(publications);
      setActive(activeId);
      onActiveRoleChange(publications.find((p) => p.id === activeId)?.role || null);
    }).catch(() => onActiveRoleChange(null));
  }, [onActiveRoleChange]);

  if (!items.length) return <div className="mx-3 mb-3"><Link className="workspace-nav-link" href="/publications">Publications</Link></div>;
  return <div className="mx-3 mb-3 grid gap-2">
    <label className="grid gap-1 text-xs text-muted-foreground">Publication<select aria-label="Active publication" className="workspace-nav-link" value={active} onChange={(e) => { const id = e.target.value; document.cookie = activePublicationCookie(id); window.location.assign("/posts"); }}>{items.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
    <Link className="text-xs underline" href="/publications">Manage publications</Link>
  </div>;
}
