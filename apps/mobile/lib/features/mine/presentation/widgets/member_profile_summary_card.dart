import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../../core/identity/member_session_repository.dart';
import '../../../../l10n/app_localizations.dart';
import '../../../life/data/group_repository.dart';
import '../../../life/domain/ministry_group.dart';
import '../member_group_name.dart';
import '../member_profile_labels.dart';

class MemberProfileSummaryCard extends ConsumerWidget {
  const MemberProfileSummaryCard({super.key, required this.member});

  final MemberProfile member;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l10n = AppLocalizations.of(context)!;
    final group = _groupLabel(l10n, ref.watch(myMinistryGroupsProvider));

    return Card(
      child: Padding(
        padding: const EdgeInsets.all(18),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              l10n.memberProfileEditTitle,
              style: Theme.of(context).textTheme.titleMedium
                  ?.copyWith(fontWeight: FontWeight.w800),
            ),
            const SizedBox(height: 14),
            _SummaryRow(label: l10n.memberEmailLabel, value: member.email),
            _SummaryRow(
              label: l10n.memberStatusLabel,
              value: memberStatusLabel(l10n, member.status),
            ),
            if (group != null)
              _SummaryRow(label: l10n.memberGroupLabel, value: group),
          ],
        ),
      ),
    );
  }

  /// The group's name, "no group" for a member without one, or null (the
  /// row is hidden) while the groups load, when they failed, or when the
  /// profile names a group the member's groups do not include.
  String? _groupLabel(
    AppLocalizations l10n,
    AsyncValue<List<MinistryGroup>> groupsAsync,
  ) {
    if (groupsAsync.hasError) {
      return null;
    }
    final groups = groupsAsync.value;
    if (groups == null) {
      return null;
    }
    final name = memberGroupName(member, groups);
    if (name != null) {
      return name;
    }
    return member.fellowshipGroupId == null ? l10n.memberNoGroupLabel : null;
  }
}

class _SummaryRow extends StatelessWidget {
  const _SummaryRow({required this.label, required this.value});

  final String label;
  final String value;

  @override
  Widget build(BuildContext context) {
    final colorScheme = Theme.of(context).colorScheme;
    final textScale = MediaQuery.textScalerOf(context).scale(1);
    final labelStyle = Theme.of(context).textTheme.labelMedium
        ?.copyWith(color: colorScheme.onSurfaceVariant);
    final valueStyle = Theme.of(context).textTheme.bodyMedium
        ?.copyWith(fontWeight: FontWeight.w700);

    return LayoutBuilder(
      builder: (context, constraints) {
        final stackContent = constraints.maxWidth < 280 || textScale > 1.15;
        if (stackContent) {
          return Padding(
            padding: const EdgeInsets.only(bottom: 10),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(label, style: labelStyle),
                const SizedBox(height: 2),
                Text(value, style: valueStyle),
              ],
            ),
          );
        }

        return Padding(
          padding: const EdgeInsets.only(bottom: 8),
          child: Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              SizedBox(width: 112, child: Text(label, style: labelStyle)),
              Expanded(child: Text(value, style: valueStyle)),
            ],
          ),
        );
      },
    );
  }
}
