import 'package:flutter/material.dart';

import '../../../../l10n/app_localizations.dart';
import '../../../../shared/widgets/app_error_state.dart';

/// The backend says the post is gone or no longer visible to this member
/// (`lifePostByIdProvider` is null), so loading it again cannot help: the
/// member goes back instead of retrying.
class LifePostUnavailableView extends StatelessWidget {
  const LifePostUnavailableView({super.key, required this.onBack});

  final VoidCallback onBack;

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    return AppErrorState(
      icon: Icons.visibility_off_outlined,
      title: l10n.lifePostUnavailableTitle,
      body: l10n.lifePostUnavailableBody,
      retryLabel: l10n.backAction,
      retryIcon: Icons.arrow_back,
      onRetry: onBack,
    );
  }
}
