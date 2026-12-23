import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:intl/intl.dart';
import 'package:mbc_walkwith/l10n/app_localizations.dart';
import 'package:mbc_walkwith/shared/utils/app_formatters.dart';

/// API times arrive as UTC instants: gifts, statements, prayer requests and
/// group material due dates pass them to the formatters as they are. Each
/// shows on the member's own clock and calendar day; a calendar date is
/// never shifted.
void main() {
  // 00:30 UTC is "yesterday" west of UTC; 23:30 UTC is "tomorrow" east of
  // it, so the local and UTC days differ wherever the device is off UTC.
  final offset = DateTime.utc(2026, 9, 15, 12).toLocal().timeZoneOffset;
  final instant = offset.isNegative
      ? DateTime.utc(2026, 9, 15, 0, 30)
      : DateTime.utc(2026, 9, 15, 23, 30);

  Future<BuildContext> contextFor(WidgetTester tester) async {
    late BuildContext captured;
    await tester.pumpWidget(
      Localizations(
        locale: const Locale('en'),
        delegates: AppLocalizations.localizationsDelegates,
        child: Builder(
          builder: (context) {
            captured = context;
            return const SizedBox.shrink();
          },
        ),
      ),
    );
    return captured;
  }

  testWidgets('a UTC instant shows the device day and time', (tester) async {
    final context = await contextFor(tester);
    final local = instant.toLocal();

    expect(
      formatDateOnly(context, instant),
      DateFormat.yMMMd('en').format(local),
    );
    expect(formatTimeOnly(context, instant), DateFormat.Hm('en').format(local));
    expect(
      formatDateTime(context, instant),
      DateFormat.yMMMd('en').add_Hm().format(local),
    );
  });

  testWidgets('a calendar date is shown as it stands', (tester) async {
    final context = await contextFor(tester);

    expect(
      formatDateOnly(context, DateTime.parse('2026-09-15')),
      'Sep 15, 2026',
    );
  });
}
