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
import 'notification_inbox_account.dart';
import 'notification_inbox_state.dart';
import 'push_tap_reads.dart';

export 'notification_inbox_state.dart';

final notificationInboxProvider =
    NotifierProvider<NotificationInboxNotifier, NotificationInboxState>(
      NotificationInboxNotifier.new,
    );

/// Guests read the pushes this device received while registered as a guest;
/// members read the backend inbox. Each push the device records reloads
/// whichever inbox is showing; a tapped push updates the copies shown, the
/// device's and a member's backend item ([PushTapReads]), without a sync.
class NotificationInboxNotifier extends Notifier<NotificationInboxState> {
  static final _guestAccountKey = NotificationInboxAccount.guestKey;

  final _account = NotificationInboxAccount();

  /// A push arrived during a sync, so refresh once that sync settles.
  bool _refreshQueued = false;

  /// Read in [build], so no failure after an await reads `ref`.
  late AppErrorReporter _reporter;
  late PushTapReads _tapReads;

  PushNotificationInboxRepository get _localRepository =>
      ref.read(pushNotificationInboxRepositoryProvider);

  PushNotificationRepository get _remoteRepository =>
      ref.read(pushNotificationRepositoryProvider);

  @override
  NotificationInboxState build() {
    _account.open();
    _refreshQueued = false;
    _reporter = ref.read(appErrorReporterProvider);
    final pushes = ref.watch(pushNotificationInboxRepositoryProvider);
    ref.onDispose(pushes.changes.listen(_onPushesChanged).cancel);
    _tapReads = ref.watch(pushTapReadsProvider);
    ref.onDispose(_tapReads.changes.listen(_onTapRead).cancel);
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
    final scope = _account.scope;
    try {
      final session = await _currentSession();
      if (!_account.isCurrent(scope)) return;
      if (session == null) {
        state = NotificationInboxState.local(_localItems());
        return;
      }
      await _syncRemote(session, scope);
    } catch (error, stack) {
      _fail(scope, error, stack, 'syncing the notification inbox');
    }
  }

  /// Marks an [item] the inbox shows read, in the background: opening it
  /// never waits for this, and a failure is reported, not shown. The inbox
  /// shows the item read once the backend, or the device for a guest, has it.
  void markRead(PushNotificationInboxItem item) {
    final accountKey = _account.key;
    if (accountKey == null || item.isRead || state.readOnly) return;
    if (state.isRemote) {
      unawaited(
        _tapReads.markTapped((accountKey: accountKey, itemId: item.id)),
      );
      return;
    }
    _reporter.reportFailureOf(
      _localRepository.markRead(item.id, accountKey: accountKey),
      context: 'marking a notification read',
    );
  }

  Future<void> markAllRead() {
    return _mutate(
      'marking all notifications read',
      guest: () => _localRepository.markAllRead(accountKey: _guestAccountKey),
      member: (session, scope) async {
        await _remoteRepository.markAllInboxRead(session: session);
        if (!_account.isCurrent(scope)) return;
        state = state.allReadRemotely(DateTime.now().toUtc());
      },
    );
  }

  Future<void> clear() {
    return _mutate(
      'clearing the notification inbox',
      guest: () => _localRepository.clear(accountKey: _guestAccountKey),
      member: (session, scope) async {
        await _remoteRepository.archiveAllInbox(session: session);
        if (!_account.isCurrent(scope)) return;
        try {
          await _localRepository.clear(
            accountKey: localAccountKeyFor(session.member.id),
          );
        } catch (error, stack) {
          // The backend archive stands for members; a local leftover is
          // reported.
          _reporter.report(error, stack, context: 'clearing local pushes');
        }
        state = NotificationInboxState.remoteCleared;
      },
    );
  }

