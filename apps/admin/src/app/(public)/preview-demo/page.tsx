import Link from "next/link";
import { notFound } from "next/navigation";

export const dynamic = "force-dynamic";

export default function PreviewDemo() {
  if (process.env.LETTERPAD_PREVIEW !== "true") notFound();
  return (
    <main className="mx-auto max-w-3xl overflow-auto px-6 py-12">
      <h1 className="text-3xl font-semibold">Letterpad publications preview</h1>
      <p className="mt-4">An isolated demo with fictional accounts and its own SQLite database.</p>
      <ol className="mt-6 list-decimal space-y-3 pl-6">
        <li><Link href="/login?callbackUrl=%2Fpublications" className="underline">Sign in</Link> with one of the emails below.</li>
        <li>Open the <a href="/demo-inbox/" target="_blank" rel="noreferrer" className="underline">demo email inbox</a> and follow its sign-in link.</li>
        <li>Choose a publication, write a post, or open Team to invite another fictional account.</li>
      </ol>
      <table className="mt-8 w-full text-left">
        <thead><tr><th className="py-2">Email</th><th>Role</th></tr></thead>
        <tbody>
          <tr><td className="py-2">owner@example.test</td><td>Publisher and team manager</td></tr>
          <tr><td className="py-2">writer@example.test</td><td>Writer in The Demo Review</td></tr>
          <tr><td className="py-2">reader@example.test</td><td>Regular user with no publication</td></tr>
          <tr><td className="py-2">outsider@example.test</td><td>Owner of a separate publication</td></tr>
        </tbody>
      </table>
      <p className="mt-6">For a new registration or invitation, use any new address ending in @example.test. All demo emails stay in the local inbox.</p>
      {process.env.PREVIEW_CLIENT_URL && <p className="mt-6"><a className="underline" href={process.env.PREVIEW_CLIENT_URL}>View the public demo publication</a></p>}
    </main>
  );
}
