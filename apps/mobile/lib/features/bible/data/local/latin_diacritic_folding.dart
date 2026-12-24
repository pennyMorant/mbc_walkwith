/// Lower-case Latin letters with one diacritic, by the letter SQLite's FTS5
/// `unicode61` tokenizer folds them to with its default `remove_diacritics 1`
/// (U+00C0 to U+024F and U+1E00 to U+1EFF). Letters it keeps, such as `ß`,
/// `ø`, `ł` or a letter with two diacritics, are not listed.
const _lettersByBase = <String, String>{
  'a': 'àáâãäåāăąǎȁȃȧḁạả',
  'b': 'ḃḅḇ',
  'c': 'çćĉċč',
  'd': 'ďḋḍḏḑḓ',
  'e': 'èéêëēĕėęěȅȇȩḙḛẹẻẽ',
  'f': 'ḟ',
  'g': 'ĝğġģǧǵḡ',
  'h': 'ĥȟḣḥḧḩḫẖ',
  'i': 'ìíîïĩīĭįǐȉȋḭỉị',
  'j': 'ĵǰ',
  'k': 'ķǩḱḳḵ',
  'l': 'ĺļľḷḻḽ',
  'm': 'ḿṁṃ',
  'n': 'ñńņňǹṅṇṉṋ',
  'o': 'òóôõöōŏőơǒǫȍȏȯọỏ',
  'p': 'ṕṗ',
  'r': 'ŕŗřȑȓṙṛṟ',
  's': 'śŝşšſșṡṣẛ',
  't': 'ţťțṫṭṯṱẗ',
  'u': 'ùúûüũūŭůűųưǔȕȗṳṵṷụủ',
  'v': 'ṽṿ',
  'w': 'ŵẁẃẅẇẉẘ',
  'x': 'ẋẍ',
  'y': 'ýÿŷȳẏẙỳỵỷỹ',
  'z': 'źżžẑẓẕ',
};

final Map<int, int> _baseByRune = {
  for (final entry in _lettersByBase.entries)
    for (final rune in entry.value.runes) rune: entry.key.codeUnitAt(0),
};

/// The base letter of a lower-case Latin [rune] with one diacritic (`ñ` is
/// `n`, `é` is `e`), else [rune] itself.
int foldLatinDiacritic(int rune) => _baseByRune[rune] ?? rune;
