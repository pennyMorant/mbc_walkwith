import 'package:flutter/material.dart';

import '../../l10n/app_localizations.dart';
import 'app_button.dart';
import 'app_loading_state.dart';

/// The end of a list that has further pages: loads the next one, shows that
/// it is loading, and offers a retry after a failure.
class LoadMoreButton extends StatelessWidget {
  const LoadMoreButton({
    super.key,
    required this.isLoading,
    required this.failed,
    required this.onPressed,
  });

  final bool isLoading;
  final bool failed;
  final VoidCallback onPressed;

  @override
  Widget build(BuildContext context) {
    if (isLoading) {
      return const AppLoadingState();
    }
    final l10n = AppLocalizations.of(context)!;
    return AppButton(
      label: failed ? l10n.retryAction : l10n.loadMoreAction,
      icon: failed ? Icons.refresh_rounded : Icons.expand_more_rounded,
      expanded: true,
      onPressed: onPressed,
    );
  }
}
