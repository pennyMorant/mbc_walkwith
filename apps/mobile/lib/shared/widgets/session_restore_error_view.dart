import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/identity/member_session_repository.dart';
import '../../l10n/app_localizations.dart';
import '../utils/session_retry.dart';
import 'app_error_state.dart';
import 'app_loading_state.dart';

/// The body of a member-only screen or card whose stored sign-in could not be
/// restored.
///
/// Restoring again is the only retry: what the screen shows waits on the same
/// session. The session keeps the failed restore's error until the new
/// restore settles, so this shows [restoring] while the session restores, and
/// a second tap never starts the restore over.
class SessionRestoreErrorView extends ConsumerWidget {
  const SessionRestoreErrorView({
    super.key,
    this.restoring = const AppLoadingState(),
  });

  /// Shown while the session restores.
  final Widget restoring;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final isRestoring = ref.watch(
      memberSessionProvider.select((session) => session.isLoading),
    );
    if (isRestoring) {
      return restoring;
    }
    final l10n = AppLocalizations.of(context)!;
    return AppErrorState(
      title: l10n.memberSessionRestoreErrorTitle,
      body: l10n.memberSessionRestoreErrorBody,
      retryLabel: l10n.retryAction,
      onRetry: () => restoreSessionAgainIfFailed(ref),
    );
  }
}
