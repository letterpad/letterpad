import { Metadata } from 'next';
import { notFound } from 'next/navigation';

import { getAuthorAndSettingsData, getPostData } from '@/data';
import { getPublicationPostUrl } from '../../../../lib/utils/url';

interface PostPageLayoutProps {
  katex: React.ReactNode;
  children?: React.ReactNode;
  params: { slug: string };
}

export default async function PostPageLayout({
  children,
  params,
  katex,
}: PostPageLayoutProps) {
  const post = await getPostData(params.slug);

  if (!post) {
    notFound();
  }

  if (post.html?.includes('letterpad-katex')) {
    return (
      <>
        {katex}
        {children}
      </>
    );
  }

  return <>{children}</>;
}

export async function generateMetadata({
  params,
}: PostPageLayoutProps): Promise<Metadata> {
  const [post, data] = await Promise.all([
    getPostData(params.slug),
    getAuthorAndSettingsData(),
  ]);
  if (!post || !data?.settings || !data?.me) return {};
  const { settings, me } = data;
  return {
    title: post.title,
    description: post.excerpt ?? '',
    twitter: {
      title: post.title,
      images: [
        {
          url: post.cover_image?.src!,
          width: post.cover_image?.width!,
          height: post.cover_image?.height!,
          alt: post.title,
        },
      ],
      card: 'summary_large_image',
      description: post.excerpt!,
    },
    alternates: {
      canonical: getPublicationPostUrl(
        data.publication?.site_url || settings.site_url,
        post.slug
      ),
    },
    openGraph: {
      url: getPublicationPostUrl(
        data.publication?.site_url || settings.site_url,
        post.slug
      ),
      title: post.title,
      description: post.excerpt!,
      authors:
        post.author?.__typename === 'Author' && post.author.name
          ? [post.author.name]
          : [],
      siteName: settings.site_title!,
      type: 'article',
    },
  };
}
