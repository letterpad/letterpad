"use client";

import Link from "next/link";
import { WorkspacePageHeader } from "@/components/layouts/workspace-header";
import { useParams } from "next/navigation";
import { useSession } from "next-auth/react";
import { useCallback, useEffect, useState } from "react";

type Member = { author_id: string; name: string | null; email: string; role: string };
type Invite = { id: string; email: string; expiresAt: string };
export default function PublicationTeamPage() {
  const { id } = useParams<{ id: string }>();
  const { data: session } = useSession();
  const [members, setMembers] = useState<Member[]>([]);
  const [invites, setInvites] = useState<Invite[]>([]);
  const [owner, setOwner] = useState(false);
  const [loading, setLoading] = useState(true);
  const [email, setEmail] = useState("");
  const [inviteUrl, setInviteUrl] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");
  const base = `/api/publications/${encodeURIComponent(id)}/members`;
  const refresh = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const res = await fetch(base); const body = await res.json();
      if (!res.ok) throw new Error(body.error || "Could not load team.");
      setMembers(body.members || []); setInvites(body.invites || []);
      const currentEmail = session?.user?.email?.toLowerCase();
      setOwner(!!currentEmail && (body.members || []).some((m: Member) => m.role === "owner" && m.email?.toLowerCase() === currentEmail));
    } catch (e) { setError(e instanceof Error ? e.message : "Could not load team."); }
    finally { setLoading(false); }
  }, [base, session?.user?.email]);
  useEffect(() => { void refresh(); }, [refresh]);
  const mutate = async (method: "DELETE", payload: Record<string, string>, key: string) => {
    setBusy(key); setError("");
    try { const res = await fetch(base, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) }); const body = await res.json(); if (!res.ok) throw new Error(body.error || "Could not update team."); await refresh(); }
    catch (e) { setError(e instanceof Error ? e.message : "Could not update team."); }
    finally { setBusy(""); }
  };
  const sendInvite = async (address: string, key: string) => {
    setBusy(key); setError(""); setInviteUrl("");
    try {
      const res = await fetch(base, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: address }) });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error || "Could not send invitation.");
      setInviteUrl(body.inviteUrl);
      if (key === "invite") setEmail("");
      await refresh();
    } catch (e) { setError(e instanceof Error ? e.message : "Could not send invitation."); }
    finally { setBusy(""); }
  };
  const invite = async (e: React.FormEvent) => {
    e.preventDefault();
    await sendInvite(email, "invite");
  };
  return <><WorkspacePageHeader title="Publication team"><span className="help-text">Manage members and invitations for this publication.</span></WorkspacePageHeader><main className="mx-auto w-full max-w-4xl p-6 md:p-10"><Link href="/publications" className="text-sm underline">← Publications</Link>
    {loading ? <p className="mt-6">Loading team…</p> : error && members.length === 0 ? <p role="alert" className="mt-6 text-red-600">{error}</p> : !owner ? <p className="mt-6 rounded border p-4">Only publication owners can manage this team.</p> : <>
      <section className="mt-6 rounded-lg border p-6"><h2 className="text-xl font-semibold">Members</h2>{members.length === 0 ? <p className="mt-3 text-muted-foreground">No team members yet.</p> : <ul className="mt-3 divide-y">{members.map((m) => <li key={m.author_id} className="flex flex-wrap items-center justify-between gap-3 py-3"><span>{m.name || m.email} <span className="text-sm text-muted-foreground">{m.email} · {m.role}</span></span>{m.role !== "owner" && <button disabled={!!busy} onClick={() => mutate("DELETE", { authorId: m.author_id }, m.author_id)} className="rounded border px-3 py-1 text-sm">Remove writer</button>}</li>)}</ul>}</section>
      <section className="mt-5 rounded-lg border p-6"><h2 className="text-xl font-semibold">Invite a writer</h2><form className="mt-3 flex flex-wrap gap-2" onSubmit={invite}><input aria-label="Email address" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="min-w-60 flex-1 rounded border bg-transparent px-3 py-2" placeholder="name@example.com" /><button disabled={!!busy} className="rounded bg-primary px-4 py-2 text-primary-foreground">{busy === "invite" ? "Sending…" : "Send invite"}</button></form>{inviteUrl && <p className="mt-3 break-all text-sm">Invite link: <a className="underline" href={inviteUrl}>{inviteUrl}</a></p>}{invites.length > 0 && <><h3 className="mt-5 font-medium">Pending invitations</h3><ul className="mt-2 divide-y">{invites.map((i) => <li key={i.id} className="flex flex-wrap items-center justify-between gap-3 py-3"><span>{i.email} <span className="text-sm text-muted-foreground">Expires {new Date(i.expiresAt).toLocaleDateString()}</span></span><div className="flex gap-2"><button disabled={!!busy} onClick={() => mutate("DELETE", { inviteId: i.id }, i.id)} className="rounded border px-3 py-1 text-sm">Revoke</button><button disabled={!!busy} onClick={() => sendInvite(i.email, `resend-${i.id}`)} className="rounded border px-3 py-1 text-sm">Resend</button></div></li>)}</ul></>}</section>
    </>}{error && members.length > 0 && <p role="alert" className="mt-4 text-red-600">{error}</p>}</main></>;
}