  /// One mutation at a time, on the inbox of the account it shows: a
  /// guest's pushes on this device, or a member's backend inbox. A member's
  /// device fallback is [NotificationInboxState.readOnly], so nothing runs
  /// while it shows.
  Future<void> _mutate(
    String what, {
    required Future<void> Function() guest,
    required Future<void> Function(MemberSession session, int scope) member,
  }) async {
    if (state.isSyncing || state.readOnly) {
      return;
    }
    state = state.copyWith(isSyncing: true, clearError: true);
    final scope = _account.scope;
    try {
      final session = await _currentSession();
      // A session that changed since rebuilds the inbox for the new account.
      if (!_account.isCurrent(scope) || !_account.shows(session)) {
        return;
      }
      if (session == null) {
        await guest();
        if (!_account.isCurrent(scope)) return;
        state = NotificationInboxState.local(_localItems());
        return;
      }
      await member(session, scope);
    } catch (error, stack) {
      _fail(scope, error, stack, what);
    }
  }

  void _onSessionChanged(AsyncValue<MemberSession?> next) {
    // An account change shows the pending inbox until the new account
    // resolves.
    if (next.isLoading) return;
    final scope = _account.scope;
    final session = next.value;
    final accountKey = next.hasValue
        ? localAccountKeyFor(session?.member.id)
        : null;
    _account.settle(accountKey);
    if (accountKey != null) _dropOtherMembersPushes(accountKey);
    unawaited(
      Future<void>.microtask(() async {
        if (!ref.mounted || !_account.isCurrent(scope)) return;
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
          await _syncRemote(session, scope);
        }
      }),
    );
  }

  void _onPushesChanged(PushInboxChange change) {
    // While no screen shows the inbox, a session change may only mark it for
    // rebuild. Reading state rebuilds it, so the account is never the
    // previous one; while the new one loads it is unknown and a late push
    // for another member waits for the next resolve, which drops it.
    state;
    final accountKey = _account.key;
    if (accountKey == null) return;
    switch (change) {
      case PushInboxReceived() when _account.keeps(change.accountKey):
        _refreshWhenIdle();
      case PushInboxReceived():
        // A member's push that arrived after their session ended, before
        // this device registered again.
        _dropOtherMembersPushes(accountKey);
      case PushInboxUpdated():
        // No push arrived, so the backend inbox is not synced again: a tap
        // marks the device copy read here and the backend item through
        // [_onTapRead]. Device copies shown (a guest's, a member's read-only
        // fallback) show as they are now; a sync or mutation under way reads
        // them as it ends.
        if (change.accountKey == accountKey &&
            !state.isRemote &&
            !state.isSyncing) {
          state = NotificationInboxState.local(_localItems())
              .copyWith(readOnly: state.readOnly, lastError: state.lastError);
        }
    }
  }

  /// The backend marked a tapped push's item of [accountKey] read.
  void _onTapRead(String accountKey) {
    if (accountKey == _account.key) {
      state = state.withReadAt(_tapReads.readAt(accountKey));
    }
  }

  /// Covers pushes kept before this App start and pushes that arrive for a
  /// member after their session ended; the push controller drops them when
  /// the account changes.
  void _dropOtherMembersPushes(String accountKey) {
    _reporter.reportFailureOf(
      _localRepository.dropOtherMembersPushes(accountKey),
      context: "dropping other members' pushes",
    );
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
    final accountKey = _account.key;
    if (accountKey == null) return const [];
    return _localRepository.listItems(accountKey: accountKey);
  }

  Future<void> _syncRemote(MemberSession session, int scope) async {
    if (!_account.isCurrent(scope)) return;
    state = state.copyWith(isSyncing: true, clearError: true);
    try {
      // A tap's mark that failed reaches the backend before the inbox is read.
      await _tapReads.sendQueued(session);
      final result = await _remoteRepository.listInbox(session: session);
      if (!_account.isCurrent(scope)) return;
      state = NotificationInboxState(
        items: result.items,
        unreadCount: result.unreadCount,
        isSyncing: false,
        isRemote: true,
      ).withReadAt(_tapReads.readAt(localAccountKeyFor(session.member.id)));
    } catch (error, stack) {
      _fail(scope, error, stack, 'syncing the notification inbox');
    }
  }

  /// Reports [error], failing [what], unless it is expected, and shows it
  /// while [scope] is still the account the inbox shows.
  void _fail(int scope, Object error, StackTrace stack, String what) {
    _reporter.reportUnlessExpected(error, stack, context: what);
    if (!_account.isCurrent(scope)) return;
    state = state.failedWith(
      error,
      localItems: _localItems,
      member: _account.isMember,
    );
  }
}
