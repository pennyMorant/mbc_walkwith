import 'package:flutter/material.dart';

import '../../../../l10n/app_localizations.dart';
import '../../../../shared/widgets/app_chip.dart';
import '../../domain/care_request.dart';

class CareRequestCard extends StatelessWidget {
  const CareRequestCard({super.key, required this.request});

  final CareRequest request;

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    final theme = Theme.of(context);
    final colorScheme = theme.colorScheme;
    final (statusBg, statusFg) = _statusColors(colorScheme, request.status);

    return Card(
      child: Padding(
        padding: const EdgeInsets.all(18),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Expanded(
                  child: Text(
                    request.title,
                    style: theme.textTheme.titleMedium?.copyWith(
                      fontWeight: FontWeight.w800,
                    ),
                  ),
                ),
                const SizedBox(width: 8),
                AppChip(
                  label: _statusLabel(l10n, request.status),
                  selected: true,
                  selectedBackgroundColor: statusBg,
                  selectedForegroundColor: statusFg,
                ),
              ],
            ),
            const SizedBox(height: 8),
            Text(
              request.body,
              maxLines: 3,
              overflow: TextOverflow.ellipsis,
              style: theme.textTheme.bodyMedium?.copyWith(
                color: colorScheme.onSurfaceVariant,
                height: 1.45,
              ),
            ),
            const SizedBox(height: 14),
            Wrap(
              spacing: 8,
              runSpacing: 8,
              children: [
                AppChip(
                  label: _privacyLabel(l10n, request.privacyLevel),
                  icon: _privacyIcon(request.privacyLevel),
                ),
                if (request.assigneeName.isNotEmpty)
                  AppChip(
                    label: request.assigneeName,
                    icon: Icons.person_outline,
                  ),
                if (request.nextFollowUpAt != null)
                  AppChip(
                    label: _followUpLabel(context, request),
                    icon: Icons.event_outlined,
                    selected: true,
                    selectedBackgroundColor: colorScheme.tertiaryContainer,
                    selectedForegroundColor: colorScheme.onTertiaryContainer,
                  ),
              ],
            ),
          ],
        ),
      ),
    );
  }
}

(Color, Color) _statusColors(ColorScheme colorScheme, String status) {
  return switch (status) {
    'submitted' => (
      colorScheme.tertiaryContainer,
      colorScheme.onTertiaryContainer,
    ),
    'assigned' || 'in_progress' => (
      colorScheme.primaryContainer,
      colorScheme.onPrimaryContainer,
    ),
    'resolved' => (
      colorScheme.secondaryContainer,
      colorScheme.onSecondaryContainer,
    ),
    _ => (colorScheme.surfaceContainerHighest, colorScheme.onSurfaceVariant),
  };
}

String _statusLabel(AppLocalizations l10n, String status) {
  return switch (status) {
    'submitted' => l10n.careStatusSubmitted,
    'assigned' => l10n.careStatusAssigned,
    'in_progress' => l10n.careStatusInProgress,
    'resolved' => l10n.careStatusResolved,
    'archived' => l10n.careStatusArchived,
    _ => l10n.commonStatusUnknownLabel,
  };
}

IconData _privacyIcon(String privacyLevel) {
  return switch (privacyLevel) {
    'pastoral_only' => Icons.lock_outline,
    'assigned_team' => Icons.group_outlined,
    'admin_restricted' => Icons.admin_panel_settings_outlined,
    _ => Icons.help_outline,
  };
}

String _privacyLabel(AppLocalizations l10n, String privacyLevel) {
  return switch (privacyLevel) {
    'pastoral_only' => l10n.carePrivacyPastoralOnly,
    'assigned_team' => l10n.carePrivacyAssignedTeam,
    'admin_restricted' => l10n.carePrivacyAdminRestricted,
    _ => l10n.commonPrivacyUnknownLabel,
  };
}

String _followUpLabel(BuildContext context, CareRequest request) {
  final value = request.nextFollowUpAt;
  if (value == null) {
    return '';
  }
  final local = MaterialLocalizations.of(context);
  return AppLocalizations.of(context)!
      .careNextFollowUp(local.formatMediumDate(value));
}
