import { getAuthorAndSettingsData } from '@/data';

export default async function Custom404() {
  // Tenant details are optional here: a transient lookup error must not break
  // the recovery page or claim that an existing site is missing.
  const data = await getAuthorAndSettingsData().catch(() => undefined);
  const siteTitle = data?.settings.site_title || 'this blog';
  const buttonClass =
    'inline-flex min-h-[44px] items-center justify-center rounded-full px-6 py-3 text-sm font-semibold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-pink-600';

  return (
    <section
      aria-labelledby="not-found-title"
      className="flex w-full flex-1 items-center justify-center px-6 py-16 sm:py-24"
    >
      <div className="mx-auto w-full max-w-lg text-center">
        <div aria-hidden="true" className="mb-8 flex justify-center">
          <div className="flex h-20 w-20 -rotate-6 items-center justify-center rounded-2xl bg-pink-50 text-pink-600 ring-1 ring-pink-100 dark:bg-pink-950/40 dark:text-pink-300 dark:ring-pink-900">
            <svg
              width="36"
              height="36"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z" />
              <path d="M14 2v6h6M8 13h8M8 17h5" />
            </svg>
          </div>
        </div>
        <p className="mb-3 text-xs font-semibold uppercase tracking-[0.2em] text-pink-600 dark:text-pink-300">
          Error 404
        </p>
        <h1
          id="not-found-title"
          className="mb-4 text-3xl font-semibold tracking-tight text-gray-900 dark:text-gray-100 sm:text-4xl"
        >
          {data === null ? 'Site not found' : 'Page not found'}
        </h1>
        <p className="mx-auto max-w-sm text-base leading-7 text-gray-500 dark:text-gray-400">
          {data === null
            ? "We couldn't find a blog at this address. Check the spelling, or discover something new on Letterpad."
            : 'This page may have moved, or the link might be out of date. Check the address, or discover more stories on Letterpad.'}
        </p>
        <div className="mt-8 flex flex-col items-stretch justify-center gap-3 sm:flex-row sm:flex-wrap sm:items-center">
          {data && (
            <a
              href="/"
              className={`${buttonClass} max-w-full bg-gray-900 text-white hover:bg-gray-700 dark:bg-gray-100 dark:text-gray-900 dark:hover:bg-white`}
            >
              <span className="break-words">Back to {siteTitle}</span>
            </a>
          )}
          <a
            href="https://letterpad.app"
            className={`${buttonClass} ${data ? 'border border-gray-200 text-gray-700 hover:bg-gray-50 dark:border-gray-700 dark:text-gray-300 dark:hover:bg-gray-800' : 'bg-gray-900 text-white hover:bg-gray-700'}`}
          >
            Explore Letterpad{' '}
            <span aria-hidden="true" className="ml-2">
              &rarr;
            </span>
          </a>
        </div>
      </div>
    </section>
  );
}
