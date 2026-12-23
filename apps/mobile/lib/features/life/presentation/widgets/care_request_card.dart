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

(Color, Color) _statusColors(
  ColorScheme colorScheme,
  CareRequestStatus status,
) {
  return switch (status) {
    CareRequestStatus.submitted => (
      colorScheme.tertiaryContainer,
      colorScheme.onTertiaryContainer,
    ),
    CareRequestStatus.assigned || CareRequestStatus.inProgress => (
      colorScheme.primaryContainer,
      colorScheme.onPrimaryContainer,
    ),
    CareRequestStatus.resolved => (
      colorScheme.secondaryContainer,
      colorScheme.onSecondaryContainer,
    ),
    CareRequestStatus.archived => (
      colorScheme.surfaceContainerHighest,
      colorScheme.onSurfaceVariant,
    ),
  };
}

String _statusLabel(AppLocalizations l10n, CareRequestStatus status) {
  return switch (status) {
    CareRequestStatus.submitted => l10n.careStatusSubmitted,
    CareRequestStatus.assigned => l10n.careStatusAssigned,
    CareRequestStatus.inProgress => l10n.careStatusInProgress,
    CareRequestStatus.resolved => l10n.careStatusResolved,
    CareRequestStatus.archived => l10n.careStatusArchived,
  };
}

IconData _privacyIcon(CarePrivacyLevel privacyLevel) {
  return switch (privacyLevel) {
    CarePrivacyLevel.pastoralOnly => Icons.lock_outline,
    CarePrivacyLevel.assignedTeam => Icons.group_outlined,
    CarePrivacyLevel.adminRestricted => Icons.admin_panel_settings_outlined,
  };
}

String _privacyLabel(AppLocalizations l10n, CarePrivacyLevel privacyLevel) {
  return switch (privacyLevel) {
    CarePrivacyLevel.pastoralOnly => l10n.carePrivacyPastoralOnly,
    CarePrivacyLevel.assignedTeam => l10n.carePrivacyAssignedTeam,
    CarePrivacyLevel.adminRestricted => l10n.carePrivacyAdminRestricted,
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
