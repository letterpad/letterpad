export const PREVIEW_PUBLICATION_COOKIE = 'letterpad_preview_publication';

const publicationIdPattern = /^[A-Za-z0-9_-]{1,100}$/;

export function getPreviewPublicationSelection(
  previewMode: boolean,
  requestUrl: string
) {
  if (!previewMode) return null;

  const url = new URL(requestUrl);
  const requestedIds = url.searchParams.getAll('publication');
  if (requestedIds.length === 0) return null;

  const requestedId = requestedIds[0];
  const publicationId =
    requestedIds.length === 1 && publicationIdPattern.test(requestedId)
      ? requestedId
      : null;
  url.searchParams.delete('publication');
  return { redirectUrl: url, publicationId };
}

export function getClientIdentifierToken(
  previewMode: boolean,
  previewPublicationId: string | undefined,
  clientId: string | undefined
) {
  if (
    previewMode &&
    previewPublicationId &&
    publicationIdPattern.test(previewPublicationId)
  ) {
    return previewPublicationId;
  }
  return clientId;
}
