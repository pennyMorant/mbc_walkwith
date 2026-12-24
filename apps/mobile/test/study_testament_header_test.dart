import 'package:flutter/material.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/features/bible/domain/bible_book.dart';
import 'package:mbc_walkwith/features/study/presentation/widgets/study_testament_header.dart';
import 'package:mbc_walkwith/l10n/app_localizations.dart';
import 'package:mbc_walkwith/shared/widgets/md3_expressive.dart';
import 'package:mbc_walkwith/theme/app_theme.dart';

/// The pinned testament switch grows with its labels: a wrapped second line
/// stays inside the header instead of being clipped.
void main() {
  for (final (locale, scale) in const [
    (Locale('es'), 1.0),
    (Locale('es'), 1.3),
    (Locale('es'), 2.0),
    (Locale('en'), 2.0),
    (Locale('zh'), 2.0),
  ]) {
    testWidgets('every label line fits in the header '
        '(${locale.languageCode}, text scale $scale)', (tester) async {
      tester.view.physicalSize = const Size(360, 800);
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.reset);
      await tester.pumpWidget(
        MaterialApp(
          locale: locale,
          localizationsDelegates: AppLocalizations.localizationsDelegates,
          supportedLocales: AppLocalizations.supportedLocales,
          theme: AppTheme.build(null, Brightness.light),
          builder: (context, child) => MediaQuery(
            data: MediaQuery.of(context)
                .copyWith(textScaler: TextScaler.linear(scale)),
            child: child!,
          ),
          home: Scaffold(
            body: CustomScrollView(
              slivers: [
                StudyTestamentHeader(
                  selected: BibleTestament.old,
                  onChanged: (_) {},
                ),
                const SliverToBoxAdapter(child: SizedBox(height: 2000)),
              ],
            ),
          ),
        ),
      );
      final l10n = await AppLocalizations.delegate.load(locale);

      expect(tester.takeException(), isNull);
      final bar = tester.getRect(
        find.byType(Md3ExpressiveBentoTabBar<BibleTestament>),
      );
      for (final label in [l10n.oldTestamentLabel, l10n.newTestamentLabel]) {
        final text = tester.getRect(find.text(label));
        expect(text.top, greaterThanOrEqualTo(bar.top), reason: label);
        expect(text.bottom, lessThanOrEqualTo(bar.bottom), reason: label);
        // A squeezed paragraph keeps its box inside the bar but draws fewer
        // lines than it needs: it is given its full height at its width.
        final paragraph = tester.renderObject<RenderParagraph>(
          find.text(label),
        );
        expect(
          paragraph.size.height,
          greaterThanOrEqualTo(
            paragraph.getMinIntrinsicHeight(paragraph.size.width) - 0.5,
          ),
          reason: label,
        );
      }
    });
  }
}
