/** Shared compatibility formatter for numeric and older unit-bearing values. */
export function formatReadingTime(value) {
  const match = String(value ?? '').trim().match(/^(\d+)(?:\s*mins?(?:utes?)?)?(?:\s*read)?$/i);
  const parsed = match ? Number(match[1]) : 1;
  const minutes = Number.isSafeInteger(parsed) && parsed > 0 ? parsed : 1;
  return `${minutes} ${minutes === 1 ? 'min' : 'mins'} read`;
}

/** Compute persisted stats from the actual HTML, including MCP-created drafts. */
export function readingStats(html) {
  const text = String(html ?? '')
    .replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, ' ')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&(?:nbsp|#160|#xa0);/gi, ' ')
    .replace(/&(?:#\d+|#x[\da-f]+|[a-z][a-z\d]+);/gi, 'x')
    .trim();
  const words = text ? text.split(/\s+/u).length : 0;
  const minutes = Math.max(1, Math.ceil(words / 200));
  return {
    words,
    characters: text.length,
    spaceless_characters: text.replace(/\s/gu, '').length,
    reading_time: `${minutes} ${minutes === 1 ? 'min' : 'mins'}`,
  };
}
