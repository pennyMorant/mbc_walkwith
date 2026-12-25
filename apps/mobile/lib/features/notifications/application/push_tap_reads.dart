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
import '../data/push_tap_read_queue.dart';

final pushTapReadsProvider = Provider<PushTapReads>((ref) {
  final reads = PushTapReads(
    currentSession: () => ref.read(currentMemberProvider.future),
    backend: () => ref.read(pushNotificationRepositoryProvider),
    queue: ref.watch(pushTapReadQueueProvider),
    reporter: ref.watch(appErrorReporterProvider),
  );
  ref.onDispose(reads.dispose);
  return reads;
});

/// Marks the backend inbox item of a tapped member push, or one tapped in
/// the inbox, read.
///
/// A member's push names that member's backend inbox item
/// (`backendInboxItemOfPush`). A tap on it, from the system tray or as shown
/// while the App was open (`NotificationOpener`), marks the item read
/// (`PATCH /member/notifications/:id/read`) when the push was sent to the
/// member signed in now. A guest's push names no item; another account's
/// push marks nothing.
///
/// It is best effort: the tap opens its screen whatever happens here, and a
/// failure in the App is reported once (`reportUnlessExpected`). A mark that
/// may pass later ([isTransientFailure]: no answer, a timeout, a server
/// failure) is kept on the device under the member's account
/// ([PushTapReadQueue], which outlives the App process) and sent again
/// before that member's next inbox sync ([sendQueued]), only with their
/// session, until one gets no answer again; a mark the backend refuses is dropped, and so is one older than
/// [PushTapReadQueue.maxAge].
///
/// The inbox shows each item the backend marked read as read at once
/// ([changes], [readAt]), also over an inbox read before the mark reached the
/// backend: an item read on the backend never becomes unread again.
class PushTapReads {
  PushTapReads({
    required Future<MemberSession?> Function() currentSession,
    required PushNotificationRepository Function() backend,
    required PushTapReadQueue queue,
    required AppErrorReporter reporter,
  }) : _currentSession = currentSession,
       _backend = backend,
       _queue = queue,
       _reporter = reporter;

  static const _reportContext =
      'marking a tapped notification read on the backend';

  final Future<MemberSession?> Function() _currentSession;
  final PushNotificationRepository Function() _backend;
  final PushTapReadQueue _queue;
  final AppErrorReporter _reporter;
  final _changes = StreamController<String>.broadcast();

  /// The member [readAt] holds marks for; marks for another member start
  /// it over.
  String? _accountKey;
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
      _showReadsOf(item.accountKey);
      await _send(session, item.itemId);
    } catch (error, stack) {
      _reporter.reportUnlessExpected(error, stack, context: _reportContext);
    }
  }

  /// Sends the marks kept for [session]'s member, before an inbox sync
  /// reads the inbox. Never throws: the sync goes on whatever happens.
  Future<void> sendQueued(MemberSession session) async {
    final accountKey = localAccountKeyFor(session.member.id);
    try {
      await _queue.dropExpired();
      final itemIds = _queue.itemIds(accountKey);
      if (itemIds.isEmpty) return;
      _showReadsOf(accountKey);
      for (final itemId in itemIds) {
        try {
          await _send(session, itemId);
        } catch (error, stack) {
          // Only a failure in the App is reported. A refused mark is dropped
          // and the next one sent; without an answer the rest would fail
          // too, each after its own timeout, so they wait for the next sync.
          _reporter.reportUnlessExpected(error, stack, context: _reportContext);
          if (isTransientFailure(error)) break;
        }
      }
    } catch (error, stack) {
      // The device storage failed: the marks stay for the next sync.
      _reporter.reportUnlessExpected(
        error,
        stack,
        context: 'sending queued notification read marks',
      );
    }
  }

  void _showReadsOf(String accountKey) {
    if (_accountKey != accountKey) {
      _accountKey = accountKey;
      _readAt.clear();
    }
  }

  Future<void> _send(MemberSession session, String itemId) async {
    final accountKey = localAccountKeyFor(session.member.id);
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
      if (isTransientFailure(error)) {
        await _queue.add(accountKey, itemId);
      } else {
        // Refused, or an answer the App cannot read: sending it again
        // cannot pass.
        await _queue.remove(accountKey, itemId);
      }
      rethrow;
    }
    await _queue.remove(accountKey, itemId);
  }

  void dispose() {
    unawaited(_changes.close());
  }
}
