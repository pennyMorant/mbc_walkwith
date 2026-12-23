import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';

import '../../../../app/app_routes.dart';
import '../../../../core/identity/member_session_repository.dart';
import '../../../../core/settings/app_settings.dart';
import '../../../../l10n/app_localizations.dart';
import '../../../../shared/widgets/app_chip.dart';
import '../member_profile_labels.dart';
import 'member_guest_session_content.dart';

/// The signed-in member's name, email, status and roles, or the guest
/// sign-in prompt. Participation counts are in `MineParticipationBento`.
class MemberSessionCard extends StatelessWidget {
  const MemberSessionCard({
    super.key,
    required this.session,
    required this.settings,
  });

  final MemberSession? session;
  final AppSettings settings;

  @override
  Widget build(BuildContext context) {
    final currentSession = session;

    return Card(
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        onTap: currentSession == null
            ? null
            : () => context.pushNamed(AppRouteNames.memberProfile),
        child: Padding(
          padding: const EdgeInsets.all(18),
          child: currentSession == null
              ? MemberGuestSessionContent(settings: settings)
              : _MemberContent(session: currentSession),
        ),
      ),
    );
  }
}

class _MemberContent extends StatelessWidget {
  const _MemberContent({required this.session});

  final MemberSession session;

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    final colorScheme = Theme.of(context).colorScheme;

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            CircleAvatar(
              child: Text(_memberInitial(session.member.displayName)),
            ),
            const SizedBox(width: 12),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    session.member.displayName,
                    maxLines: 2,
                    overflow: TextOverflow.ellipsis,
                    style: Theme.of(context).textTheme.titleMedium
                        ?.copyWith(fontWeight: FontWeight.w800),
                  ),
                  Text(
                    session.member.email,
                    maxLines: 2,
                    overflow: TextOverflow.ellipsis,
                    style: Theme.of(context).textTheme.bodySmall
                        ?.copyWith(color: colorScheme.onSurfaceVariant),
                  ),
                ],
              ),
            ),
            Icon(
              Icons.chevron_right_rounded,
              color: colorScheme.onSurfaceVariant,
            ),
          ],
        ),
        const SizedBox(height: 14),
        Wrap(
          spacing: 8,
          runSpacing: 8,
          children: [
            AppChip(
              label: memberStatusLabel(l10n, session.member.status),
              icon: Icons.verified_user_outlined,
              variant: AppChipVariant.filled,
              backgroundColor: colorScheme.primaryContainer,
              foregroundColor: colorScheme.onPrimaryContainer,
            ),
            for (final role in session.member.roles)
              AppChip(
                label: memberRoleLabel(l10n, role),
                variant: AppChipVariant.filled,
              ),
          ],
        ),
      ],
    );
  }
}

String _memberInitial(String displayName) {
  final cleanName = displayName.trim();
  if (cleanName.isEmpty) {
    return 'M';
  }
  return String.fromCharCode(cleanName.runes.first);
}
