import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/shared/domain/request_text_limit.dart';

/// `RequestTextLimit` counts as zod's `z.string().trim().max(max)` does.
void main() {
  const limit = RequestTextLimit(500);

  test('counts UTF-16 code units, so each emoji counts twice', () {
    expect(limit.fits('🙏' * 250), isTrue);
    expect(limit.fits('🙏' * 251), isFalse);
    expect(limit.fits('a' * 500), isTrue);
    expect(limit.fits('a' * 501), isFalse);
  });

  test('counts the trimmed text, and no text fits', () {
    expect(const RequestTextLimit(3).fits('  abc \n'), isTrue);
    expect(limit.fits(null), isTrue);
    expect(limit.fits(''), isTrue);
  });

  // JavaScript's `trim`, which zod runs, keeps U+0085 (NEL); Dart's
  // `String.trim` removes it. Both remove every other space below.
  test('trims as JavaScript does, keeping a next line (U+0085) at an '
      'end', () {
    const three = RequestTextLimit(3);
    expect(three.fits('abc\u0085'), isFalse);
    expect(three.fits('\u0085abc'), isFalse);
    expect(three.fits(' \u0085ab '), isTrue);
    for (final space in [
      '\t',
      '\n',
      '\u000B',
      '\f',
      '\r',
      ' ',
      '\u00A0',
      '\u1680',
      '\u2000',
      '\u2005',
      '\u200A',
      '\u2028',
      '\u2029',
      '\u202F',
      '\u205F',
      '\u3000',
      '\uFEFF',
    ]) {
      expect(
        three.fits('${space}abc$space'),
        isTrue,
        reason: 'U+${space.codeUnitAt(0).toRadixString(16)}',
      );
    }
    // Not whitespace to JavaScript or Dart: zero width space, Mongolian
    // vowel separator.
    expect(three.fits('abc\u200B'), isFalse);
    expect(three.fits('abc\u180E'), isFalse);
  });

  test('trims every other code unit as Dart does', () {
    const three = RequestTextLimit(3);
    for (var unit = 0; unit <= 0xFFFF; unit++) {
      if (unit == 0x85 || (unit >= 0xD800 && unit <= 0xDFFF)) {
        continue;
      }
      final text = 'abc${String.fromCharCode(unit)}';
      expect(
        three.fits(text),
        text.trim().length <= 3,
        reason: 'U+${unit.toRadixString(16)}',
      );
    }
  });

  test('check throws with the limit for text that does not fit', () {
    expect(
      () => limit.check('🙏' * 251),
      throwsA(
        isA<RequestTextTooLong>().having((error) => error.max, 'max', 500),
      ),
    );
    limit.check('🙏' * 250);
  });
}
