'use client';

import { useEffect } from 'react';

import { sendAnalyticsEvent } from '@/analytics';

export function ArticleEngagement({ postId }: { postId: string }) {
  useEffect(() => {
    let elapsed = false;
    let halfway = false;
    let read = false;
    const thresholds = new Set([25, 50, 75, 90]);

    function recordRead() {
      if (elapsed && halfway && !read) {
        read = true;
        sendAnalyticsEvent('read', { timer_cycle: 1 });
      }
    }
    function recordScroll() {
      const height = Math.max(
        document.body.scrollHeight,
        document.documentElement.scrollHeight
      );
      const percent = ((window.scrollY + window.innerHeight) / height) * 100;
      for (const threshold of thresholds) {
        if (percent < threshold) continue;
        thresholds.delete(threshold);
        sendAnalyticsEvent('scroll', { percent_scrolled: threshold });
        sendAnalyticsEvent(`scroll_${threshold}`, {
          percent_scrolled: threshold,
        });
        if (threshold >= 50) halfway = true;
      }
      recordRead();
    }
    const timer = window.setTimeout(() => {
      elapsed = true;
      recordRead();
    }, 25000);
    window.addEventListener('scroll', recordScroll, { passive: true });
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('scroll', recordScroll);
    };
  }, [postId]);
  return null;
}
