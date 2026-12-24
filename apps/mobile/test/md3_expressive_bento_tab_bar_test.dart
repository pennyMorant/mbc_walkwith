import 'dart:math' as math;

import 'package:flutter/material.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/shared/widgets/app_unread_count_badge.dart';
import 'package:mbc_walkwith/shared/widgets/md3_expressive.dart';
import 'package:mbc_walkwith/theme/app_colors.dart';
import 'package:mbc_walkwith/theme/app_theme.dart';

/// The shared segmented tab bar marks its selected item quietly: a secondary
/// container fill, a bolder label and the selected semantics flag.
void main() {
  for (final brightness in Brightness.values) {
    testWidgets('selected item uses the secondary container ($brightness)', (
      tester,
    ) async {
      await _pumpTabBar(tester, brightness: brightness);
      final colorScheme = AppTheme.build(null, brightness).colorScheme;

      expect(_segmentColor(tester, 'Week'), colorScheme.secondaryContainer);
      expect(_segmentColor(tester, 'Events'), colorScheme.tintedCardColor);
      expect(
        _label(tester, 'Week').style?.color,
        colorScheme.onSecondaryContainer,
      );
      expect(
        _label(tester, 'Events').style?.color,
        colorScheme.onSurfaceVariant,
      );
    });

    testWidgets('an unread badge stays legible on the selected item '
        '($brightness)', (tester) async {
      await _pumpTabBar(tester, brightness: brightness, weekUnread: 3);
      final colorScheme = AppTheme.build(null, brightness).colorScheme;

      expect(find.byType(AppUnreadCountBadge), findsOneWidget);
      // The badge (primary, with onPrimary text) needs 3:1 against the
      // selected fill to read as a shape.
      expect(
        _contrast(colorScheme.primary, colorScheme.secondaryContainer),
        greaterThanOrEqualTo(3),
      );
    });
  }

  testWidgets('long labels wrap at twice the text size instead of being cut, '
      'and the segments keep one height', (tester) async {
    tester.view.physicalSize = const Size(360, 800);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);
    await tester.pumpWidget(
      MaterialApp(
        theme: AppTheme.build(null, Brightness.light),
        home: MediaQuery(
          data: const MediaQueryData(textScaler: TextScaler.linear(2)),
          child: Scaffold(
            body: Md3ExpressiveBentoTabBar<int>(
              selectedValue: 0,
              onChanged: (_) {},
              items: const [
                Md3ExpressiveBentoTabItem(
                  value: 0,
                  label: 'Antiguo Testamento',
                ),
                Md3ExpressiveBentoTabItem(value: 1, label: 'Nuevo Testamento'),
              ],
            ),
          ),
        ),
      ),
    );

    expect(tester.takeException(), isNull);
    for (final label in ['Antiguo Testamento', 'Nuevo Testamento']) {
      final paragraph = tester.renderObject<RenderParagraph>(find.text(label));
      expect(paragraph.didExceedMaxLines, isFalse, reason: label);
    }
    final segments = find.byType(InkWell);
    expect(
      tester.getSize(segments.first).height,
      tester.getSize(segments.last).height,
    );
  });

  testWidgets('selection is not shown by colour alone', (tester) async {
    final semantics = tester.ensureSemantics();
    await _pumpTabBar(tester, brightness: Brightness.light);

    expect(_label(tester, 'Week').style?.fontWeight, FontWeight.w800);
    expect(_label(tester, 'Events').style?.fontWeight, FontWeight.w600);
    expect(
      tester.getSemantics(find.text('Week')),
      containsSemantics(
        label: 'Week',
        isButton: true,
        hasSelectedState: true,
        isSelected: true,
      ),
    );
    expect(
      tester.getSemantics(find.text('Events')),
      containsSemantics(
        label: 'Events',
        isButton: true,
        hasSelectedState: true,
        isSelected: false,
      ),
    );
    semantics.dispose();
  });
}

Future<void> _pumpTabBar(
  WidgetTester tester, {
  required Brightness brightness,
  int weekUnread = 0,
}) async {
  await tester.pumpWidget(
    MaterialApp(
      theme: AppTheme.build(null, brightness),
      home: Scaffold(
        body: Center(
          child: Md3ExpressiveBentoTabBar<int>(
            selectedValue: 0,
            onChanged: (_) {},
            items: [
              Md3ExpressiveBentoTabItem(
                value: 0,
                label: 'Week',
                trailing: weekUnread > 0
                    ? AppUnreadCountBadge(count: weekUnread)
                    : null,
              ),
              const Md3ExpressiveBentoTabItem(value: 1, label: 'Events'),
            ],
          ),
        ),
      ),
    ),
  );
}

Color? _segmentColor(WidgetTester tester, String label) {
  return tester
      .widget<Material>(
        find
            .ancestor(of: find.text(label), matching: find.byType(Material))
            .first,
      )
      .color;
}

Text _label(WidgetTester tester, String label) =>
    tester.widget<Text>(find.text(label));

double _contrast(Color a, Color b) {
  final la = a.computeLuminance();
  final lb = b.computeLuminance();
  return (math.max(la, lb) + 0.05) / (math.min(la, lb) + 0.05);
}
