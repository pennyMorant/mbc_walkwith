import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/features/bible/data/local/bible_pack_search.dart';
import 'package:mbc_walkwith/features/bible/data/local/bible_search_ranker.dart';
import 'package:sqflite_common_ffi/sqflite_ffi.dart';

void main() {
  setUpAll(sqfliteFfiInit);

  group('normalizeSearchText', () {
    test('folds Latin diacritics and case', () {
      expect(normalizeSearchText('Señor'), 'senor');
      expect(normalizeSearchText('SEÑOR'), 'senor');
      expect(normalizeSearchText('corazón'), 'corazon');
      expect(normalizeSearchText('fué'), 'fue');
      expect(normalizeSearchText('Ezechîas'), 'ezechias');
      // A combining tilde folds like the precomposed letter.
      expect(normalizeSearchText('Sen\u0303or'), 'senor');
    });

    test('keeps the letters of every script', () {
      expect(normalizeSearchText('神创造天地。'), '神创造天地');
      expect(normalizeSearchText('In the beginning, God'), 'inthebeginninggod');
      expect(normalizeSearchText('Бог есть любовь'), 'богестьлюбовь');
      // Pointed Hebrew keeps its consonants, without vowel points or marks.
      expect(normalizeSearchText('בְּרֵאשִׁית בָּרָא'), 'בראשיתברא');
      expect(normalizeSearchText('בראשית'), 'בראשית');
    });

    test('folds as the FTS5 unicode61 tokenizer of the packs does', () async {
      final db = await databaseFactoryFfi.openDatabase(inMemoryDatabasePath);
      addTearDown(db.close);
      await db.execute(
        "CREATE VIRTUAL TABLE t USING fts5(x, tokenize = 'unicode61')",
      );
      await db.execute("CREATE VIRTUAL TABLE v USING fts5vocab(t, 'instance')");
      final letters = <String>[
        for (var rune = 0xC0; rune < 0x250; rune++) String.fromCharCode(rune),
        for (var rune = 0x1E00; rune < 0x1F00; rune++)
          String.fromCharCode(rune),
      ].where((letter) => normalizeSearchText(letter).isNotEmpty).toList();
      final batch = db.batch();
      for (var i = 0; i < letters.length; i++) {
        batch.insert('t', {'rowid': i + 1, 'x': letters[i]});
      }
      await batch.commit(noResult: true);

      final rows = await db.rawQuery('SELECT doc, term FROM v');
      final terms = {for (final row in rows) row['doc']! as int: row['term']};
      final mismatches = [
        for (var i = 0; i < letters.length; i++)
          if (terms[i + 1] != normalizeSearchText(letters[i]))
            '${letters[i]}: FTS5 ${terms[i + 1]}, '
                'App ${normalizeSearchText(letters[i])}',
      ];
      expect(letters.length, greaterThan(400));
      expect(mismatches, isEmpty);
    });
  });

  test('query words split into terms as the packs index them', () {
    expect(searchWords("God's love"), [
      ['god', 's'],
      ['love'],
    ]);
    expect(searchWords('Don’t'), [
      ['don', 't'],
    ]);
    expect(searchWords("'Beth-el, a"), [
      ['beth', 'el'],
    ]);
    expect(searchWords('¡Señor mío!'), [
      ['senor'],
      ['mio'],
    ]);
    expect(searchWords('神爱世人，甚至'), [
      ['神爱世人', '甚至'],
    ]);
  });

  group('searching a Spanish pack', () {
    late Database packDb;

    setUp(() async {
      packDb = await _spanishFixturePack();
      addTearDown(packDb.close);
    });

    Future<List<String>> search(String query) async {
      final results = await searchBiblePackVerses(
        packDb: packDb,
        query: query,
        normalizedQuery: normalizeSearchText(query),
        limit: 30,
      );
      return results.map((result) => result.verseId).toList();
    }

    test('finds a word with or without its accents', () async {
      expect(await search('Señor'), unorderedEquals(['psa.23.1', 'jhn.20.28']));
      expect(await search('senor'), unorderedEquals(['psa.23.1', 'jhn.20.28']));
      expect(await search('corazón'), unorderedEquals(['psa.51.10']));
      expect(await search('corazon'), unorderedEquals(['psa.51.10']));
    });

    test('finds the 1909 spelling and the modern one alike', () async {
      expect(await search('fué'), unorderedEquals(['gen.1.3', 'jhn.1.6']));
      expect(await search('fue'), unorderedEquals(['gen.1.3', 'jhn.1.6']));
      expect(await search('Ezechías'), ['2ki.18.1']);
    });

    test('a pack without an index matches either apostrophe', () async {
      await packDb.update('meta', {'value': '0'});
      await packDb.update(
        'verses',
        {'text': 'I don’t know him.'},
        where: 'id = ?',
        whereArgs: ['jhn.1.6'],
      );
      await packDb.update(
        'verses',
        {'text': "They don't know him."},
        where: 'id = ?',
        whereArgs: ['jhn.20.29'],
      );

      for (final query in ["don't know", 'don’t', "don't"]) {
        expect(
          await search(query),
          unorderedEquals(['jhn.1.6', 'jhn.20.29']),
          reason: query,
        );
      }
    });

    test('ranks the verse with the whole phrase first', () async {
      expect((await search('señor mio')).first, 'jhn.20.28');
    });
  });
}

