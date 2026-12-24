/** The rules for a new password, shared by the sign-up / reset / account forms and the server (lib/auth.ts). */

export const PW_MIN = 8;

// the passwords people pick most, which a guesser tries first (lowercase; also Hebrew-keyboard and Israeli favourites)
const COMMON = new Set(("123456 1234567 12345678 123456789 1234567890 654321 111111 000000 123123 121212 112233 123321 112233 666666 " +
  "222222 333333 444444 555555 777777 888888 999999 159753 147258 147258369 0123456 qwerty qwerty123 qwertyuiop asdfgh asdfghjkl zxcvbn " +
  "password password1 password123 passw0rd abc123 abcdef abcd1234 a12345 aa123456 1q2w3e 1q2w3e4r iloveyou admin admin123 welcome " +
  "letmein monkey dragon sunshine princess football baseball shalom shalom1 israel israel1 yoto yoto123 yotostudio myostudio studio " +
  "/'קראט 123qwe qwe123 1qaz2wsx zaq12wsx michael daniel").split(" "));
/** Why this password is too easy to guess, or null when it's fine. Same rules in the browser (as you type) and on the server. */
export function weakPassword(pw: string): string | null {
  if (pw.length < PW_MIN) return `הסיסמה צריכה להיות באורך ${PW_MIN} תווים לפחות`;
  const p = pw.toLowerCase();
  if (COMMON.has(p) || /^(.)\1+$/.test(p) || "01234567890".includes(p) || "09876543210".includes(p) || "abcdefghijklmnopqrstuvwxyz".includes(p))
    return "הסיסמה הזו נפוצה מדי וקל לנחש אותה. כדאי לבחור משהו קצת פחות צפוי";
  return null;
}


/** What the new-password checklist shows: each rule, met or not ("match" only once the second box has something). */
export function pwChecks(pw: string, pw2: string) {
  const common = pw.length >= PW_MIN && !!weakPassword(pw);
  return {
    long: pw.length >= PW_MIN,
    notCommon: pw.length >= PW_MIN && !common,
    match: pw2.length > 0 && pw === pw2,
    ok: pw.length >= PW_MIN && !common && pw === pw2,
  };
}
