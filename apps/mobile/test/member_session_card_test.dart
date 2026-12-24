import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/core/identity/member_session_repository.dart';
import 'package:mbc_walkwith/core/settings/app_settings.dart';
import 'package:mbc_walkwith/features/mine/presentation/widgets/member_session_card.dart';
import 'package:mbc_walkwith/l10n/app_localizations.dart';
import 'package:mbc_walkwith/shared/widgets/app_button.dart';
import 'package:mbc_walkwith/theme/app_theme.dart';

void main() {
  testWidgets('member card contains long Spanish content on a narrow view', (
    tester,
  ) async {
    await _setNarrowView(tester);

    await tester.pumpWidget(
      _app(
        child: const MemberSessionCard(
          session: _session,
          settings: AppSettings.defaults,
        ),
      ),
    );

    expect(find.text(_session.member.displayName), findsOneWidget);
    expect(find.text(_session.member.email), findsOneWidget);
    expect(find.text('Activo'), findsOneWidget);
    expect(find.text('Miembro'), findsOneWidget);
    expect(find.text('active'), findsNothing);
    expect(find.text('member'), findsNothing);
    // The group ID projection is never shown; Mine's participation tiles
    // show the member's groups.
    expect(find.text('group-1'), findsNothing);
    expect(tester.takeException(), isNull);
  });

  testWidgets('guest card uses the shared sign-in button on a narrow view', (
    tester,
  ) async {
    await _setNarrowView(tester);

    await tester.pumpWidget(
      _app(
        child: const MemberSessionCard(
          session: null,
          settings: AppSettings.defaults,
        ),
      ),
    );

    expect(find.byType(AppButton), findsOneWidget);
    expect(tester.takeException(), isNull);
  });
}

Future<void> _setNarrowView(WidgetTester tester) async {
  tester.view.physicalSize = const Size(320, 640);
  tester.view.devicePixelRatio = 1;
  addTearDown(tester.view.resetPhysicalSize);
  addTearDown(tester.view.resetDevicePixelRatio);
}

Widget _app({required Widget child}) {
  return MaterialApp(
    locale: const Locale('es'),
    localizationsDelegates: AppLocalizations.localizationsDelegates,
    supportedLocales: AppLocalizations.supportedLocales,
    theme: AppTheme.build(null, Brightness.light),
    builder: (context, appChild) => MediaQuery(
      data: MediaQuery.of(context)
          .copyWith(textScaler: const TextScaler.linear(1.3)),
      child: appChild!,
    ),
    home: Scaffold(
      body: Padding(padding: const EdgeInsets.all(20), child: child),
    ),
  );
}

const _session = MemberSession(
  accessToken: 'token',
  member: MemberProfile(
    id: 'member-1',
    email: 'miembro.con.correo.muy.largo@example.com',
    displayName: 'Nombre de miembro suficientemente largo para dos líneas',
    roles: [MemberRole.member],
    appLocale: 'es',
    fellowshipGroupId: 'group-1',
    notificationSettings: MemberNotificationSettings.defaults,
  ),
);
