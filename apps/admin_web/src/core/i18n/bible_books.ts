import type { AppLocale } from "./i18n";

/** Id, chapters and the names: English, Spanish, Simplified, Traditional. */
type BibleBookRow = [string, number, string, string, string, string];

// As in the App's Bible texts; the ids are the ones in a verse id such as
// "rom.8.28".
const rows: BibleBookRow[] = [
  ["gen", 50, "Genesis", "Génesis", "创世记", "創世記"],
  ["exo", 40, "Exodus", "Éxodo", "出埃及记", "出埃及記"],
  ["lev", 27, "Leviticus", "Levítico", "利未记", "利未記"],
  ["num", 36, "Numbers", "Números", "民数记", "民數記"],
  ["deu", 34, "Deuteronomy", "Deuteronomio", "申命记", "申命記"],
  ["jos", 24, "Joshua", "Josué", "约书亚记", "約書亞記"],
  ["jdg", 21, "Judges", "Jueces", "士师记", "士師記"],
  ["rut", 4, "Ruth", "Rut", "路得记", "路得記"],
  ["1sa", 31, "1 Samuel", "1 Samuel", "撒母耳记上", "撒母耳記上"],
  ["2sa", 24, "2 Samuel", "2 Samuel", "撒母耳记下", "撒母耳記下"],
  ["1ki", 22, "1 Kings", "1 Reyes", "列王纪上", "列王紀上"],
  ["2ki", 25, "2 Kings", "2 Reyes", "列王纪下", "列王紀下"],
  ["1ch", 29, "1 Chronicles", "1 Crónicas", "历代志上", "歷代志上"],
  ["2ch", 36, "2 Chronicles", "2 Crónicas", "历代志下", "歷代志下"],
  ["ezr", 10, "Ezra", "Esdras", "以斯拉记", "以斯拉記"],
  ["neh", 13, "Nehemiah", "Nehemías", "尼希米记", "尼希米記"],
  ["est", 10, "Esther", "Ester", "以斯帖记", "以斯帖記"],
  ["job", 42, "Job", "Job", "约伯记", "約伯記"],
  ["psa", 150, "Psalms", "Salmos", "诗篇", "詩篇"],
  ["pro", 31, "Proverbs", "Proverbios", "箴言", "箴言"],
  ["ecc", 12, "Ecclesiastes", "Eclesiastés", "传道书", "傳道書"],
  ["sng", 8, "Song of Songs", "Cantares", "雅歌", "雅歌"],
  ["isa", 66, "Isaiah", "Isaías", "以赛亚书", "以賽亞書"],
  ["jer", 52, "Jeremiah", "Jeremías", "耶利米书", "耶利米書"],
  ["lam", 5, "Lamentations", "Lamentaciones", "耶利米哀歌", "耶利米哀歌"],
  ["ezk", 48, "Ezekiel", "Ezequiel", "以西结书", "以西結書"],
  ["dan", 12, "Daniel", "Daniel", "但以理书", "但以理書"],
  ["hos", 14, "Hosea", "Oseas", "何西阿书", "何西阿書"],
  ["jol", 3, "Joel", "Joel", "约珥书", "約珥書"],
  ["amo", 9, "Amos", "Amós", "阿摩司书", "阿摩司書"],
  ["oba", 1, "Obadiah", "Abdías", "俄巴底亚书", "俄巴底亞書"],
  ["jon", 4, "Jonah", "Jonás", "约拿书", "約拿書"],
  ["mic", 7, "Micah", "Miqueas", "弥迦书", "彌迦書"],
  ["nam", 3, "Nahum", "Nahum", "那鸿书", "那鴻書"],
  ["hab", 3, "Habakkuk", "Habacuc", "哈巴谷书", "哈巴谷書"],
  ["zep", 3, "Zephaniah", "Sofonías", "西番雅书", "西番雅書"],
  ["hag", 2, "Haggai", "Hageo", "哈该书", "哈該書"],
  ["zec", 14, "Zechariah", "Zacarías", "撒迦利亚书", "撒迦利亞書"],
  ["mal", 4, "Malachi", "Malaquías", "玛拉基书", "瑪拉基書"],
  ["mat", 28, "Matthew", "Mateo", "马太福音", "馬太福音"],
  ["mrk", 16, "Mark", "Marcos", "马可福音", "馬可福音"],
  ["luk", 24, "Luke", "Lucas", "路加福音", "路加福音"],
  ["jhn", 21, "John", "Juan", "约翰福音", "約翰福音"],
  ["act", 28, "Acts", "Hechos", "使徒行传", "使徒行傳"],
  ["rom", 16, "Romans", "Romanos", "罗马书", "羅馬書"],
  ["1co", 16, "1 Corinthians", "1 Corintios", "哥林多前书", "哥林多前書"],
  ["2co", 13, "2 Corinthians", "2 Corintios", "哥林多后书", "哥林多後書"],
  ["gal", 6, "Galatians", "Gálatas", "加拉太书", "加拉太書"],
  ["eph", 6, "Ephesians", "Efesios", "以弗所书", "以弗所書"],
  ["php", 4, "Philippians", "Filipenses", "腓立比书", "腓立比書"],
  ["col", 4, "Colossians", "Colosenses", "歌罗西书", "歌羅西書"],
  ["1th", 5, "1 Thessalonians", "1 Tesalonicenses", "帖撒罗尼迦前书", "帖撒羅尼迦前書"],
  ["2th", 3, "2 Thessalonians", "2 Tesalonicenses", "帖撒罗尼迦后书", "帖撒羅尼迦後書"],
  ["1ti", 6, "1 Timothy", "1 Timoteo", "提摩太前书", "提摩太前書"],
  ["2ti", 4, "2 Timothy", "2 Timoteo", "提摩太后书", "提摩太後書"],
  ["tit", 3, "Titus", "Tito", "提多书", "提多書"],
  ["phm", 1, "Philemon", "Filemón", "腓利门书", "腓利門書"],
  ["heb", 13, "Hebrews", "Hebreos", "希伯来书", "希伯來書"],
  ["jas", 5, "James", "Santiago", "雅各书", "雅各書"],
  ["1pe", 5, "1 Peter", "1 Pedro", "彼得前书", "彼得前書"],
  ["2pe", 3, "2 Peter", "2 Pedro", "彼得后书", "彼得後書"],
  ["1jn", 5, "1 John", "1 Juan", "约翰一书", "約翰一書"],
  ["2jn", 1, "2 John", "2 Juan", "约翰二书", "約翰二書"],
  ["3jn", 1, "3 John", "3 Juan", "约翰三书", "約翰三書"],
  ["jud", 1, "Jude", "Judas", "犹大书", "猶大書"],
  ["rev", 22, "Revelation", "Apocalipsis", "启示录", "啟示錄"]
];

