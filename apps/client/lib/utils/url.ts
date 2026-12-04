export const getApiRootUrl = () => {
  if (process.env.NEXT_PUBLIC_VERCEL_ENV === 'preview') {
    const protocol = 'https://';
    return new URL(protocol + process.env.NEXT_PUBLIC_VERCEL_BRANCH_URL)
      .toString()
      .replace('client', 'admin');
  }
  return new URL(
    process.env.NEXT_PUBLIC_API_URL!?.replace('api/graphql', '')
  ).toString();
};

export const getProfileUrl = (username: string) => {
  return new URL(`@${username}`, getApiRootUrl()).toString();
};

export const getApiUrl = () => {
  return new URL('/api/graphql', getApiRootUrl()).toString();
};

export const getSessionUrl = () => {
  return new URL('/api/client/session', getApiRootUrl()).toString();
};

/** Build a canonical URL from the publication's public site identity. */
export const getPublicationPostUrl = (
  siteUrl: string | null | undefined,
  slug?: string | null
) => {
  const baseUrl = siteUrl?.trim();
  if (!baseUrl) return slug?.trim() || '/';
  const route = slug?.replace(/^\/+/, '') ?? '';
  return new URL(route, `${baseUrl.replace(/\/+$/, '')}/`).toString();
};
