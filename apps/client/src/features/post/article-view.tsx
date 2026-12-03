'use client';

import { useEffect, useRef } from 'react';

export function ArticleView({ postId }: { postId: string }) {
  const recorded = useRef<string>();
  useEffect(() => {
    function record() {
      if (document.visibilityState !== 'visible' || recorded.current === postId)
        return;
      recorded.current = postId;
      const payload = JSON.stringify({ postId });
      if (!navigator.sendBeacon?.('/api/article-view', payload)) {
        void fetch('/api/article-view', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: payload,
          keepalive: true,
        }).catch(() => {});
      }
    }
    record();
    document.addEventListener('visibilitychange', record);
    return () => document.removeEventListener('visibilitychange', record);
  }, [postId]);
  return null;
}
