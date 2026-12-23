import 'package:flutter/material.dart';

import '../../../../l10n/app_localizations.dart';

enum LifeHubDestination {
  groups,
  courses,
  serving,
  prayer;

  String label(AppLocalizations l10n) {
    return switch (this) {
      LifeHubDestination.groups => l10n.lifeTabGroups,
      LifeHubDestination.courses => l10n.lifeTabCourses,
      LifeHubDestination.serving => l10n.lifeTabServing,
      LifeHubDestination.prayer => l10n.lifeTabPrayer,
    };
  }

  IconData get icon {
    return switch (this) {
      LifeHubDestination.groups => Icons.groups_outlined,
      LifeHubDestination.courses => Icons.school_outlined,
      LifeHubDestination.serving => Icons.volunteer_activism_outlined,
      LifeHubDestination.prayer => Icons.favorite_border_rounded,
    };
  }
}
