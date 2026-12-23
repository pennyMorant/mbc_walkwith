import 'package:flutter/material.dart';

import '../../../../l10n/app_localizations.dart';
import '../../../../shared/utils/app_formatters.dart';
import '../../../../shared/widgets/app_chip.dart';
import '../../domain/life_post.dart';
import '../../domain/life_post_classification.dart';

class LifePostRegistrationDetails extends StatelessWidget {
  const LifePostRegistrationDetails({super.key, required this.post});

  final LifePost post;

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    final summary = post.registrationSummary;
    final partySize = summary?.myPartySize;
    final note = summary?.myNote?.trim();
    final details = [
      if (partySize != null) l10n.eventRegistrationPartySize(partySize),
      if (note != null && note.isNotEmpty) note,
    ].join(' · ');

    return Align(
      alignment: Alignment.centerLeft,
      child: AppChip(
        icon: Icons.how_to_reg_outlined,
        label: details,
        selected: true,
      ),
    );
  }
}

String lifePostScheduleLabel(
  BuildContext context,
  AppLocalizations l10n,
  LifePost post,
) {
  if (post.startsAt == null) {
    return post.meta.isEmpty ? l10n.lifePostScheduleTbd : post.meta;
  }

  final startsAt = post.startsAt!;
  final startLabel = formatDateTime(context, startsAt);

  if (post.endsAt == null) {
    return startLabel;
  }

  final endsAt = post.endsAt!;
  final sameDay =
      startsAt.year == endsAt.year &&
      startsAt.month == endsAt.month &&
      startsAt.day == endsAt.day;

  if (sameDay) {
    return '$startLabel-${formatTimeOnly(context, endsAt)}';
  }

  return '$startLabel-${formatDateTime(context, endsAt)}';
}

bool lifePostShouldShowScheduleInCard(LifePost post) {
  final hasScheduleText = post.startsAt != null || post.meta.trim().isNotEmpty;
  if (!hasScheduleText) {
    return false;
  }
  return lifePostIsEventLike(post) ||
      lifePostIsCourseLike(post) ||
      lifePostIsServingLike(post);
}

String? lifePostVisibilityLabel(
  AppLocalizations l10n,
  VisibilityLevel visibility,
) {
  return switch (visibility) {
    VisibilityLevel.public => null,
    VisibilityLevel.members => l10n.lifePostVisibilityMembers,
    VisibilityLevel.group => l10n.lifePostVisibilityGroup,
    VisibilityLevel.private => l10n.lifePostVisibilityPrivate,
  };
}

String lifePostTypeLabel(AppLocalizations l10n, LifePost post) {
  return switch (post.type) {
    LifePostType.weeklyBulletin => l10n.lifePostTypeWeeklyBulletin,
    LifePostType.sunday => l10n.lifePostTypeSunday,
    LifePostType.announcement => l10n.lifePostTypeAnnouncement,
    LifePostType.event => l10n.lifePostTypeEvent,
    LifePostType.group => l10n.lifePostTypeGroup,
    LifePostType.fellowship => l10n.lifePostTypeFellowship,
    LifePostType.course => l10n.lifePostTypeCourse,
    LifePostType.serving => l10n.lifePostTypeServing,
    LifePostType.prayer || LifePostType.care => l10n.lifePostTypePrayer,
    LifePostType.giving => l10n.lifePostTypeGiving,
  };
}

/// The spots the backend reported; an offline copy without a registration
/// summary only says the post takes registrations.
String lifePostRegistrationLabel(AppLocalizations l10n, LifePost post) {
  final summary = post.registrationSummary;
  if (summary == null) {
    return l10n.eventRegistrationTitle;
  }
  final capacity = summary.capacity;
  if (capacity == null) {
    return l10n.eventRegistrationUnlimitedSpots(summary.registeredCount);
  }
  return l10n.eventRegistrationSpots(summary.registeredCount, capacity);
}

bool lifePostHasRegistrationDetails(LifePost post) {
  final summary = post.registrationSummary;
  if (summary == null || !summary.isRegistered) {
    return false;
  }
  final note = summary.myNote?.trim();
  return summary.myPartySize != null || (note != null && note.isNotEmpty);
}
