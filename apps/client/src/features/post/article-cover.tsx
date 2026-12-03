import './article-cover.css';

export type ArticleCoverCredit = {
  photographer: string;
  photographerUrl: string;
  source: string;
  sourceUrl: string;
};

export function ArticleCover({
  src,
  title,
  credit,
}: {
  src?: string | null;
  title: string;
  credit?: ArticleCoverCredit | null;
}) {
  if (!src) return null;
  return (
    <figure className="article-cover">
      <img
        src={src}
        loading="lazy"
        alt={title}
        className="block w-full lg:max-h-[80vh] object-cover"
        style={{ minHeight: 200, width: '100%' }}
      />
      {credit && (
        <figcaption className="article-cover-credit">
          Photo by{' '}
          <a
            href={credit.photographerUrl}
            target="_blank"
            rel="noopener noreferrer"
          >
            {credit.photographer}
          </a>{' '}
          on{' '}
          <a href={credit.sourceUrl} target="_blank" rel="noopener noreferrer">
            {credit.source}
          </a>
        </figcaption>
      )}
    </figure>
  );
}
