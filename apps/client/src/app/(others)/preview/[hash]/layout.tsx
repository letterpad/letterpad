import { notFound } from 'next/navigation';

import { getPreviewData } from '@/data';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const metadata = { robots: { index: false, follow: false } };

interface PreviewPostLayoutProps {
  children?: React.ReactNode;
  katex: React.ReactNode;
  params: { hash: string };
}

export default async function PostPageLayout({
  children,
  params,
  katex,
}: PreviewPostLayoutProps) {
  const data = await getPreviewData(params.hash);
  if (!data?.post || !data?.settings || !data?.me) {
    notFound();
  }

  if (data.post.html?.includes('letterpad-katex')) {
    return (
      <>
        {katex}
        {children}
      </>
    );
  }

  return <>{children}</>;
}
