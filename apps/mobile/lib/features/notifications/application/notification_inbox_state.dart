import '../data/push_notification_inbox_item.dart';

class NotificationInboxState {
  const NotificationInboxState({
    required this.items,
    required this.unreadCount,
    required this.isSyncing,
    required this.isRemote,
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
  /// before the App knows who is using it.
  static const pending = NotificationInboxState(
    items: [],
    unreadCount: 0,
    isSyncing: true,
    isRemote: false,
  );

  /// A member inbox before the first backend sync returns.
  static const remoteSyncing = NotificationInboxState(
    items: [],
    unreadCount: 0,
    isSyncing: true,
    isRemote: true,
  );

  final List<PushNotificationInboxItem> items;
  final int unreadCount;
  final bool isSyncing;
  final bool isRemote;
  final Object? lastError;

  /// After a failed sync or mutation. A backend inbox already shown stays,
  /// with the error. Before the backend inbox was ever obtained, the
  /// account's local pushes ([localItems]) show with the error instead.
  NotificationInboxState failedWith(
    Object error, {
    required List<PushNotificationInboxItem> Function() localItems,
  }) {
    if (isRemote) {
      return copyWith(isSyncing: false, lastError: error);
    }
    return NotificationInboxState.local(localItems())
        .copyWith(lastError: error);
  }

  NotificationInboxState copyWith({
    List<PushNotificationInboxItem>? items,
    int? unreadCount,
    bool? isSyncing,
    bool? isRemote,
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
      lastError: clearError ? null : lastError ?? this.lastError,
    );
  }
}
