export type Name = { readonly ar: string; readonly en: string };

/** The way the original rooms are named inside a sentence. Other names are used exactly as staff wrote them. */
export const inSentence = ({ ar, en }: Name): Name => ({
  ar: ar.replace(/^غرفة الفحص (\d+)$/, 'غرفة الفحص رقم $1'),
  en: en.replace(/^Examination Room (\d+)$/, 'examination room $1'),
});

/** Keeps the number or letter of a room on the same line as the word before it. */
export const keepTogether = (name: string) => name.replace(/ (\S{1,3})$/, '\u00a0$1');

/** "Examination Room 3" as a label and a mark that can be shown very large. null when the name has no such ending. */
export function splitName({ ar, en }: Name): { label: Name; mark: string } | null {
  const [a, e] = [ar, en].map((text) => /^(.+) ([A-Za-z0-9]{1,3})$/.exec(text));
  return a && e && a[2] === e[2] ? { label: { ar: a[1]!, en: e[1]! }, mark: a[2]! } : null;
}
