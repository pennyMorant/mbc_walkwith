import 'package:flutter/material.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/features/bible/domain/bible_tts_rate.dart';
import 'package:mbc_walkwith/features/bible/domain/bible_tts_state.dart';
import 'package:mbc_walkwith/features/bible/presentation/bible_reader_app_bar.dart';
import 'package:mbc_walkwith/features/bible/presentation/widgets/bible_tts_bar.dart';
import 'package:mbc_walkwith/l10n/app_localizations.dart';

void main() {
  test('reading aloud is under way from its start until it is stopped or '
      'done', () {
    final underway = {
      for (final status in BibleTtsStatus.values)
        status: BibleTtsState(
          status: status,
          rate: bibleTtsDefaultRate,
        ).isUnderway,
    };
    expect(underway, {
      BibleTtsStatus.idle: false,
      BibleTtsStatus.loading: true,
      BibleTtsStatus.speaking: true,
      BibleTtsStatus.paused: true,
      // The member resumes or dismisses an interrupted or failed reading.
      BibleTtsStatus.interrupted: true,
      BibleTtsStatus.error: true,
      // Stopped by the member, or the chapter read to its end.
      BibleTtsStatus.stopped: false,
    });
  });

  testWidgets('TTS bar displays a localized recoverable error', (tester) async {
    await tester.pumpWidget(_app(_bar(status: BibleTtsStatus.error)));
    await tester.pumpAndSettle();

    expect(
      find.text('The system voice for this Bible language is not installed.'),
      findsOneWidget,
    );
    // Stop dismisses the failed reading.
    expect(_button(tester, Icons.stop).onPressed, isNotNull);
  });

  testWidgets('the paused verse is read in full with large text', (
    tester,
  ) async {
    tester.view.physicalSize = const Size(360, 800);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);
    await tester.pumpWidget(
      _app(_bar(status: BibleTtsStatus.paused), textScale: 2),
    );

    final title = find.textContaining('Paused at verse 2');
    expect(
      tester.renderObject<RenderParagraph>(title).didExceedMaxLines,
      isFalse,
    );
    expect(tester.takeException(), isNull);
  });

  testWidgets('TTS bar blocks duplicate playback intents while loading', (
    tester,
  ) async {
    await tester.pumpWidget(_app(_bar(status: BibleTtsStatus.loading)));
    await tester.pumpAndSettle();

    expect(_button(tester, Icons.skip_previous).onPressed, isNull);
    expect(_button(tester, Icons.play_arrow).onPressed, isNull);
    expect(_button(tester, Icons.skip_next).onPressed, isNull);
    expect(_button(tester, Icons.stop).onPressed, isNotNull);
    expect(
      tester.widget<PopupMenuButton<double>>(_speedButton).enabled,
      isFalse,
    );
  });

  testWidgets('the speed button offers the reading speeds', (tester) async {
    double? picked;
    await tester.pumpWidget(
      _app(
        _bar(
          status: BibleTtsStatus.speaking,
          rate: 0.62,
          onRateChanged: (rate) => picked = rate,
        ),
      ),
    );

    // 0.62 reads at about 1.29 times the default.
    expect(find.text('1.29x'), findsOneWidget);
    await tester.tap(_speedButton);
    await tester.pumpAndSettle();
    for (final label in ['0.75x', '1x', '1.25x', '1.5x']) {
      expect(find.text(label), findsOneWidget);
    }

    await tester.tap(find.text('1.5x'));
    await tester.pumpAndSettle();
    expect(picked, bibleTtsMaxRate);
  });

  testWidgets('the app bar offers Read aloud and keeps the chapter people and '
      'places in a menu', (tester) async {
    var readAloud = 0;
    var people = 0;
    var places = 0;
    await tester.pumpWidget(
      _app(
        Builder(
          builder: (context) => Scaffold(
            appBar: BibleReaderAppBar(
              title: 'Romans 8',
              onBack: () {},
              showChapterPeople: true,
              showChapterPlaces: true,
              onShowChapterPeople: () => people++,
              onShowChapterPlaces: () => places++,
              onShowReaderSettings: () {},
              onShowVersePicker: () {},
              onReadAloud: () => readAloud++,
            ),
          ),
        ),
        scaffold: false,
      ),
    );

    // Read aloud, verse picker, reader settings and the menu: no more
    // actions than before Read aloud joined them.
    expect(
      find.descendant(
        of: find.byType(AppBar),
        matching: find.byType(IconButton),
      ),
      findsNWidgets(4),
    );
    await tester.tap(find.byTooltip('Read aloud'));
    expect(readAloud, 1);

    await tester.tap(find.byIcon(Icons.more_vert));
    await tester.pumpAndSettle();
    await tester.tap(find.text('People in this chapter'));
    await tester.pumpAndSettle();
    await tester.tap(find.byIcon(Icons.more_vert));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Places in this chapter'));
    await tester.pumpAndSettle();
    expect((people, places), (1, 1));
  });

  testWidgets('the app bar hides Read aloud and the menu when there is '
      'nothing for them', (tester) async {
    await tester.pumpWidget(
      _app(
        Scaffold(
          appBar: BibleReaderAppBar(
            title: 'Romans 8',
            onBack: () {},
            showChapterPeople: false,
            showChapterPlaces: false,
            onShowChapterPeople: () {},
            onShowChapterPlaces: () {},
            onShowReaderSettings: () {},
          ),
        ),
        scaffold: false,
      ),
    );

    expect(find.byTooltip('Read aloud'), findsNothing);
    expect(find.byIcon(Icons.more_vert), findsNothing);
    expect(find.byTooltip('Reader settings'), findsOneWidget);
  });
}

final _speedButton = find.byType(PopupMenuButton<double>);

IconButton _button(WidgetTester tester, IconData icon) {
  return tester.widget<IconButton>(find.widgetWithIcon(IconButton, icon));
}

BibleTtsBar _bar({
  required BibleTtsStatus status,
  double rate = bibleTtsDefaultRate,
  ValueChanged<double>? onRateChanged,
}) {
  return BibleTtsBar(
    status: status,
    errorCode: status == BibleTtsStatus.error
        ? BibleTtsErrorCode.ttsLanguageUnavailable
        : null,
    rate: rate,
    currentVerseNumber: 2,
    onPlay: () {},
    onPause: () {},
    onStop: () {},
    onPrevious: () {},
    onNext: () {},
    onRateChanged: onRateChanged ?? (_) {},
  );
}

Widget _app(Widget child, {bool scaffold = true, double textScale = 1}) {
  return MaterialApp(
    locale: const Locale('en'),
    localizationsDelegates: AppLocalizations.localizationsDelegates,
    supportedLocales: AppLocalizations.supportedLocales,
    builder: (context, appChild) => MediaQuery(
      data: MediaQuery.of(context)
          .copyWith(textScaler: TextScaler.linear(textScale)),
      child: appChild!,
    ),
    home: scaffold ? Scaffold(bottomNavigationBar: child) : child,
  );
}
