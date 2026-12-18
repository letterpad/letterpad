import { headers } from 'next/headers';
import { notFound } from 'next/navigation';

import { getAuthorAndSettingsData, getPostData } from '@/data';

import { ArticleAd } from './article-ad';
import { ArticleEngagement } from './article-engagement';
import { Post } from './post';
import { StructuredData } from '../../components/structured-data';

export async function BlogPost(props) {
  const [post, data] = await Promise.all([
    getPostData(props.params.slug),
    getAuthorAndSettingsData(),
  ]);
  if (!post || !data?.settings || !data?.me) {
    notFound();
  }
  const { settings, me } = data;

  const { name = '', avatar = '' } =
    post.author?.__typename === 'Author' ? post.author : {};

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Article',
    headline: post.title,
    description: post.excerpt ?? post.sub_title,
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

  const clientId = process.env.ADSENSE_CLIENT_ID ?? '';
  const slot = process.env.LETTERPAD_ARTICLE_AD_SLOT ?? '';
  const enabledArticles = process.env.LETTERPAD_ARTICLE_AD_URLS?.split(',').map(
    (url) => url.trim().replace(/\/$/, '')
  );
  const requestHost = headers().get('host');
  const articleUrl = `https://${requestHost}/post/${encodeURIComponent(props.params.slug)}`;
  const hostedArticleAdsEnabled =
    process.env.LETTERPAD_HOSTED_ARTICLE_ADS === 'true' &&
    /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.letterpad\.app$/i.test(requestHost ?? '') &&
    Boolean(post.html?.trim());
  const explicitlyEnabledArticle =
    Number.parseInt(post.reading_time ?? '', 10) >= 3 &&
    enabledArticles?.includes(articleUrl);
  const showAd =
    post.type === 'post' &&
    /^ca-pub-\d+$/.test(clientId) &&
    /^\d+$/.test(slot) &&
    (hostedArticleAdsEnabled || explicitlyEnabledArticle);

  return (
    <>
      <StructuredData data={jsonLd} />
      {post.type === 'post' && <ArticleEngagement postId={post.id} />}
      <Post
        post={post}
        settings={settings}
        me={me}
        articleAd={
          showAd ? (
            <ArticleAd
              key={post.id}
              clientId={clientId}
              slot={slot}
              hostedPublisher={hostedArticleAdsEnabled}
            />
          ) : null
        }
      />
    </>
  );
}
