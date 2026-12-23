/** A sentence of a mail, with the words in it that the HTML sets in bold. */
export interface Sentence {
  before: string;
  strong?: string;
  after?: string;
}

export const sentenceText = ({ before, strong = '', after = '' }: Sentence): string =>
  `${before}${strong}${after}`;
