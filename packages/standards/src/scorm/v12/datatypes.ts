const DECIMAL = /^-?(?:\d+(?:\.\d*)?|\.\d+)$/;
const INTEGER = /^-?\d{1,10}$/;
const IDENTIFIER = /^[\x21-\x7e]{1,255}$/;
const TIME = /^(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d{1,2})?$/;
const TIMESPAN = /^\d{2,4}:\d{2}:\d{2}(?:\.\d{1,2})?$/;

const SHORT_STRING_LIMIT = 255;
const LONG_STRING_LIMIT = 4096;

export function isDecimal(value: string): boolean {
  return value.length <= SHORT_STRING_LIMIT && DECIMAL.test(value);
}

export function isDecimalInRange(value: string, min: number, max: number): boolean {
  if (!isDecimal(value)) {
    return false;
  }
  const parsed = Number(value);
  return parsed >= min && parsed <= max;
}

export function isIntegerInRange(value: string, min: number, max: number): boolean {
  if (!INTEGER.test(value)) {
    return false;
  }
  const parsed = Number(value);
  return parsed >= min && parsed <= max;
}

export function isIdentifier(value: string): boolean {
  return IDENTIFIER.test(value);
}

export function isString255(value: string): boolean {
  return value.length <= SHORT_STRING_LIMIT;
}

export function isString4096(value: string): boolean {
  return value.length <= LONG_STRING_LIMIT;
}

export function isTime(value: string): boolean {
  return TIME.test(value);
}

export function isTimespan(value: string): boolean {
  return TIMESPAN.test(value);
}
