import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/features/reading_plans/data/dto/reading_plan_assignment_dto.dart';
import 'package:mbc_walkwith/features/reading_plans/data/mock_reading_plan_repository.dart';
import 'package:mbc_walkwith/features/reading_plans/data/reading_plan_repository_contract.dart';
import 'package:mbc_walkwith/features/reading_plans/domain/reading_plan.dart';

import 'wire_enum_checks.dart';

/// The `scope` of `/me/reading-plans` is `readingPlanAssignmentScopeSchema`.
void main() {
  test('sends exactly the contract scopes', () {
    expectWireContract(readingPlanAssignmentScopeWire, const {
      'active': ReadingPlanAssignmentScope.active,
      'history': ReadingPlanAssignmentScope.history,
      'all': ReadingPlanAssignmentScope.all,
    });
  });

  test('the mock repository lists the assignments of each scope', () async {
    const identity = ReadingPlanIdentity(externalUserId: 'ext-1');
    final repository = MockReadingPlanRepository();
    final planId = (await repository.listPublishedPlans(identity)).first.id;
    final ended = await repository.selfAssign(planId, identity);
    await repository.updateAssignmentStatus(
      assignmentId: ended.id,
      status: ReadingPlanAssignmentStatus.abandoned,
      identity: identity,
    );
    final open = await repository.selfAssign(planId, identity);

    Future<List<String>> ids(ReadingPlanAssignmentScope scope) async =>
        (await repository.listMyAssignments(
          identity,
          scope: scope,
        )).items.map((assignment) => assignment.id).toList();

    expect(await ids(ReadingPlanAssignmentScope.active), [open.id]);
    expect(await ids(ReadingPlanAssignmentScope.history), [ended.id]);
    expect(
      await ids(ReadingPlanAssignmentScope.all),
      unorderedEquals([open.id, ended.id]),
    );
  });
}
