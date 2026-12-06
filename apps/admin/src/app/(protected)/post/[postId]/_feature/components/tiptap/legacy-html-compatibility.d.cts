export interface LegacyHtmlIssue {
  line: number;
  reason: string;
}

export interface LegacyHtmlNormalization {
  html: string;
  converted: number;
  skipped: LegacyHtmlIssue[];
}

export function normalizeLegacyHtml(html: string): LegacyHtmlNormalization;
