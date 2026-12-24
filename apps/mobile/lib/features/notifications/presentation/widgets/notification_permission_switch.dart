import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../../l10n/app_localizations.dart';
import '../../../../shared/utils/backend_message.dart';
import '../../application/notification_permission_controller.dart';
import '../../application/push_notifications_controller.dart';

/// The notification switch of the Mine settings and the notification
/// center: on while the system shows this App's notifications. Turning it on
/// is the reading plan reminder card's action; turning it off opens the
/// system settings, the only place that can.
class NotificationPermissionSwitch extends ConsumerWidget {
  const NotificationPermissionSwitch({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l10n = AppLocalizations.of(context)!;
    final theme = Theme.of(context);
    final permission = ref.watch(notificationPermissionProvider);
    final pushError = ref.watch(
      pushNotificationsControllerProvider.select((push) => push.lastError),
    );
    final error = permission.lastError ?? pushError;
    final allowed = permission.allowsNotifications;
    final subtitle = !permission.supported
        ? l10n.notificationDeviceUnavailableBody
        : allowed
        ? l10n.notificationPermissionEnabledBody
        : l10n.notificationPermissionDisabledBody;

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        SwitchListTile.adaptive(
          contentPadding: EdgeInsets.zero,
          secondary: const Icon(Icons.notifications_active_outlined),
          title: Text(l10n.notificationPermissionTitle),
          subtitle: Text(subtitle),
          value: allowed,
          onChanged: permission.supported && !permission.isAsking
              ? (turnOn) {
                  final controller = ref.read(
                    notificationPermissionProvider.notifier,
                  );
                  unawaited(
                    turnOn ? controller.allow() : controller.openSettings(),
                  );
                }
              : null,
        ),
        if (error != null)
          Padding(
            padding: const EdgeInsets.only(left: 56, right: 16, bottom: 8),
            child: Text(
              backendMessageOr(
                error,
                fallback: l10n.notificationPermissionActionError,
              ),
              style: theme.textTheme.bodySmall?.copyWith(
                color: theme.colorScheme.error,
                fontWeight: FontWeight.w700,
              ),
            ),
          ),
      ],
    );
  }
}
