import 'latin_diacritic_folding.dart';

/// The words of [query], each as the terms the FTS5 `unicode61` tokenizer of
/// the packs indexes it by: it splits at an apostrophe or hyphen, so "God's"
/// is `god`, `s`. Words of one letter or digit are left out.
List<List<String>> searchWords(String query) {
  return query
      .split(RegExp(r'\s+'))
      .map(
        (word) => word
            .split(_termSeparator)
            .map(normalizeSearchText)
            .where((term) => term.isNotEmpty)
            .toList(growable: false),
      )
      .where((terms) => terms.join().length >= 2)
      .toList(growable: false);
}

final _termSeparator = RegExp(r'[^\p{L}\p{N}\p{M}]+', unicode: true);

double scoreBibleSearchResult({
  required String normalizedQuery,
  required List<String> tokens,
  required String verseText,
}) {
  final normalizedVerse = normalizeSearchText(verseText);
  if (normalizedVerse.isEmpty) {
    return 0;
  }

  if (normalizedVerse.contains(normalizedQuery)) {
    final start = normalizedVerse.indexOf(normalizedQuery);
    return 1000 + normalizedQuery.length - (start * 0.01);
  }

  var score = 0.0;
  if (tokens.isNotEmpty) {
    var hits = 0;
    var hitLength = 0;
    for (final token in tokens) {
      if (normalizedVerse.contains(token)) {
        hits += 1;
        hitLength += token.length;
      }
    }
    if (hits > 0) {
      score += 420 * (hits / tokens.length) + hitLength;
    }
  }

  final orderedCoverage = _orderedCoverage(normalizedQuery, normalizedVerse);
  if (orderedCoverage >= 0.74) {
    score += 180 * orderedCoverage;
  }

  final overlap = _uniqueRuneOverlap(normalizedQuery, normalizedVerse);
  if (overlap >= 0.58) {
    score += 80 * overlap;
  }

  return score >= 80 ? score : 0;
}

/// The letters and digits of [value], of any script, lower case and with
/// Latin diacritics removed, as the FTS5 `unicode61` tokenizer of the packs
/// folds them: "Señor" and "senor" are both `senor`, "fué" is `fue`.
/// Combining marks, such as Hebrew vowel points, are dropped with spaces and
/// punctuation, so pointed Hebrew keeps its consonants.
String normalizeSearchText(String value) {
  final buffer = StringBuffer();
  for (final rune in value.toLowerCase().runes) {
    final folded = foldLatinDiacritic(rune);
    if (_isLetterOrDigit(folded)) {
      buffer.writeCharCode(folded);
    }
  }
  return buffer.toString();
}

final _letterOrDigit = RegExp(r'^[\p{L}\p{N}]$', unicode: true);

bool _isLetterOrDigit(int rune) {
  final isAsciiDigit = rune >= 0x30 && rune <= 0x39;
  final isAsciiLower = rune >= 0x61 && rune <= 0x7A;
  if (isAsciiDigit || isAsciiLower) {
    return true;
  }
  return rune > 0x7F && _letterOrDigit.hasMatch(String.fromCharCode(rune));
}

double _orderedCoverage(String needle, String haystack) {
  if (needle.isEmpty || haystack.isEmpty) {
    return 0;
  }

  final needleRunes = needle.runes.toList(growable: false);
  var matched = 0;
  for (final rune in haystack.runes) {
    if (matched >= needleRunes.length) {
      break;
    }
    if (rune == needleRunes[matched]) {
      matched += 1;
    }
  }
  return matched / needleRunes.length;
}

double _uniqueRuneOverlap(String needle, String haystack) {
  if (needle.isEmpty || haystack.isEmpty) {
    return 0;
  }

  final needleRunes = needle.runes.toSet();
  final haystackRunes = haystack.runes.toSet();
  final overlap = needleRunes.where(haystackRunes.contains).length;
  return overlap / needleRunes.length;
}
