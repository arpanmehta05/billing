// Item search helpers shared by the backend (SQL) and tests.
// Shopkeepers type local words and spellings: "kohni 3/4", "tonti", "simit". Each group below lists words
// that mean the same thing; typing any of them (or the start of one) also searches for the others.

export const SYNONYM_GROUPS: readonly (readonly string[])[] = [
  ['elbow', 'kohni', 'kohani', 'koni', 'bend'],
  ['tap', 'tonti', 'tooti', 'tunti', 'cock'],
  ['cement', 'simit', 'siment', 'cemant', 'semant'],
  ['putty', 'putti', 'puti'],
  ['hose', 'nali', 'garden pipe'],
  ['pipe', 'paip', 'pip'],
  ['sandpaper', 'regmal', 'regmaal', 'emery'],
  ['paint', 'rang', 'pent', 'colour', 'color'],
  ['brush', 'kuchi', 'burush'],
  ['socket', 'jod', 'joint', 'coupler', 'coupling'],
  ['valve', 'walve', 'valv'],
  ['teflon', 'thread tape', 'ptfe'],
  ['solvent', 'solution', 'gum'],
  ['white', 'safed', 'safaid'],
  ['tank', 'tanki', 'tunki'],
  ['shower', 'fuvara', 'fawara'],
  ['cap', 'dhakkan', 'dhakan', 'plug'],
  ['washer', 'vasar', 'washar'],
  ['mixer', 'miksar'],
  ['commode', 'toilet', 'wc', 'latrine'],
  ['basin', 'washbasin'],
  ['primer', 'prymer'],
  ['bucket', 'balti'],
  ['wire', 'taar', 'tar'],
  ['nail', 'keel', 'kil'],
  ['screw', 'pech', 'paych'],
];

/** lower-case, drop inch marks / quotes, split on - ( ) , + _, collapse spaces: '3/4" CPVC-Elbow' -> '3/4 cpvc elbow' */
export function normalizeSearch(s: string): string {
  return s.toLowerCase().replace(/["'`‘’“”″]/g, '').replace(/[-(),+_]/g, ' ').replace(/\s+/g, ' ').trim();
}

/** escape LIKE wildcards so a typed % is matched literally (SQL must say ESCAPE '\') */
export const likeEscape = (s: string) => s.replace(/[\\%_]/g, (c) => `\\${c}`);

/** typed words, each of which must match somewhere in the item */
export function searchWords(q: string): string[] {
  return [...new Set(normalizeSearch(q).split(' ').filter(Boolean))].slice(0, 8);
}

/**
 * Alternatives for one typed word: the word itself plus every word of a synonym group that has a member
 * starting with it ("koh" -> kohni -> elbow). Very short words (1-2 letters) are not expanded: "ta" would pull in too much.
 */
export function expandWord(w: string): string[] {
  const out = new Set([w]);
  if (w.length >= 3) {
    for (const g of SYNONYM_GROUPS) if (g.some((m) => m.startsWith(w))) g.forEach((m) => out.add(m));
  } else {
    for (const g of SYNONYM_GROUPS) if (g.includes(w)) g.forEach((m) => out.add(m));
  }
  return [...out];
}

/** aliases as typed on the item form -> 'kohni, mod' (lower-case, de-duplicated, comma separated) */
export function cleanAliases(s: string | null | undefined): string | null {
  const parts = [...new Set(String(s ?? '').split(/[,;\n]/).map(normalizeSearch).filter(Boolean))];
  return parts.length ? parts.join(', ').slice(0, 300) : null;
}

/** item names compared for duplicates: case, quotes and extra spaces ignored */
export const sameName = (a: string, b: string) => normalizeSearch(a) === normalizeSearch(b);
