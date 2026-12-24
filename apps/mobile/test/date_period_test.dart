import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/shared/utils/date_period.dart';

void main() {
  test('week periods use the current Sunday through next Sunday', () {
    final period = DatePeriod.fromDate(
      mode: DatePeriodMode.week,
      date: DateTime(2026, 8, 12),
    );

    expect(period.start, DateTime(2026, 8, 9));
    expect(period.end, DateTime(2026, 8, 16));
  });

  // Run with TZ=America/Los_Angeles to exercise the change: clocks go forward
  // on Sunday 14 March 2027 and back on Sunday 7 November 2027. In UTC the
  // expectations hold trivially.
  test('weeks across a daylight saving change start and end at midnight', () {
    for (final date in [
      DateTime(2027, 3, 17),
      DateTime(2027, 3, 13),
      DateTime(2027, 11, 10),
      DateTime(2027, 11, 6),
    ]) {
      final period = DatePeriod.fromDate(mode: DatePeriodMode.week, date: date);
      final sunday = DateTime(
        date.year,
        date.month,
        date.day - date.weekday % 7,
      );
      expect(period.start, sunday, reason: '$date');
      expect(
        period.end,
        DateTime(sunday.year, sunday.month, sunday.day + 7),
        reason: '$date',
      );
      expect(period.next.start, period.end, reason: '$date');
      expect(period.previous.end, period.start, reason: '$date');
    }
  });

  test('point events include the range start and exclude the range end', () {
    final period = DatePeriod.fromDate(
      mode: DatePeriodMode.month,
      date: DateTime(2026, 8, 12),
    );

    expect(period.touches(period.queryFrom, null), isTrue);
    expect(period.touches(period.queryTo, null), isFalse);
  });

  test('an unbounded query keeps content without a date', () {
    expect(
      dateRangeTouches(startsAt: null, endsAt: null, from: null, to: null),
      isTrue,
    );
  });

  test('interval events use half-open overlap boundaries', () {
    final period = DatePeriod.fromDate(
      mode: DatePeriodMode.month,
      date: DateTime(2026, 8, 12),
    );

    expect(
      period.touches(
        period.queryFrom.subtract(const Duration(hours: 2)),
        period.queryFrom,
      ),
      isFalse,
    );
    expect(
      period.touches(
        period.queryFrom.subtract(const Duration(hours: 2)),
        period.queryFrom.add(const Duration(hours: 1)),
      ),
      isTrue,
    );
  });
}
