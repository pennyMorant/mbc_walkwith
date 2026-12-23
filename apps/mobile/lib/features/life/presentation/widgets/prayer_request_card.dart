import 'package:flutter/material.dart';

import '../../../../l10n/app_localizations.dart';
import '../../../../shared/utils/app_formatters.dart';
import '../../../../shared/widgets/app_chip.dart';
import '../../domain/prayer_request.dart';

class PrayerRequestCard extends StatelessWidget {
  const PrayerRequestCard({
    super.key,
    required this.request,
    required this.isMine,
  });

  final PrayerRequest request;
  final bool isMine;

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    final theme = Theme.of(context);
    final colorScheme = theme.colorScheme;
    final statusLabel = _statusLabel(l10n, request.status);
    final visibilityLabel = _visibilityLabel(l10n, request.visibility);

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
                if (isMine) ...[
                  const SizedBox(width: 8),
                  AppChip(
                    label: l10n.prayerMineLabel,
                    selected: true,
                    selectedBackgroundColor: colorScheme.primaryContainer,
                    selectedForegroundColor: colorScheme.onPrimaryContainer,
                  ),
                ],
              ],
            ),
            const SizedBox(height: 8),
            Text(
              request.body,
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
                if (isMine)
                  AppChip(
                    label: statusLabel,
                    selected: true,
                    selectedBackgroundColor: colorScheme.secondaryContainer,
                    selectedForegroundColor: colorScheme.onSecondaryContainer,
                  ),
                AppChip(
                  label: visibilityLabel,
                  icon: _visibilityIcon(request.visibility),
                ),
                if (request.submitterName.trim().isNotEmpty)
                  AppChip(
                    label: request.submitterName.trim(),
                    icon: Icons.person_outline,
                  ),
                AppChip(
                  label: formatDateOnly(context, request.createdAt),
                  icon: Icons.calendar_today_outlined,
                ),
              ],
            ),
          ],
        ),
      ),
    );
  }
}

String _statusLabel(AppLocalizations l10n, String status) {
  return switch (status) {
    'pending' || 'submitted' || 'under_review' => l10n.prayerStatusPending,
    'approved' => l10n.prayerStatusApproved,
    'hidden' => l10n.prayerStatusHidden,
    'archived' => l10n.prayerStatusArchived,
    _ => l10n.commonStatusUnknownLabel,
  };
}

IconData _visibilityIcon(String visibility) {
  return switch (visibility) {
    'private' => Icons.lock_outline,
    'public' => Icons.public_outlined,
    'members' => Icons.groups_outlined,
    'group' => Icons.group_outlined,
    _ => Icons.help_outline,
  };
}

String _visibilityLabel(AppLocalizations l10n, String visibility) {
  return switch (visibility) {
    'private' => l10n.prayerVisibilityPrivate,
    'public' => l10n.prayerVisibilityPublic,
    'members' => l10n.prayerVisibilityMembers,
    'group' => l10n.prayerVisibilityGroup,
    _ => l10n.commonVisibilityUnknownLabel,
  };
}