const nameColumn = { en: 2, es: 3, "zh-Hans": 4, "zh-Hant": 5 } as const;

export type BibleBook = { id: string; chapters: number; name: string };

/** The books of the Bible in its order, by the reader's names. */
export function bibleBooks(locale: AppLocale): BibleBook[] {
  return rows.map((row) => ({
    id: row[0],
    chapters: row[1],
    name: row[nameColumn[locale]]
  }));
}

/** A verse as the reader names it: "Romans 8:28", "罗马书 8:28". */
export function bibleVerseName(
  verse: { bookId: string; chapter: number; verse: number },
  locale: AppLocale
) {
  const row = rows.find(([id]) => id === verse.bookId);
  return `${row ? row[nameColumn[locale]] : verse.bookId} ${verse.chapter}:${verse.verse}`;
}

/** The parts of a verse id such as "rom.8.28"; null for anything else. */
export function parseVerseId(verseId: string) {
  const [bookId = "", chapter, verse, ...rest] = verseId.split(".");
  const parts = { bookId, chapter: Number(chapter), verse: Number(verse) };
  return rest.length === 0 &&
    rows.some(([id]) => id === bookId) &&
    parts.chapter > 0 &&
    parts.verse > 0
    ? parts
    : null;
}

/**
 * The first verse of a reference as people write it, in any of the four
 * languages: "启示录 22:18-21", "Romans 8:28". Null when no book and chapter
 * are named.
 */
export function verseIdOfReference(text: string) {
  const match = /^(.+?)\s*(\d+)\s*[:：章]\s*(\d+)?/u.exec(text.trim());
  if (!match) return null;
  const name = match[1]!.trim().toLocaleLowerCase();
  const row = rows.find((candidate) =>
    candidate.slice(2).some((title) => String(title).toLocaleLowerCase() === name)
  );
  const chapter = Number(match[2]);
  if (!row || chapter < 1 || chapter > row[1]) return null;
  return `${row[0]}.${chapter}.${Number(match[3] ?? 1) || 1}`;
}
