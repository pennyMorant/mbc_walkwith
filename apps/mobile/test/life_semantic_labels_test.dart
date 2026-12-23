import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/features/discipleship/data/discipleship_repository.dart';
import 'package:mbc_walkwith/features/discipleship/domain/discipleship_assignment.dart';
import 'package:mbc_walkwith/features/discipleship/presentation/widgets/mine_discipleship_card.dart';
import 'package:mbc_walkwith/features/life/domain/course_learning.dart';
import 'package:mbc_walkwith/features/life/domain/life_post.dart';
import 'package:mbc_walkwith/features/life/presentation/widgets/course_learning_card.dart';
import 'package:mbc_walkwith/features/life/presentation/widgets/life_post_card.dart';
import 'package:mbc_walkwith/l10n/app_localizations.dart';
import 'package:mbc_walkwith/theme/app_theme.dart';

void main() {
  testWidgets('course card does not present unknown statuses as enrollment', (
    tester,
  ) async {
    await tester.pumpWidget(
      _localizedApp(
        child: CourseLearningCard(
          course: _unknownCourse,
          isSubmitting: false,
          onEnroll: () {},
        ),
      ),
    );

    expect(find.text('Unknown status'), findsNWidgets(2));
    expect(find.text('Enroll'), findsNothing);
    expect(find.text('requires_review'), findsNothing);
  });

  testWidgets('discipleship card labels statuses and hides cancelled paths', (
    tester,
  ) async {
    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          myDiscipleshipAssignmentsProvider.overrideWith(
            (ref) async => [
              _discipleshipAssignment(
                id: 'discipleship_blocked',
                title: 'Foundations Path',
                status: DiscipleshipAssignmentStatus.blocked,
              ),
              _discipleshipAssignment(
                id: 'discipleship_cancelled',
                title: 'Cancelled Path',
                status: DiscipleshipAssignmentStatus.cancelled,
              ),
            ],
          ),
        ],
        child: _localizedApp(child: const MineDiscipleshipCard()),
      ),
    );

    await tester.pumpAndSettle();

    expect(find.text('Foundations Path'), findsOneWidget);
    expect(find.text('Blocked'), findsOneWidget);
    expect(find.text('Cancelled Path'), findsNothing);
  });

  testWidgets('life post visibility labels hide only public posts', (
    tester,
  ) async {
    const labels = {
      VisibilityLevel.public: null,
      VisibilityLevel.members: 'Members',
      VisibilityLevel.group: 'Group',
      VisibilityLevel.private: 'Private',
    };
    expect(labels.keys, unorderedEquals(VisibilityLevel.values));

    for (final entry in labels.entries) {
      await tester.pumpWidget(
        ProviderScope(
          child: _localizedApp(
            child: LifePostCard(post: _postWithVisibility(entry.key)),
          ),
        ),
      );

      for (final label in labels.values.nonNulls) {
        expect(
          find.text(label),
          label == entry.value ? findsOneWidget : findsNothing,
          reason: '${entry.key.name} shows $label',
        );
      }
    }
  });
}

Widget _localizedApp({required Widget child}) {
  return MaterialApp(
    localizationsDelegates: AppLocalizations.localizationsDelegates,
    supportedLocales: AppLocalizations.supportedLocales,
    theme: AppTheme.build(null, Brightness.light),
    home: Scaffold(body: child),
  );
}

const _unknownCourse = CourseLearning(
  id: 'course_unknown_status',
  title: 'Foundations',
  description: 'Member class.',
  teacherName: 'Pastor',
  location: 'Room 101',
  scheduleText: 'Sunday',
  visibility: 'members',
  status: 'requires_review',
  capacity: null,
  enrolledCount: 0,
  lessonCount: 4,
  myEnrollmentStatus: 'requires_review',
  myCompletedLessonCount: 0,
  lessons: [],
);

DiscipleshipAssignment _discipleshipAssignment({
  required String id,
  required String title,
  required DiscipleshipAssignmentStatus status,
}) {
  return DiscipleshipAssignment(
    id: id,
    journeyId: '${id}_journey',
    journeyTitle: title,
    assigneeName: 'Pastoral Team',
    status: status,
    startedAt: null,
    completedAt: null,
    taskTotalCount: 2,
    completedTaskCount: 0,
    progress: const [],
    createdAt: DateTime.utc(2026, 1, 4),
    updatedAt: DateTime.utc(2026, 1, 4),
  );
}

LifePost _postWithVisibility(VisibilityLevel visibility) {
  return LifePost(
    id: 'life_${visibility.name}_visibility',
    type: LifePostType.announcement,
    title: 'Church update',
    body: 'Welcome to worship.',
    meta: '',
    iconName: 'church',
    visibility: visibility,
  );
}
