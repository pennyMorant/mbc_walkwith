import 'dart:math' as math;

import '../domain/push_notification_inbox_item.dart';

class NotificationInboxState {
  const NotificationInboxState({
    required this.items,
    required this.unreadCount,
    required this.isSyncing,
    required this.isRemote,
    this.readOnly = false,
    this.lastError,
  });

  factory NotificationInboxState.local(List<PushNotificationInboxItem> items) {
    return NotificationInboxState(
      items: items,
      unreadCount: items.where((item) => !item.isRead).length,
      isSyncing: false,
      isRemote: false,
    );
  }

  /// Shown until the member session resolves, so no account's inbox appears
  /// before the App knows who is using it, and for a member until the first
  /// backend sync returns. It is not remote: if that sync fails, the
  /// member's local pushes show instead.
  static const pending = NotificationInboxState(
    items: [],
    unreadCount: 0,
    isSyncing: true,
    isRemote: false,
  );

  /// A member's backend inbox after clearing it.
  static const remoteCleared = NotificationInboxState(
    items: [],
    unreadCount: 0,
    isSyncing: false,
    isRemote: true,
  );

  final List<PushNotificationInboxItem> items;
  final int unreadCount;
  final bool isSyncing;
  final bool isRemote;

  /// The member's pushes kept on this device, shown while the backend inbox
  /// cannot be read. A member's read and cleared state lives on the backend
  /// and these copies carry no backend ids, so nothing here can be marked
  /// read or cleared until a sync brings the backend inbox back; opening a
  /// notification still opens its screen.
  final bool readOnly;
  final Object? lastError;

  /// After a failed sync or mutation. A backend inbox already shown stays,
  /// with the error. Before the backend inbox was ever obtained, the
  /// account's local pushes ([localItems]) show with the error instead,
  /// [readOnly] for a [member].
  NotificationInboxState failedWith(
    Object error, {
    required List<PushNotificationInboxItem> Function() localItems,
    required bool member,
  }) {
    if (isRemote) {
      return copyWith(isSyncing: false, lastError: error);
    }
    return NotificationInboxState.local(localItems())
        .copyWith(readOnly: member, lastError: error);
  }

  /// The backend inbox with [updated] in place of the item with its id.
  NotificationInboxState withRemoteItem(PushNotificationInboxItem updated) {
    return _remote(
      items.map((item) => item.id == updated.id ? updated : item).toList(),
    );
  }

  /// The backend inbox with each item in [readAt] read at its time: items
  /// the backend marked read for a tapped push (`PushTapReads`), which an
  /// inbox read before that mark still shows unread. Anything else, a
  /// device copy included, stays as it is.
  NotificationInboxState withReadAt(Map<String, DateTime> readAt) {
    if (!isRemote || readAt.isEmpty) return this;
    var marked = 0;
    final next = <PushNotificationInboxItem>[];
    for (final item in items) {
      final at = readAt[item.id];
      if (at != null && !item.isRead) {
        next.add(item.copyWith(readAt: at));
        marked += 1;
      } else {
        next.add(item);
      }
    }
    if (marked == 0) return this;
    return copyWith(
      items: List.unmodifiable(next),
      unreadCount: math.max(0, unreadCount - marked),
    );
  }

  /// The backend inbox with every item read at [readAt].
  NotificationInboxState allReadRemotely(DateTime readAt) {
    return _remote(
      items
          .map((item) => item.isRead ? item : item.copyWith(readAt: readAt))
          .toList(),
    );
  }

  NotificationInboxState _remote(List<PushNotificationInboxItem> items) {
    return NotificationInboxState(
      items: List.unmodifiable(items),
      unreadCount: items.where((item) => !item.isRead).length,
      isSyncing: false,
      isRemote: true,
    );
  }

  NotificationInboxState copyWith({
    List<PushNotificationInboxItem>? items,
    int? unreadCount,
    bool? isSyncing,
    bool? isRemote,
    bool? readOnly,
    Object? lastError,
    bool clearError = false,
  }) {
    final nextItems = items ?? this.items;
    return NotificationInboxState(
      items: nextItems,
      unreadCount:
          unreadCount ?? nextItems.where((item) => !item.isRead).length,
      isSyncing: isSyncing ?? this.isSyncing,
      isRemote: isRemote ?? this.isRemote,
      readOnly: readOnly ?? this.readOnly,
      lastError: clearError ? null : lastError ?? this.lastError,
    );
  }
}
