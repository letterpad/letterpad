'use client';

import Script from 'next/script';
import { useRef } from 'react';

export function ArticleAd({
  clientId,
  slot,
  hostedPublisher,
}: {
  clientId: string;
  slot: string;
  hostedPublisher: boolean;
}) {
  const requested = useRef(false);

  return (
    <aside aria-label="Advertisement" className="my-8 mx-auto w-full max-w-2xl">
      <p className="mb-2 text-center text-xs text-gray-500">Advertisement</p>
      <ins
        className="adsbygoogle block min-h-[100px]"
        data-ad-client={clientId}
        data-ad-slot={slot}
        data-ad-format="auto"
        data-full-width-responsive={hostedPublisher ? 'false' : 'true'}
      />
      <Script
        id="letterpad-article-ads"
        strategy="lazyOnload"
        src={`https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(clientId)}`}
        crossOrigin="anonymous"
        data-overlays={hostedPublisher ? 'bottom' : undefined}
        onReady={() => {
          if (requested.current) return;
          requested.current = true;
          const target = window as Window & { adsbygoogle?: object[] };
          (target.adsbygoogle ??= []).push({});
        }}
      />
    </aside>
  );
}
