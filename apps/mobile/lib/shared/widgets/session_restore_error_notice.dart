import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../l10n/app_localizations.dart';
import '../utils/session_retry.dart';

/// Says the stored sign-in could not be loaded, with a retry that restores
/// the session again, for forms that wait on the session to choose guest or
/// member input.
class SessionRestoreErrorNotice extends ConsumerWidget {
  const SessionRestoreErrorNotice({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l10n = AppLocalizations.of(context)!;
    final colorScheme = Theme.of(context).colorScheme;
    return Row(
      children: [
        Expanded(
          child: Text(
            l10n.memberSessionRestoreErrorBody,
            style: Theme.of(context).textTheme.bodyMedium
                ?.copyWith(color: colorScheme.error),
          ),
        ),
        TextButton(
          onPressed: () => restoreSessionAgainIfFailed(ref),
          child: Text(l10n.retryAction),
        ),
      ],
    );
  }
}
