import 'package:flutter/material.dart';

import '../../l10n/app_localizations.dart';
import 'app_error_state.dart';

/// The screen body when its content (a Life post, an event registration
/// list, a course, group or serving schedule) failed to load: copy that
/// names no screen, so it fits each one, with a retry.
class ContentLoadErrorView extends StatelessWidget {
  const ContentLoadErrorView({super.key, required this.onRetry});

  final VoidCallback onRetry;

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    return AppErrorState(
      title: l10n.contentLoadErrorTitle,
      body: l10n.contentLoadErrorBody,
      retryLabel: l10n.retryAction,
      onRetry: onRetry,
    );
  }
}
