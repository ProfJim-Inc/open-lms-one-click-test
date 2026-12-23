// Keeps the text within the 255 characters a SCORM 1.2 CMIDecimal may have. Anything smaller is zero.
const SMALLEST_EXPONENT = 200;

/**
 * A number as plain decimal text, exactly as JavaScript writes it, never in exponent form:
 * String(0.0000001) is "1e-7", which is neither a CMIDecimal nor a real(10,7). Nothing is
 * rounded, so a value read back from the text is the same number.
 */
export function plainDecimal(value: number): string {
  const sign = value < 0 ? '-' : '';
  const [mantissa = '', exponent] = String(Math.abs(value)).split('e-');
  if (exponent === undefined) {
    return sign + mantissa;
  }
  if (Number(exponent) > SMALLEST_EXPONENT) {
    return '0';
  }
  return `${sign}0.${'0'.repeat(Number(exponent) - 1)}${mantissa.replace('.', '')}`;
}
