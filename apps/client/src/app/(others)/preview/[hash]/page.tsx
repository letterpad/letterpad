import { notFound } from 'next/navigation';

import { getPreviewData } from '@/data';

import Creative from '@/layouts/Creative';

import { Post } from '../../../../features/post/post';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export default async function Preview({ params }) {
  const data = await getPreviewData(params.hash);
  if (!data?.post || !data?.settings || !data?.me) {
    notFound();
  }
  const { post, settings, me } = data;

  if (post.__typename !== 'Post' || settings.__typename !== 'Setting') {
    notFound();
  }
  if (post.author?.__typename !== 'Author') notFound();
  if (post.page_type === 'zigzag') {
    return (
      <Creative
        data={post}
        site_name={settings.site_title!}
        settings={settings}
        me={me}
      />
    );
  }
  return <Post post={post} settings={settings} me={me} />;
}
