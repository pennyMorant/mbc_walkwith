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
