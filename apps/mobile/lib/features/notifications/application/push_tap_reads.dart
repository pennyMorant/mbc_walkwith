import 'dart:async';

import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/diagnostics/app_error_reporter.dart';
import '../../../core/diagnostics/unexpected_error_reporting.dart';
import '../../../core/identity/current_member.dart';
import '../../../core/identity/local_account_key.dart';
import '../../../core/identity/member_session_repository.dart';
import '../../../core/providers/provider_retry.dart';
import '../data/push_backend_inbox_item.dart';
import '../data/push_notification_repository.dart';

final pushTapReadsProvider = Provider<PushTapReads>((ref) {
  final reads = PushTapReads(
    currentSession: () => ref.read(currentMemberProvider.future),
    backend: () => ref.read(pushNotificationRepositoryProvider),
    reporter: ref.watch(appErrorReporterProvider),
  );
  ref.onDispose(reads.dispose);
  return reads;
});

/// Marks the backend inbox item of a tapped member push read.
///
/// A member's push names that member's backend inbox item
/// (`backendInboxItemOfPush`). A tap on it, from the system tray or as shown
/// while the App was open (`NotificationOpener`), marks the item read
/// (`PATCH /member/notifications/:id/read`) when the push was sent to the
/// member signed in now. A guest's push names no item; another account's
/// push marks nothing.
///
/// It is best effort: the tap opens its screen whatever happens here, and a
/// failure is reported once (`reportUnlessExpected`). A mark that may pass
/// later ([isTransientFailure]: no answer, a timeout, a server failure) stays
/// queued in memory and is sent again before that member's next inbox sync
/// ([sendQueued]); any other failure drops it. The queue does not outlive
/// the App process.
///
/// The inbox shows each item the backend marked read as read at once
/// ([changes], [readAt]), also over an inbox read before the mark reached the
/// backend: an item read on the backend never becomes unread again.
class PushTapReads {
  PushTapReads({
    required Future<MemberSession?> Function() currentSession,
    required PushNotificationRepository Function() backend,
    required AppErrorReporter reporter,
  }) : _currentSession = currentSession,
       _backend = backend,
       _reporter = reporter;

  final Future<MemberSession?> Function() _currentSession;
  final PushNotificationRepository Function() _backend;
  final AppErrorReporter _reporter;
  final _changes = StreamController<String>.broadcast();

  /// The member the marks below are for; a tap for another member starts
  /// over.
  String? _accountKey;
  final _queued = <String>{};
  final _readAt = <String, DateTime>{};

  /// The member's account key, each time the backend marked one of their
  /// items read.
  Stream<String> get changes => _changes.stream;

  /// When the backend marked each tapped item of [accountKey] read.
  Map<String, DateTime> readAt(String accountKey) =>
      accountKey == _accountKey ? Map.unmodifiable(_readAt) : const {};

  /// Marks [item] read on the backend when its push was sent to the member
  /// using the App, once the session is restored. Never throws.
  Future<void> markTapped(BackendInboxItemRef item) async {
    try {
      final session = await _currentSession();
      if (session == null ||
          localAccountKeyFor(session.member.id) != item.accountKey) {
        return;
      }
      if (_accountKey != item.accountKey) {
        _accountKey = item.accountKey;
        _queued.clear();
        _readAt.clear();
      }
      await _send(session, item.itemId);
    } catch (error, stack) {
      _reporter.reportUnlessExpected(
        error,
        stack,
        context: 'marking a tapped notification read on the backend',
      );
    }
  }

  /// Sends the marks a failed request left for [session]'s member, before
  /// an inbox sync reads the inbox. Each failure was reported at its tap, so
  /// a failure here is not reported again.
  Future<void> sendQueued(MemberSession session) async {
    if (localAccountKeyFor(session.member.id) != _accountKey) return;
    for (final itemId in [..._queued]) {
      try {
        await _send(session, itemId);
      } catch (_) {
        // Queued again when it may still pass.
      }
    }
  }

  Future<void> _send(MemberSession session, String itemId) async {
    final accountKey = localAccountKeyFor(session.member.id);
    _queued.remove(itemId);
    try {
      final updated = await _backend().markInboxItemRead(
        session: session,
        notificationId: itemId,
      );
      if (updated?.readAt case final readAt? when accountKey == _accountKey) {
        _readAt[itemId] = readAt;
        if (!_changes.isClosed) _changes.add(accountKey);
      }
    } catch (error) {
      if (isTransientFailure(error) && accountKey == _accountKey) {
        _queued.add(itemId);
      }
      rethrow;
    }
  }

  void dispose() {
    unawaited(_changes.close());
  }
}
