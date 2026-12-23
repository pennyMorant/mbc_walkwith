import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../../core/identity/member_session_repository.dart';
import '../../../../shared/utils/session_retry.dart';
import '../../../../shared/widgets/app_loading_state.dart';
import 'life_error_view.dart';

/// The body of a member-only screen whose session restore failed.
///
/// Restoring again is the only retry: the screen's data waits on the same
/// session. The current member keeps the failed restore's error until the
/// new restore settles, so this shows loading while the session restores,
/// and a second tap never starts the restore over.
class LifeSessionRestoreErrorView extends ConsumerWidget {
  const LifeSessionRestoreErrorView({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final isRestoring = ref.watch(
      memberSessionProvider.select((session) => session.isLoading),
    );
    if (isRestoring) {
      return const AppLoadingState();
    }
    return LifeErrorView(onRetry: () => restoreSessionAgainIfFailed(ref));
  }
}
