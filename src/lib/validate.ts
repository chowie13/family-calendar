// Checks for what people type in. No imports, so Node's test runner can run it.

/** A real date written as YYYY-MM-DD, e.g. 1985-04-23. */
export function isValidBirthday(s: string): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (!m) return false;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const date = new Date(y, mo - 1, d);
  return date.getFullYear() === y && date.getMonth() === mo - 1 && date.getDate() === d && y >= 1900;
}

/** A parent PIN: 4 to 8 digits. */
export function isValidPin(s: string): boolean {
  return /^\d{4,8}$/.test(s);
}
