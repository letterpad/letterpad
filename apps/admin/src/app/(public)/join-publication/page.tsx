"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useSession } from "next-auth/react";
import { activePublicationCookie } from "@/components/publications/utils";
import { useEffect, useState } from "react";

export default function JoinPublicationPage() {
  const params = useSearchParams();
  const token = params.get("token") || "";
  const { status } = useSession();
  const [state, setState] = useState<"ready" | "working" | "accepted" | "error">("ready");
  const [message, setMessage] = useState("");
  const loginUrl = `/login?callbackUrl=${encodeURIComponent(`/join-publication?token=${encodeURIComponent(token)}`)}`;
  useEffect(() => {
    if (!token) { setState("error"); setMessage("This invitation link is missing its token."); }
  }, [token]);
  const accept = async () => {
    setState("working"); setMessage("");
    try {
      const res = await fetch("/api/publications/accept", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token }) });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error || "This invitation could not be accepted.");
      document.cookie = activePublicationCookie(body.publicationId);
      setState("accepted"); setMessage("You joined the publication. Opening your workspace…");
      window.location.assign("/posts");
    } catch (e) { setState("error"); setMessage(e instanceof Error ? e.message : "This invitation could not be accepted."); }
  };
  return <main className="mx-auto w-full max-w-xl flex-1 p-6 md:p-12"><h1 className="text-3xl font-semibold">Join a publication</h1>{status === "loading" ? <p className="mt-4">Checking your sign-in…</p> : status !== "authenticated" ? <><p className="mt-3">Sign in or create an account to accept this invitation.</p><Link className="mt-5 inline-block rounded bg-primary px-4 py-2 text-primary-foreground" href={loginUrl}>Continue to sign in</Link></> : <><p className="mt-3">Accept the invitation to join this publication as a writer.</p><button disabled={state === "working" || !token} onClick={accept} className="mt-5 rounded bg-primary px-4 py-2 text-primary-foreground disabled:opacity-60">{state === "working" ? "Joining…" : "Accept invitation"}</button></>}{message && <p role={state === "error" ? "alert" : undefined} className={`mt-4 ${state === "error" ? "text-red-600" : ""}`}>{message}</p>}</main>;
}
