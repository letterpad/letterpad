"use client";

import Link from "next/link";
import { WorkspacePageHeader } from "@/components/layouts/workspace-header";
import { activePublicationCookie, publicationSlugFromName } from "@/components/publications/utils";
import { useEffect, useState } from "react";

type Publication = { id: string; name: string; slug: string; role: string };
const activate = (id: string) => {
  document.cookie = activePublicationCookie(id);
  window.location.assign("/posts");
};

export default function PublicationsPage() {
  const [publications, setPublications] = useState<Publication[]>([]);
  const [active, setActive] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [saving, setSaving] = useState(false);

  const refresh = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/publications");
      const body = await res.json();
      if (!res.ok) throw new Error(body.error || "Could not load publications.");
      setPublications(body.publications || []);
      setActive(body.activePublicationId || "");
    } catch (e) { setError(e instanceof Error ? e.message : "Could not load publications."); }
    finally { setLoading(false); }
  };
  useEffect(() => { void refresh(); }, []);
  const changeName = (value: string) => {
    setName(value);
    setSlug(publicationSlugFromName(value));
  };
  const create = async (event: React.FormEvent) => {
    event.preventDefault(); setSaving(true); setError("");
    try {
      const res = await fetch("/api/publications", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name, slug }) });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error || "Could not create publication.");
      activate(body.publication.id);
    } catch (e) { setError(e instanceof Error ? e.message : "Could not create publication."); setSaving(false); }
  };
  return <><WorkspacePageHeader title="Publications"><span className="help-text">Choose a publication to manage, or keep using Letterpad as a reader and participant.</span></WorkspacePageHeader><main className="mx-auto w-full max-w-4xl p-6 md:p-10">
    <section className="mt-8 rounded-lg border p-6"><h2 className="text-xl font-semibold">Your publications</h2>
      {loading ? <p className="mt-4">Loading publications…</p> : error ? <p role="alert" className="mt-4 text-red-600">{error}</p> : publications.length === 0 ? <p className="mt-4 text-muted-foreground">You are not a member of any publications yet.</p> : <ul className="mt-4 divide-y">{publications.map((p) => <li key={p.id} className="flex flex-wrap items-center justify-between gap-3 py-4"><div><p className="font-medium">{p.name}</p><p className="text-sm text-muted-foreground">/{p.slug} · {p.role}</p></div><div className="flex gap-2">{active === p.id ? <span className="rounded border px-3 py-2 text-sm">Active</span> : <button className="rounded border px-3 py-2 text-sm" onClick={() => activate(p.id)}>Switch</button>}{p.role === "owner" && <Link className="rounded border px-3 py-2 text-sm" href={`/publications/${encodeURIComponent(p.id)}/team`}>Team</Link>}</div></li>)}</ul>}
    </section>
    {publications.some((publication) => publication.role === "owner") ? <p className="mt-6 rounded-lg border p-5 text-sm text-muted-foreground">You can own one publication. Manage its team from the publication list above.</p> : <section className="mt-6 rounded-lg border p-6"><h2 className="text-xl font-semibold">Create a publication</h2><p className="mt-1 text-sm text-muted-foreground">Start a shared publication with its own team.</p><form className="mt-4 grid gap-4 sm:grid-cols-2" onSubmit={create}><label className="grid gap-1 text-sm">Name<input required value={name} onChange={(e) => changeName(e.target.value)} className="rounded border bg-transparent px-3 py-2" /></label><label className="grid gap-1 text-sm">Slug<input required pattern="[a-z0-9]+(?:-[a-z0-9]+)*" value={slug} onChange={(e) => setSlug(e.target.value.toLowerCase())} className="rounded border bg-transparent px-3 py-2" /></label><button disabled={saving} className="rounded bg-primary px-4 py-2 text-primary-foreground disabled:opacity-60 sm:col-span-2">{saving ? "Creating…" : "Create publication"}</button></form></section>}
    {error && <p role="alert" className="mt-4 text-red-600">{error}</p>}
    <p className="mt-6"><Link className="underline" href="/">Continue as a reader</Link></p>
  </main></>;
}
