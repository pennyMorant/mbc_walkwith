import 'dart:async';

import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/diagnostics/app_error_reporter.dart';
import '../../../core/diagnostics/unexpected_error_reporting.dart';
import '../../../core/identity/current_member.dart';
import '../../../core/identity/local_account_key.dart';
import '../../../core/identity/member_session_repository.dart';
import '../data/push_notification_inbox_repository.dart';
import '../data/push_notification_repository.dart';
import '../domain/push_notification_inbox_item.dart';
import 'notification_inbox_state.dart';

export 'notification_inbox_state.dart';

final notificationInboxProvider =
    NotifierProvider<NotificationInboxNotifier, NotificationInboxState>(
      NotificationInboxNotifier.new,
    );

/// Guests read the pushes this device received while registered as a guest;
/// members read the backend inbox. Each push the device records reloads
/// whichever inbox is showing.
class NotificationInboxNotifier extends Notifier<NotificationInboxState> {
  static final _guestAccountKey = localAccountKeyFor(null);

  int _sessionSerial = 0;

  /// The account the inbox shows; null until the member session resolves.
  String? _accountKey;

  /// A push arrived during a sync, so refresh once that sync settles.
  bool _refreshQueued = false;

  /// Read in [build], so no failure after an await reads `ref`.
  late AppErrorReporter _reporter;

  PushNotificationInboxRepository get _localRepository =>
      ref.read(pushNotificationInboxRepositoryProvider);

  PushNotificationRepository get _remoteRepository =>
      ref.read(pushNotificationRepositoryProvider);

  @override
  NotificationInboxState build() {
    // Each build serves one account: syncs an earlier build started no longer
    // apply, even while the next account is still loading.
    _sessionSerial += 1;
    _accountKey = null;
    _refreshQueued = false;
    _reporter = ref.read(appErrorReporterProvider);
    final recorded = ref
        .watch(pushNotificationInboxRepositoryProvider)
        .recorded
        .listen(_onPushRecorded);
    ref.onDispose(recorded.cancel);
    listenSelf((_, next) {
      if (_refreshQueued && !next.isSyncing) {
        _refreshQueued = false;
        scheduleMicrotask(_refreshWhenIdle);
      }
    });
    // Watched, not listened: Riverpod pauses the inbox while no screen shows
    // it, and a paused listener would leave the previous account's inbox in
    // state until it fires again. A watch rebuilds before anyone reads it.
    // currentMemberProvider changes only with the credentials, so profile
    // edits and the startup profile check do not resync the inbox.
    _onSessionChanged(ref.watch(currentMemberProvider));
    return NotificationInboxState.pending;
  }

  Future<void> refresh() async {
    if (state.isSyncing) {
      return;
    }
    state = state.copyWith(isSyncing: true, clearError: true);
    final sessionSerial = _sessionSerial;
    try {
      final session = await _currentSession();
      if (!_isCurrentSession(sessionSerial)) return;
      if (session == null) {
        state = NotificationInboxState.local(_localItems());
        return;
      }
      await _syncRemote(session, sessionSerial);
    } catch (error, stack) {
      _fail(sessionSerial, error, stack, 'syncing the notification inbox');
    }
  }

  Future<void> markRead(String itemId) async {
    if (state.isSyncing) {
      return;
    }
    state = state.copyWith(isSyncing: true, clearError: true);
    final sessionSerial = _sessionSerial;
    try {
      final session = await _currentSession();
      if (!_isCurrentSession(sessionSerial)) return;
      if (session == null || !state.isRemote) {
        await _localRepository.markRead(
          itemId,
          accountKey: localAccountKeyFor(session?.member.id),
        );
        if (!_isCurrentSession(sessionSerial)) return;
        state = NotificationInboxState.local(_localItems());
        return;
      }
      final updated = await _remoteRepository.markInboxItemRead(
        session: session,
        notificationId: itemId,
      );
      if (!_isCurrentSession(sessionSerial)) return;
      if (updated == null) {
        await _syncRemote(session, sessionSerial);
        return;
      }
      state = state.copyWith(
        items: state.items
            .map((item) => item.id == updated.id ? updated : item)
            .toList(growable: false),
        isSyncing: false,
        isRemote: true,
        clearError: true,
      );
    } catch (error, stack) {
      _fail(sessionSerial, error, stack, 'marking a notification read');
    }
  }

  Future<void> markAllRead() async {
    if (state.isSyncing) {
      return;
    }
    state = state.copyWith(isSyncing: true, clearError: true);
    final sessionSerial = _sessionSerial;
    try {
      final session = await _currentSession();
      if (!_isCurrentSession(sessionSerial)) return;
      if (session == null || !state.isRemote) {
        await _localRepository.markAllRead(
          accountKey: localAccountKeyFor(session?.member.id),
        );
        if (!_isCurrentSession(sessionSerial)) return;
        state = NotificationInboxState.local(_localItems());
        return;
      }
      await _remoteRepository.markAllInboxRead(session: session);
      if (!_isCurrentSession(sessionSerial)) return;
      final now = DateTime.now().toUtc();
      state = state.copyWith(
        items: state.items
            .map((item) => item.isRead ? item : item.copyWith(readAt: now))
            .toList(growable: false),
        unreadCount: 0,
        isSyncing: false,
        isRemote: true,
        clearError: true,
      );
    } catch (error, stack) {
      _fail(sessionSerial, error, stack, 'marking all notifications read');
    }
  }

