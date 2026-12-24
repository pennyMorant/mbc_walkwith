import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../reading_plans/application/reading_plan_providers.dart';
import '../../reading_plans/domain/reading_plan.dart';

/// The reading plans the Study home shows: the member's open assignments
/// that are in progress (`not_started` or `active`), in the server's order.
/// The backend's `active` scope also lists paused plans, which wait in Mine
/// until the member resumes them. Loading and failures are those of
/// [activeReadingPlanAssignmentsProvider], which a retry reloads.
final studyReadingPlansProvider =
    Provider<AsyncValue<List<ReadingPlanAssignment>>>((ref) {
      return ref
          .watch(activeReadingPlanAssignmentsProvider)
          .whenData(
            (assignments) => [
              for (final assignment in assignments)
                if (assignment.isInProgress) assignment,
            ],
          );
    });
