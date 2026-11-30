import type { Metadata } from "next";
import Link from "next/link";

import { EditorialFrame, EditorialIntro } from "@/components/homepage/frame";

export const metadata: Metadata = {
  title: "About | Letterpad",
  description:
    "Letterpad is an open-source publishing platform and a community of independent writers and readers.",
};

export default function AboutPage() {
  return (
    <EditorialFrame section="about">
      <div className="editorial-about">
        <EditorialIntro
          title="About Letterpad"
          description="Letterpad is an open-source publishing platform and a community of independent writers and readers."
        />
        <section aria-labelledby="about-readers">
          <h2 id="about-readers">Find stories to read</h2>
          <p>
            Writers publish on their own blogs. You can{" "}
            <Link href="/">discover stories</Link> from across Letterpad or{" "}
            <Link href="/topics">browse by topic</Link> to find writers and
            subjects that interest you.
          </p>
        </section>
        <section aria-labelledby="about-writers">
          <h2 id="about-writers">Publish your own writing</h2>
          <p>
            You can <Link href="/register">start a blog on Letterpad</Link> or
            run Letterpad on your own server. The source code is available on{" "}
            <a href="https://github.com/letterpad/letterpad">GitHub</a>, where
            you can report issues and contribute to the project.
          </p>
        </section>
      </div>
    </EditorialFrame>
  );
}
