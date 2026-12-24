import 'package:flutter_riverpod/misc.dart';
import 'package:mbc_walkwith/features/reading_plans/application/reading_plan_progress.dart';

/// For plan screens pumped without the check-in queue's storage: no day
/// waits in the offline queue.
final Override noQueuedReadingPlanDays = queuedReadingPlanDaysProvider
    .overrideWithBuild((ref, notifier) => const <ReadingPlanDayRef>{});
