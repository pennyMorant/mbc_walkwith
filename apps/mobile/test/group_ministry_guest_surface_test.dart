import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/features/groups/application/group_providers.dart';
import 'package:mbc_walkwith/features/groups/domain/ministry_group.dart';
import 'package:mbc_walkwith/features/life/application/life_post_providers.dart';
import 'package:mbc_walkwith/features/life/domain/life_post.dart';
import 'package:mbc_walkwith/features/life/presentation/life_groups_page.dart';

import 'life_test_fakes.dart';
import 'member_session_test_support.dart';

void main() {
  testWidgets('the groups page keeps the public catalog visible to a guest', (
    tester,
  ) async {
    await tester.pumpWidget(
      lifeTestApp(
        overrides: [
          memberSessionOverride(null),
          ministryGroupsProvider.overrideWith(
            (ref) => loadedForCurrentMember(ref, [_publicGroup]),
          ),
          lifePostListProvider.overrideWith(
            (ref, request) => loadedForCurrentMember(ref, const <LifePost>[]),
          ),
        ],
        home: const LifeGroupsPage(),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text('Optional sign in'), findsOneWidget);
    expect(find.text('Public Fellowship'), findsOneWidget);
    final applyButton = tester.widget<FilledButton>(
      find.widgetWithText(FilledButton, 'Apply to join'),
    );
    expect(applyButton.onPressed, isNull);
  });
}

const _publicGroup = MinistryGroup(
  id: 'public-fellowship',
  name: 'Public Fellowship',
  description: 'A weekly Bible fellowship.',
  meetingTime: 'Friday 7 PM',
  location: 'Room 201',
  leaderName: 'Leader Lee',
  visibility: VisibilityLevel.public,
  status: MinistryGroupStatus.active,
  capacity: 20,
  memberCount: 8,
  myApplicationId: null,
  myApplicationStatus: null,
  myMembershipStatus: null,
);
