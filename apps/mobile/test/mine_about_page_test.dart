import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/core/platform/external_link_service.dart';
import 'package:mbc_walkwith/core/settings/app_settings.dart';
import 'package:mbc_walkwith/core/settings/app_settings_repository.dart';
import 'package:mbc_walkwith/features/mine/presentation/mine_about_page.dart';
import 'package:mbc_walkwith/l10n/app_localizations.dart';
import 'package:mbc_walkwith/theme/app_theme.dart';

void main() {
  testWidgets('a church link no app opens says so; an opened one does not', (
    tester,
  ) async {
    final links = _LinkService();
    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          appSettingsProvider.overrideWith((ref) => _settings),
          externalLinkServiceProvider.overrideWithValue(links),
        ],
        child: MaterialApp(
          localizationsDelegates: AppLocalizations.localizationsDelegates,
          supportedLocales: AppLocalizations.supportedLocales,
          theme: AppTheme.build(null, Brightness.light),
          home: const MineAboutPage(),
        ),
      ),
    );
    await tester.pumpAndSettle();
    final l10n = AppLocalizations.of(
      tester.element(find.byType(MineAboutPage)),
    )!;

    // A tablet without a phone app.
    links.opens = false;
    await tester.tap(find.text(l10n.churchPhoneTitle));
    await tester.pump();
    expect(links.opened, [Uri(scheme: 'tel', path: '555-0100')]);
    expect(find.text(l10n.aboutLinkOpenError), findsOneWidget);

    ScaffoldMessenger.of(tester.element(find.byType(MineAboutPage)))
        .removeCurrentSnackBar();
    await tester.pumpAndSettle();
    await tester.tap(find.text(l10n.privacyPolicyTitle));
    await tester.pump();
    expect(find.text(l10n.aboutLinkOpenError), findsOneWidget);

    ScaffoldMessenger.of(tester.element(find.byType(MineAboutPage)))
        .removeCurrentSnackBar();
    await tester.pumpAndSettle();
    links.opens = true;
    await tester.tap(find.text(l10n.churchEmailTitle));
    await tester.pump();
    expect(
      links.opened.last,
      Uri(scheme: 'mailto', path: 'office@example.com'),
    );
    expect(find.text(l10n.aboutLinkOpenError), findsNothing);
  });
}

class _LinkService extends ExternalLinkService {
  bool opens = true;
  final List<Uri> opened = [];

  @override
  Future<bool> openExternalUri(Uri uri) async {
    opened.add(uri);
    return opens;
  }
}

const _settings = AppSettings(
  churchName: 'Synthetic Church',
  defaultLocale: 'system',
  prayerEnabled: true,
  givingEnabled: true,
  churchContactPhone: '555-0100',
  churchContactEmail: 'office@example.com',
  privacyPolicyUrl: 'https://church.example.com/privacy',
);