Future<Database> _spanishFixturePack() async {
  final db = await databaseFactoryFfi.openDatabase(inMemoryDatabasePath);
  await db.execute(
    'CREATE TABLE meta (key TEXT PRIMARY KEY NOT NULL, value TEXT NOT NULL)',
  );
  await db.execute('''
    CREATE TABLE books (
      id TEXT PRIMARY KEY NOT NULL, testament TEXT NOT NULL,
      category TEXT NOT NULL, name_local TEXT NOT NULL,
      name_en TEXT NOT NULL, abbr_local TEXT NOT NULL,
      abbr_en TEXT NOT NULL, chapter_count INTEGER NOT NULL,
      sort_order INTEGER NOT NULL, text_direction TEXT NOT NULL
    )''');
  await db.execute('''
    CREATE TABLE verses (
      id TEXT PRIMARY KEY NOT NULL, book_id TEXT NOT NULL,
      chapter INTEGER NOT NULL, verse INTEGER NOT NULL,
      text TEXT NOT NULL, spans_json TEXT
    )''');
  await db.insert('meta', {'key': 'has_fts5', 'value': '1'});
  const books = [
    ('gen', 'Génesis', 1),
    ('2ki', '2 Reyes', 12),
    ('psa', 'Salmos', 19),
    ('jhn', 'Juan', 43),
  ];
  for (final (id, name, order) in books) {
    await db.insert('books', {
      'id': id,
      'testament': order > 39 ? 'new' : 'old',
      'category': 'law',
      'name_local': name,
      'name_en': name,
      'abbr_local': name,
      'abbr_en': name,
      'chapter_count': 150,
      'sort_order': order,
      'text_direction': 'ltr',
    });
  }
  const verses = [
    ('gen.1.3', 'Y dijo Dios: Sea la luz: y fué la luz.'),
    ('2ki.18.1', 'En el tercer año de Oseas reinó Ezechîas hijo de Achâz.'),
    ('psa.23.1', 'Jehová es mi pastor; nada me faltará. El Señor me guía.'),
    ('psa.51.10', 'Crea en mí, oh Dios, un corazón limpio.'),
    ('jhn.1.6', 'Fué un hombre enviado de Dios, el cual se llamaba Juan.'),
    (
      'jhn.20.28',
      'Entonces Tomás respondió, y díjole: ¡Señor mío, y Dios mío!',
    ),
    ('jhn.20.29', 'Dícele Jesús: Porque me has visto, Tomás, creiste.'),
  ];
  for (final (id, text) in verses) {
    final parts = id.split('.');
    await db.insert('verses', {
      'id': id,
      'book_id': parts[0],
      'chapter': int.parse(parts[1]),
      'verse': int.parse(parts[2]),
      'text': text,
    });
  }
  await db.execute('''
    CREATE VIRTUAL TABLE verses_fts USING fts5(
      text, content = 'verses', content_rowid = 'rowid',
      tokenize = 'unicode61'
    )''');
  await db.execute("INSERT INTO verses_fts(verses_fts) VALUES('rebuild')");
  return db;
}
