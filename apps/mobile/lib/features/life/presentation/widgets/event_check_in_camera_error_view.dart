import 'package:flutter/material.dart';

import '../../../../l10n/app_localizations.dart';

/// Shown in place of the camera preview when the check-in camera cannot
/// start. Without camera access the member can open system settings; any
/// other failure offers a retry. Both offer a retry, since access granted in
/// settings takes effect when the camera starts again.
class EventCheckInCameraErrorView extends StatelessWidget {
  const EventCheckInCameraErrorView({
    super.key,
    required this.permissionDenied,
    required this.onRetry,
    required this.onOpenSettings,
  });

  final bool permissionDenied;
  final VoidCallback onRetry;
  final VoidCallback onOpenSettings;

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    final textTheme = Theme.of(context).textTheme;
    return ColoredBox(
      color: Theme.of(context).colorScheme.surface,
      child: Center(
        child: SingleChildScrollView(
          padding: const EdgeInsets.all(24),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              Icon(
                permissionDenied
                    ? Icons.no_photography_outlined
                    : Icons.videocam_off_outlined,
                size: 48,
              ),
              const SizedBox(height: 14),
              Text(
                permissionDenied
                    ? l10n.eventCheckInCameraPermissionTitle
                    : l10n.eventCheckInCameraErrorTitle,
                textAlign: TextAlign.center,
                style: textTheme.titleMedium?.copyWith(
                  fontWeight: FontWeight.w800,
                ),
              ),
              const SizedBox(height: 8),
              Text(
                permissionDenied
                    ? l10n.eventCheckInCameraPermissionBody
                    : l10n.eventCheckInCameraErrorBody,
                textAlign: TextAlign.center,
                style: textTheme.bodyMedium,
              ),
              const SizedBox(height: 18),
              if (permissionDenied) ...[
                FilledButton.icon(
                  onPressed: onOpenSettings,
                  icon: const Icon(Icons.settings_outlined),
                  label: Text(l10n.openSystemSettingsAction),
                ),
                TextButton(onPressed: onRetry, child: Text(l10n.retryAction)),
              ] else
                FilledButton.icon(
                  onPressed: onRetry,
                  icon: const Icon(Icons.refresh),
                  label: Text(l10n.retryAction),
                ),
            ],
          ),
        ),
      ),
    );
  }
}
