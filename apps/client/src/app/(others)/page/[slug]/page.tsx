// export const runtime = 'edge';

import { Metadata } from 'next';
import { lazy } from 'react';

import { getAuthorAndSettingsData, getPostData } from '@/data';
import { getPublicationPostUrl } from '../../../../lib/utils/url';

import { Post } from '@/features/post/post';

import { StructuredData } from '../../../../components/structured-data';
import Custom404 from '../../../not-found';
const Creative = lazy(() => import('@/layouts/Creative'));

export default async function Page(props) {
  const [post, data] = await Promise.all([
    getPostData(props.params.slug),
    getAuthorAndSettingsData(),
  ]);
  if (!post || !data?.settings || !data?.me) {
    return <Custom404 />;
  }
  const { settings, me } = data;

  const { name = '', avatar = '' } =
    post.author?.__typename === 'Author' ? post.author : {};
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'BlogPosting',
    headline: post.title,
    description: post.excerpt,
    image: post.cover_image.src,
    author: [
      {
        '@type': 'Person',
        name: name,
      },
    ],
    datePublished: post.publishedAt,
    dateModified: post.updatedAt,
    publisher: {
      '@type': 'Organization',
      name: settings.site_title,
      logo: {
        '@type': 'ImageObject',
        url: avatar,
      },
    },
    mainEntityOfPage: {
      '@type': 'WebPage',
      '@id': `${settings.site_url}${post.slug}`,
    },
  };

  return (
    <>
      <StructuredData data={jsonLd} />
      {post.page_type === 'story-builder' ? (
        <Creative
          data={post}
          site_name={settings.site_title!}
          settings={settings}
          me={me}
        />
      ) : (
        <Post post={post} settings={settings} me={me} />
      )}
    </>
  );
}

export async function generateMetadata({ params }): Promise<Metadata> {
  const post = await getPostData(params.slug);
  const data = await getAuthorAndSettingsData();
  if (!post || !data?.me || !data?.settings) return {};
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
      description: me.bio!,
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
      images: [
        {
          url: post.cover_image.src!,
          width: post.cover_image.width!,
          height: post.cover_image.height!,
          alt: post.title,
        },
      ],
    },
  };
}
