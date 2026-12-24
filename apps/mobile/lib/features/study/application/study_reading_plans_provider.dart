import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/identity/local_account_key.dart';
import '../../../core/identity/member_scoped_value.dart';
import '../../reading_plans/application/reading_plan_providers.dart';
import '../../reading_plans/domain/reading_plan.dart';

/// The reading plans the Study home shows: the member's open assignments
/// that are in progress (`not_started` or `active`), in the server's order.
/// The backend's `active` scope also lists paused plans, which wait in Mine
/// until the member resumes them. They stay through a refresh that
/// fails (`memberStateFor`); loading and a failure without them are those of
/// [activeReadingPlanAssignmentsProvider], which a retry reloads.
final studyReadingPlansProvider =
    Provider<AsyncValue<List<ReadingPlanAssignment>>>((ref) {
      return ref
          .watch(activeReadingPlanAssignmentsProvider)
          .memberStateFor(ref.watch(localAccountKeyProvider))
          .whenData(
            (assignments) => [
              for (final assignment in assignments)
                if (assignment.isInProgress) assignment,
            ],
          );
    });
