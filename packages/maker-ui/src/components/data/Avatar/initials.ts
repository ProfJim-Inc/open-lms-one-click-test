/** First user-perceived code point of a word; safe for characters outside the BMP. */
function firstChar(word: string): string {
  return Array.from(word)[0] ?? '';
}

/** Up to two initials, from the first and last words of a name: "Sam Adeyemi" → "SA". */
export function initialsOf(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  const first = words[0] ?? '';
  const last = words.length > 1 ? (words[words.length - 1] ?? '') : '';
  return `${firstChar(first)}${firstChar(last)}`.toLocaleUpperCase();
}
