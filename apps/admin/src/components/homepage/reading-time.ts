export function formatReadingTime(value?: string | null) {
  // Current posts store a number of minutes as text. Older rows and the
  // GraphQL stats field can include the unit.
  const match = value
    ?.trim()
    .match(/^(\d+)(?:\s*(?:mins?|minutes?))?(?:\s+read)?$/i);
  const minutes = Number(match?.[1]);
  return Number.isSafeInteger(minutes) && minutes > 0
    ? `${minutes} min read`
    : "";
}