  Future<void> clear() async {
    if (state.isSyncing) return;
    state = state.copyWith(isSyncing: true, clearError: true);
    final sessionSerial = _sessionSerial;
    try {
      final session = await _currentSession();
      if (!_isCurrentSession(sessionSerial)) return;
      if (session == null) {
        await _localRepository.clear(accountKey: _guestAccountKey);
        if (!_isCurrentSession(sessionSerial)) return;
        state = NotificationInboxState.local(_localItems());
        return;
      }
      await _remoteRepository.archiveAllInbox(session: session);
      if (!_isCurrentSession(sessionSerial)) return;
      try {
        await _localRepository.clear(
          accountKey: localAccountKeyFor(session.member.id),
        );
      } catch (error, stack) {
        // The backend archive stands for members; a local leftover is reported.
        _reporter.report(error, stack, context: 'clearing local pushes');
      }
      state = const NotificationInboxState(
        items: [],
        unreadCount: 0,
        isSyncing: false,
        isRemote: true,
      );
    } catch (error, stack) {
      _fail(sessionSerial, error, stack, 'clearing the notification inbox');
    }
  }

  void _onSessionChanged(AsyncValue<MemberSession?> next) {
    // An account change shows the pending inbox until the new account
    // resolves.
    if (next.isLoading) return;
    final sessionSerial = _sessionSerial;
    final session = next.value;
    final accountKey = next.hasValue
        ? localAccountKeyFor(session?.member.id)
        : null;
    _accountKey = accountKey;
    if (accountKey != null) _dropOtherMembersPushes(accountKey);
    unawaited(
      Future<void>.microtask(() async {
        if (!ref.mounted || !_isCurrentSession(sessionSerial)) return;
        if (accountKey == null) {
          state = NotificationInboxState.pending.copyWith(
            isSyncing: false,
            lastError: next.error,
          );
        } else if (session == null) {
          state = NotificationInboxState.local(_localItems());
        } else {
          // Not remote until the backend inbox arrives, so a failed first
          // sync falls back to the member's local pushes.
          state = NotificationInboxState.pending;
          await _syncRemote(session, sessionSerial);
        }
      }),
    );
  }

  void _onPushRecorded(RecordedPushNotification recorded) {
    // While no screen shows the inbox, a session change may only mark it for
    // rebuild. Reading state rebuilds it, so [_accountKey] is never the
    // previous account's; while the new one loads it is null and a late
    // push for another member waits for the next resolve, which drops it.
    state;
    final accountKey = _accountKey;
    if (accountKey == null) return;
    if ({accountKey, _guestAccountKey}.contains(recorded.accountKey)) {
      _refreshWhenIdle();
    } else {
      // A member's push that arrived after their session ended, before this
      // device registered again.
      _dropOtherMembersPushes(accountKey);
    }
  }

  /// Covers pushes kept before this App start and pushes that arrive for a
  /// member after their session ended; the push controller drops them when
  /// the account changes.
  void _dropOtherMembersPushes(String accountKey) {
    unawaited(_localRepository.dropOtherMembersPushes(accountKey));
  }

  void _refreshWhenIdle() {
    if (!ref.mounted) return;
    if (state.isSyncing) {
      _refreshQueued = true;
      return;
    }
    unawaited(refresh());
  }

  Future<MemberSession?> _currentSession() =>
      ref.read(currentMemberProvider.future);

  /// The pushes kept for the account the inbox shows.
  List<PushNotificationInboxItem> _localItems() {
    final accountKey = _accountKey;
    if (accountKey == null) return const [];
    return _localRepository.listItems(accountKey: accountKey);
  }

  Future<void> _syncRemote(MemberSession session, int sessionSerial) async {
    if (!_isCurrentSession(sessionSerial)) return;
    state = state.copyWith(isSyncing: true, clearError: true);
    try {
      final result = await _remoteRepository.listInbox(session: session);
      if (!_isCurrentSession(sessionSerial)) return;
      state = NotificationInboxState(
        items: result.items,
        unreadCount: result.unreadCount,
        isSyncing: false,
        isRemote: true,
      );
    } catch (error, stack) {
      _fail(sessionSerial, error, stack, 'syncing the notification inbox');
    }
  }

  bool _isCurrentSession(int sessionSerial) => sessionSerial == _sessionSerial;

  /// Reports [error], failing [what], unless it is expected, and shows it
  /// while [sessionSerial] is still the account the inbox shows.
  void _fail(int sessionSerial, Object error, StackTrace stack, String what) {
    _reporter.reportUnlessExpected(error, stack, context: what);
    if (!_isCurrentSession(sessionSerial)) return;
    state = state.failedWith(error, localItems: _localItems);
  }
}
