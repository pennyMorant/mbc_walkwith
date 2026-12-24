import 'package:flutter/widgets.dart';
import 'package:intl/intl.dart';

import '../../../../shared/utils/date_period.dart';

/// The days of [week], Sunday to Saturday, in the App's language: "Dec 20–26",
/// "12月20日–26日", "20–26 dic"; across months "Dec 27 – Jan 2".
String lifeWeekRangeLabel(DatePeriod week, Locale locale) {
  final tag = locale.toLanguageTag();
  // DatePeriod counts days on the calendar, so the week starts at midnight
  // even across a daylight saving change; the last day is Saturday.
  final first = week.start;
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
