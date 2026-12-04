'use server';

import {
  Letterpad,
  LetterpadNotFoundError,
  LetterpadUnauthorizedError,
  MeFragmentFragment,
  PageFragmentFragment,
  PostsFragmentFragment,
  PublicationInfo,
  SettingsFragmentFragment,
} from 'letterpad-sdk';
import { cookies, headers } from 'next/headers';

import { getApiUrl } from '../lib/utils/url';
import {
  getClientIdentifierToken,
  PREVIEW_PUBLICATION_COOKIE,
} from '../lib/utils/previewPublication';

function getLetterpad() {
  const headersList = headers();
  const previewMode = process.env.LETTERPAD_PREVIEW === 'true';
  const previewPublicationId = previewMode
    ? cookies().get(PREVIEW_PUBLICATION_COOKIE)?.value
    : undefined;
  const host = headersList.get('x-forwarded-host')! ?? headersList.get('host');
  return new Letterpad({
    letterpadServer: {
      url: getApiUrl() ?? '',
      token: getClientIdentifierToken(
        previewMode,
        previewPublicationId,
        process.env.CLIENT_ID
      )!,
      host: host.replace('www.', ''),
    },
  });
}

export const getData = async () => {
  try {
    const letterpad = getLetterpad();

    const data = await getAuthorAndSettingsData();
    const settings = data?.settings;
    const me = data?.me;
    if (!settings || !me) {
      return null;
    }
    const result = {
      props: {
        me,
        settings,
        publication: data?.publication ?? null,
        posts: null as unknown as PostsFragmentFragment,
        page: null as unknown as PageFragmentFragment,
      },
    };
    const posts = await letterpad.listPosts('/', 1);
    result.props = {
      ...result.props,
      posts,
    };
    return result.props;
  } catch (e) {
    // eslint-disable-next-line no-console
    console.log(e);
    return undefined;
  }
};

export const getPosts = async (page: number) => {
  const letterpad = getLetterpad();
  const posts = await letterpad.listPosts('/', page);
  return posts;
};

export const getPostData = async (slug: string) => {
  try {
    const letterpad = getLetterpad();
    const r = await letterpad.getPost(slug);

    return r;
  } catch (error) {
    if (
      error instanceof LetterpadNotFoundError ||
      error instanceof LetterpadUnauthorizedError
    ) {
      return undefined;
    }
    // eslint-disable-next-line no-console
    console.error('Could not load post', error);
    return undefined;
  }
};

export const getTagsData = async () => {
  try {
    const letterpad = getLetterpad();
    const [tags, data] = await Promise.all([
      letterpad.listTags(),
      getAuthorAndSettingsData(),
    ]);

    return {
      tags,
      settings: data?.settings,
      me: data?.me,
    };
  } catch (e) {}
};

export const getPostsByTag = async (tag: string) => {
  try {
    const letterpad = getLetterpad();
    const [posts, data] = await Promise.all([
      letterpad.listPosts(tag),
      getAuthorAndSettingsData(),
    ]);

    return {
      posts,
      settings: data?.settings as SettingsFragmentFragment,
      me: data?.me as MeFragmentFragment,
      tagName: tag,
    };
  } catch (e) {}
};

export const getAbout = async () => {
  try {
    const data = await getAuthorAndSettingsData();
    return data;
  } catch (e) {
    return null;
  }
};

export const getSiteMap = async () => {
  try {
    const letterpad = getLetterpad();

    const sitemapResponse = await letterpad.getSitemap();
    return sitemapResponse;
  } catch (e) {}
};

export const getFeed = async () => {
  try {
    const letterpad = getLetterpad();
    const [feedResponse, data] = await Promise.all([
      letterpad.getFeed(),
      getAuthorAndSettingsData(),
    ]);

    return {
      feedResponse,
      me: data?.me,
      settings: data?.settings,
    };
  } catch (e) {}
};

export const getPreviewData = async (hash: string) => {
  try {
    const letterpad = getLetterpad();
    const post = await letterpad.getPost({
      previewHash: hash,
    });
    const data = await getAuthorAndSettingsData();
    return {
      post,
      settings: data?.settings as SettingsFragmentFragment,
      me: data?.me as MeFragmentFragment,
    };
  } catch (e) {
    return null;
  }
};

export const getSettingsData = async () => {
  try {
    const data = await getAuthorAndSettingsData();
    return data?.settings as SettingsFragmentFragment;
  } catch (e) {
    return null;
  }
};

export const getAuthorData = async () => {
  try {
    const data = await getAuthorAndSettingsData();
    return data?.me as MeFragmentFragment;
  } catch (e) {
    return null;
  }
};

export const getAuthorAndSettingsData = async () => {
  try {
    const letterpad = getLetterpad();
    const data = await letterpad.getMeAndSetting();
    return data as {
      me: MeFragmentFragment;
      settings: SettingsFragmentFragment;
      publication: PublicationInfo | null;
    };
  } catch (error) {
    if (
      error instanceof LetterpadNotFoundError ||
      error instanceof LetterpadUnauthorizedError
    ) {
      return null;
    }
    throw error;
  }
};

export const getRelatedPosts = async ({ post_id }) => {
  try {
    const letterpad = getLetterpad();
    const data = await letterpad.getRelatedPosts({ post_id });
    return data;
  } catch (e) {
    return null;
  }
};
