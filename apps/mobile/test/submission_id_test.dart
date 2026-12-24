import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/core/api/submission_id.dart';

void main() {
  test('a submission id is a UUID v4 that next replaces', () {
    final uuidV4 = RegExp(
      r'^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$',
    );
    final submission = SubmissionId();
    final first = submission.value;

    expect(first, matches(uuidV4));
    expect(submission.value, first);
    submission.next();
    expect(submission.value, matches(uuidV4));
    expect(submission.value, isNot(first));
    expect(SubmissionId().value, isNot(submission.value));
  });
}
