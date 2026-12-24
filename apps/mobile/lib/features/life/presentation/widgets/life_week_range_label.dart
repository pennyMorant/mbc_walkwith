import 'package:flutter/widgets.dart';
import 'package:intl/intl.dart';

import '../../../../shared/utils/date_period.dart';

/// The days of [week], Sunday to Saturday, in the App's language: "Dec 20–26",
/// "12月20日–26日", "20–26 dic"; across months "Dec 27 – Jan 2".
String lifeWeekRangeLabel(DatePeriod week, Locale locale) {
  final tag = locale.toLanguageTag();
  // The week's first day is the local midnight nearest its start: DatePeriod
  // subtracts whole days as hours, so a daylight saving change in those days
  // leaves the start an hour off midnight (Saturday 23:00 in the week after
  // the clocks go forward). The last day is counted on the calendar for the
  // same reason.
  final start = week.start;
  final nearest = DateTime(start.year, start.month, start.day, start.hour + 12);
  final first = DateTime(nearest.year, nearest.month, nearest.day);
  final last = DateTime(first.year, first.month, first.day + 6);
  final monthDay = DateFormat.MMMd(tag);
  if (first.month == last.month) {
    final day = DateFormat.d(tag);
    final dayFirst = monthDay.pattern?.startsWith('d') ?? false;
    return dayFirst
        ? '${day.format(first)}–${monthDay.format(last)}'
        : '${monthDay.format(first)}–${day.format(last)}';
  }
  final separator = locale.languageCode == 'zh' ? '–' : ' – ';
  return '${monthDay.format(first)}$separator${monthDay.format(last)}';
}
