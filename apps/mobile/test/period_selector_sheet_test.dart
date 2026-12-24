import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/l10n/app_localizations.dart';
import 'package:mbc_walkwith/shared/utils/date_period.dart';
import 'package:mbc_walkwith/shared/widgets/period_selector_sheet.dart';
import 'package:mbc_walkwith/theme/app_theme.dart';

void main() {
  testWidgets('month selector is direct and returns a month on tap', (
    tester,
  ) async {
    DatePeriod? selectedPeriod;

    await tester.pumpWidget(
      MaterialApp(
        locale: const Locale('en'),
        localizationsDelegates: AppLocalizations.localizationsDelegates,
        supportedLocales: AppLocalizations.supportedLocales,
        theme: AppTheme.build(null, Brightness.light),
        home: Scaffold(
          body: Builder(
            builder: (context) => FilledButton(
              onPressed: () async {
                selectedPeriod = await showPeriodSelectorSheet(
                  context,
                  DatePeriod.fromDate(
                    mode: DatePeriodMode.month,
                    date: DateTime(2026, 6, 1),
                  ),
                );
              },
              child: const Text('Open'),
            ),
          ),
        ),
      ),
    );

    await tester.tap(find.text('Open'));
    await tester.pumpAndSettle();

    expect(find.text('Choose month'), findsNothing);
    expect(find.text('This month'), findsNothing);
    expect(find.text('Current'), findsNothing);
    expect(find.text('Apply'), findsNothing);
    expect(find.text('2026'), findsOneWidget);

    await tester.tap(find.byTooltip('Next'));
    await tester.pump();
    expect(find.text('2027'), findsOneWidget);

    await tester.tap(find.text('Jul'));
    await tester.pumpAndSettle();

    expect(selectedPeriod?.start, DateTime(2027, 7));
  });

  testWidgets('a leading option closes the sheet and unmarks the months', (
    tester,
  ) async {
    var optionPicks = 0;
    DatePeriod? selectedPeriod;
    var closed = false;

    await tester.pumpWidget(
      MaterialApp(
        locale: const Locale('en'),
        localizationsDelegates: AppLocalizations.localizationsDelegates,
        supportedLocales: AppLocalizations.supportedLocales,
        theme: AppTheme.build(null, Brightness.light),
        home: Scaffold(
          body: Builder(
            builder: (context) => FilledButton(
              onPressed: () async {
                selectedPeriod = await showPeriodSelectorSheet(
                  context,
                  DatePeriod.fromDate(
                    mode: DatePeriodMode.month,
                    date: DateTime(2026, 6, 1),
                  ),
                  leadingOption: PeriodSheetOption(
                    label: 'Recent sermons',
                    icon: Icons.history_rounded,
                    selected: true,
                    onSelected: () => optionPicks += 1,
                  ),
                );
                closed = true;
              },
              child: const Text('Open'),
            ),
          ),
        ),
      ),
    );

    await tester.tap(find.text('Open'));
    await tester.pumpAndSettle();

    // While the option is chosen, June is not shown as the chosen month.
    final june = tester.widget<FilledButton>(
      find.widgetWithText(FilledButton, 'Jun'),
    );
    final colorScheme = AppTheme.build(null, Brightness.light).colorScheme;
    expect(
      june.style?.backgroundColor?.resolve(const <WidgetState>{}),
      isNot(colorScheme.primary),
    );

    await tester.tap(find.text('Recent sermons'));
    await tester.pumpAndSettle();

    expect(optionPicks, 1);
    expect(closed, isTrue);
    expect(selectedPeriod, isNull);
    expect(find.text('Jun'), findsNothing);
  });
}
