export const WHOLE = /^\d{1,5}$/;
type Length = { ok: true; seconds: number | null } | { ok: false };

const wholeOrEmpty = (value: string): boolean => value === '' || WHOLE.test(value);

/** Minutes and seconds as typed, in seconds. Both left empty: no length yet. */
export function lengthOf(minutes: string, seconds: string): Length {
  const [m, s] = [minutes.trim(), seconds.trim()];
  if (m === '' && s === '') {
    return { ok: true, seconds: null };
  }
  if (!wholeOrEmpty(m) || !wholeOrEmpty(s) || Number(s || 0) > 59) {
    return { ok: false };
  }
  return { ok: true, seconds: Number(m || 0) * 60 + Number(s || 0) };
}
