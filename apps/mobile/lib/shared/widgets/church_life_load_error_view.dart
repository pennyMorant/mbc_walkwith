import 'package:flutter/material.dart';

import '../../l10n/app_localizations.dart';
import 'app_error_state.dart';

/// The screen body when church life content (a Life post, an event
/// registration list, a course, group or serving schedule) failed to load:
/// the shared church life load error copy with a retry.
class ChurchLifeLoadErrorView extends StatelessWidget {
  const ChurchLifeLoadErrorView({super.key, required this.onRetry});

  final VoidCallback onRetry;

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    return AppErrorState(
      title: l10n.lifeLoadErrorTitle,
      body: l10n.lifeLoadErrorBody,
      retryLabel: l10n.retryAction,
      onRetry: onRetry,
    );
  }
}
