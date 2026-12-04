// The never-store rule, enforced on the way in.
//
// A port of src/cody/classification.py. Passwords, account numbers, card
// numbers, SSNs and API keys are not stored at all. Every write of free text
// calls guardWrite, which throws, so a forgotten check is a crash and not a
// silent leak.
//
// The patterns describe shapes, not meaning. They catch the shapes they know
// and will miss a password that looks like an ordinary word. They exist so a
// secret pasted into a chore title or a note still fails closed.

export class NeverStoreError extends Error {
  override name = "NeverStoreError";
}

export interface Finding {
  /** What the pattern is, such as `card_number`. Never the matched text. */
  kind: string;
  start: number;
  end: number;
}

const PATTERNS: ReadonlyArray<readonly [string, RegExp]> = [
  ["anthropic_api_key", /sk-ant-[A-Za-z0-9_-]{20,}/g],
  ["google_api_key", /\bAIza[0-9A-Za-z_-]{35}\b/g],
  ["google_oauth_client_secret", /\bGOCSPX-[A-Za-z0-9_-]{20,}/g],
  ["aws_access_key_id", /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/g],
  ["github_token", /\bgh[pousr]_[A-Za-z0-9]{36,}\b/g],
  ["json_web_token", /\beyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\./g],
  ["private_key_block", /-----BEGIN (?:[A-Z ]+ )?PRIVATE KEY-----/g],
  // Excludes the ranges the SSA never issues.
  ["ssn", /\b(?!000|666|9\d\d)\d{3}-(?!00)\d{2}-(?!0000)\d{4}\b/g],
  ["card_number", /\b(?:\d[ -]?){12,18}\d\b/g],
  [
    "credential_assignment",
    /\b(?:password|passwd|pwd|api[_\- ]?key|secret|token|account[_\- ]?number)\b\s*[:=]\s*\S+/gi,
  ],
];

/** Luhn check, used to keep long ordinary numbers out of the card match. */
function luhnOk(digits: string): boolean {
  let total = 0;
  const reversed = [...digits].reverse();
  for (const [index, char] of reversed.entries()) {
    let value = Number(char);
    if (index % 2) {
      value *= 2;
      if (value > 9) value -= 9;
    }
    total += value;
  }
  return total % 10 === 0;
}

/** Every never-store pattern found in `text`. Safe to log: no matched text. */
export function scanForNeverStore(text: string): Finding[] {
  const findings: Finding[] = [];
  for (const [kind, pattern] of PATTERNS) {
    for (const match of text.matchAll(pattern)) {
      if (kind === "card_number") {
        const digits = match[0].replace(/\D/g, "");
        if (!(digits.length >= 13 && digits.length <= 19 && luhnOk(digits))) continue;
      }
      const start = match.index ?? 0;
      findings.push({ kind, start, end: start + match[0].length });
    }
  }
  return findings.sort((a, b) => a.start - b.start || a.kind.localeCompare(b.kind));
}

/** Throw unless every piece of text may be stored. Call on every write. */
export function guardWrite(...texts: Array<string | null | undefined>): void {
  for (const text of texts) {
    if (!text) continue;
    const findings = scanForNeverStore(text);
    if (findings.length > 0) {
      const detail = findings.map((f) => `${f.kind} at offset ${f.start}`).join(", ");
      throw new NeverStoreError(
        `Cody doesn't store anything that looks like a secret (${detail}). ` +
          "Passwords, account numbers, card numbers and API keys stay out.",
      );
    }
  }
}
