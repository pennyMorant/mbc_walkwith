import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../l10n/app_localizations.dart';
import '../../../shared/utils/backend_message.dart';
import '../../../shared/utils/session_retry.dart';
import '../../../shared/widgets/secondary_app_bar.dart';
import '../application/notification_inbox_provider.dart';
import '../application/notification_opener.dart';
import '../domain/notification_type.dart';
import '../domain/push_notification_inbox_item.dart';
import 'widgets/notification_inbox_header.dart';
import 'widgets/notification_permission_switch.dart';

class NotificationCenterPage extends ConsumerWidget {
  const NotificationCenterPage({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l10n = AppLocalizations.of(context)!;
    final inboxState = ref.watch(notificationInboxProvider);
    final inboxItems = inboxState.items;
    final inboxNotifier = ref.read(notificationInboxProvider.notifier);
    final unreadCount = inboxState.unreadCount;
    final colorScheme = Theme.of(context).colorScheme;

    return Scaffold(
      appBar: SecondaryAppBar(title: l10n.notificationsPageTitle),
      body: ListView(
        padding: const EdgeInsets.fromLTRB(20, 0, 20, 24),
        children: [
          Card(
            child: Padding(
              padding: const EdgeInsets.fromLTRB(6, 10, 6, 6),
              child: Column(
                children: [
                  NotificationInboxHeader(
                    unreadCount: unreadCount,
                    isSyncing: inboxState.isSyncing,
                    canChangeItems:
                        inboxItems.isNotEmpty && !inboxState.readOnly,
                    onRefresh: () {
                      // The inbox waits for the member session; a failed
                      // restore is restored again, which rebuilds the inbox.
                      restoreSessionAgainIfFailed(ref);
                      unawaited(inboxNotifier.refresh());
                    },
                    onMarkAllRead: () => unawaited(inboxNotifier.markAllRead()),
                    onClear: () => unawaited(inboxNotifier.clear()),
                  ),
                  if (inboxState.lastError case final error?)
                    Padding(
                      padding: const EdgeInsets.fromLTRB(12, 2, 12, 8),
                      child: Row(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Icon(
                            Icons.error_outline,
                            size: 20,
                            color: colorScheme.error,
                          ),
                          const SizedBox(width: 8),
                          Expanded(
                            child: Text(
                              backendMessageOr(
                                error,
                                fallback: l10n.notificationInboxActionError,
                              ),
                              style: Theme.of(context).textTheme.bodySmall
                                  ?.copyWith(color: colorScheme.error),
                            ),
                          ),
                        ],
                      ),
                    ),
                  if (inboxItems.isEmpty)
                    ListTile(
                      leading: const CircleAvatar(
                        child: Icon(Icons.notifications_none),
                      ),
                      title: Text(l10n.notificationInboxEmptyTitle),
                      subtitle: Text(l10n.notificationInboxEmptyBody),
                    )
                  else
                    ...inboxItems.map(
                      (item) => _NotificationInboxTile(
                        item: item,
                        receivedAtLabel: _formatNotificationTime(
                          context,
                          item.receivedAt,
                        ),
                        onTap: inboxState.isSyncing
                            ? null
                            : () async {
                                // Read before the await: the inbox may close
                                // while the item is marked read.
                                final opener = ref.read(
                                  notificationOpenerProvider,
                                );
                                await inboxNotifier.markRead(item.id);
                                if (context.mounted) {
                                  opener.openNamed(item.targetRoute);
                                }
                              },
                      ),
                    ),
                ],
              ),
            ),
          ),
          const SizedBox(height: 16),
          // The same switch as the Mine settings.
          const Card(
            child: Padding(
              padding: EdgeInsets.fromLTRB(18, 8, 18, 8),
              child: NotificationPermissionSwitch(),
            ),
          ),
        ],
      ),
    );
  }
}

class _NotificationInboxTile extends StatelessWidget {
  const _NotificationInboxTile({
    required this.item,
    required this.receivedAtLabel,
    required this.onTap,
  });

  final PushNotificationInboxItem item;
  final String receivedAtLabel;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final colorScheme = theme.colorScheme;
    return ListTile(
      leading: CircleAvatar(
        backgroundColor: item.isRead
            ? colorScheme.surfaceContainerHighest
            : colorScheme.primaryContainer,
        foregroundColor: item.isRead
            ? colorScheme.onSurfaceVariant
            : colorScheme.onPrimaryContainer,
        child: Icon(_iconForNotificationType(item.type)),
      ),
      title: Row(
        children: [
          Expanded(
            child: Text(
              item.title,
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              style: theme.textTheme.titleSmall?.copyWith(
                fontWeight: item.isRead ? FontWeight.w600 : FontWeight.w800,
              ),
            ),
          ),
          const SizedBox(width: 8),
          Text(
            receivedAtLabel,
            style: theme.textTheme.labelSmall?.copyWith(
              color: colorScheme.onSurfaceVariant,
            ),
          ),
        ],
      ),
      subtitle: Text(item.body, maxLines: 2, overflow: TextOverflow.ellipsis),
      trailing: item.targetRoute == null
          ? null
          : Icon(Icons.chevron_right, color: colorScheme.onSurfaceVariant),
      onTap: onTap,
    );
  }
}

IconData _iconForNotificationType(NotificationType type) {
  return switch (type) {
    NotificationType.weeklyBulletinPublished => Icons.article_outlined,
    NotificationType.lifePostPublished => Icons.event_note_outlined,
    NotificationType.prayerUpdatePublished => Icons.favorite_outline,
    NotificationType.sermonPublished => Icons.menu_book_outlined,
  };
}

String _formatNotificationTime(BuildContext context, DateTime receivedAt) {
  final local = receivedAt.toLocal();
  final now = DateTime.now();
  final timeLabel = TimeOfDay.fromDateTime(local).format(context);
  if (local.year == now.year &&
      local.month == now.month &&
      local.day == now.day) {
    return timeLabel;
  }
  return '${local.month}/${local.day} $timeLabel';
}
