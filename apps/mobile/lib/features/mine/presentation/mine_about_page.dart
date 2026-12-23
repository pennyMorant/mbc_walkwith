import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../app/app_routes.dart';
import '../../../core/config/app_version.dart';
import '../../../core/platform/external_link_service.dart';
import '../../../core/settings/app_settings.dart';
import '../../../core/settings/app_settings_repository.dart';
import '../../../l10n/app_localizations.dart';
import '../../../shared/widgets/secondary_app_bar.dart';
import 'widgets/about_church_card.dart';

class MineAboutPage extends ConsumerWidget {
  const MineAboutPage({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l10n = AppLocalizations.of(context)!;
    final settings = ref
        .watch(appSettingsProvider)
        .maybeWhen(
          data: (settings) => settings,
          orElse: () => AppSettings.unavailable,
        );

    return Scaffold(
      appBar: SecondaryAppBar(
        title: l10n.aboutTitle,
        onBack: () => _goBack(context),
      ),
      body: ListView(
        padding: const EdgeInsets.fromLTRB(20, 4, 20, 28),
        children: [
          AboutChurchCard(
            settings: settings,
            appVersion: AppVersion.display,
            onOpenUrl: (url) {
              unawaited(
                ref.read(externalLinkServiceProvider).openExternalUrl(url),
              );
            },
            onOpenUri: (uri) {
              unawaited(
                ref.read(externalLinkServiceProvider).openExternalUri(uri),
              );
            },
          ),
        ],
      ),
    );
  }

  void _goBack(BuildContext context) {
    if (context.canPop()) {
      context.pop();
      return;
    }
    context.goNamed(AppRouteNames.mine);
  }
}
