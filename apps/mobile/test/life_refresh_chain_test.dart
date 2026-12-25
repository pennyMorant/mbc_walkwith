import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/core/identity/member_scoped_value.dart';
import 'package:mbc_walkwith/core/identity/member_session_repository.dart';
import 'package:mbc_walkwith/core/settings/app_settings.dart';
import 'package:mbc_walkwith/core/settings/app_settings_repository.dart';
import 'package:mbc_walkwith/features/care/application/care_requests_provider.dart';
import 'package:mbc_walkwith/features/care/domain/care_request.dart';
import 'package:mbc_walkwith/features/courses/application/course_providers.dart';
import 'package:mbc_walkwith/features/courses/domain/course_learning.dart';
import 'package:mbc_walkwith/features/groups/application/group_providers.dart';
import 'package:mbc_walkwith/features/groups/domain/ministry_group.dart';
import 'package:mbc_walkwith/features/life/data/life_repository.dart';
import 'package:mbc_walkwith/features/life/domain/life_post.dart';
import 'package:mbc_walkwith/features/life/domain/life_post_list_request.dart';
import 'package:mbc_walkwith/features/life/presentation/life_tab.dart';
import 'package:mbc_walkwith/features/prayer/application/prayer_request_providers.dart';
import 'package:mbc_walkwith/features/prayer/domain/prayer_feed.dart';
import 'package:mbc_walkwith/features/prayer/domain/prayer_request.dart';
import 'package:mbc_walkwith/features/serving/application/serving_providers.dart';
import 'package:mbc_walkwith/features/serving/domain/serving_assignment.dart';
import 'package:mbc_walkwith/l10n/app_localizations.dart';
import 'package:mbc_walkwith/theme/app_theme.dart';

import 'member_session_test_support.dart';

void main() {
  testWidgets(
    'life pull refresh completes when the post list refresh finishes',
    (tester) async {
      final lifeRepository = _RefreshAwareLifeRepository();
      final publicPrayerRequests = Completer<PrayerFeed>();
      final memberPrayerRequests =
          Completer<MemberScoped<List<PrayerRequest>>>();
      final ministryGroups = Completer<MemberScoped<List<MinistryGroup>>>();
      final courses = Completer<MemberScoped<List<CourseLearning>>>();
      final servingAssignments =
          Completer<MemberScoped<List<ServingAssignment>>>();
      final careRequests = Completer<MemberScoped<List<CareRequest>>>();
      var supportProviderReads = 0;

      addTearDown(() {
        if (!publicPrayerRequests.isCompleted) {
          publicPrayerRequests.complete(const PrayerFeed.empty());
        }
        if (!memberPrayerRequests.isCompleted) {
          memberPrayerRequests.complete(const MemberScoped('guest', []));
        }
        if (!ministryGroups.isCompleted) {
          ministryGroups.complete(const MemberScoped('guest', []));
        }
        if (!courses.isCompleted) {
          courses.complete(const MemberScoped('guest', []));
        }
        if (!servingAssignments.isCompleted) {
          servingAssignments.complete(const MemberScoped('guest', []));
        }
        if (!careRequests.isCompleted) {
          careRequests.complete(const MemberScoped('guest', []));
        }
      });

      await tester.pumpWidget(
        ProviderScope(
          overrides: [
            lifeRepositoryProvider.overrideWithValue(lifeRepository),
            memberSessionOverride(null),
            appSettingsProvider.overrideWith(
              (ref) async => AppSettings.defaults,
            ),
            publicPrayerFeedProvider.overrideWithBuild((ref, _) {
              supportProviderReads += 1;
              return publicPrayerRequests.future;
            }),
            memberPrayerRequestsProvider.overrideWith((ref) {
              supportProviderReads += 1;
              return memberPrayerRequests.future;
            }),
            ministryGroupsProvider.overrideWith((ref) {
              supportProviderReads += 1;
              return ministryGroups.future;
            }),
            coursesProvider.overrideWith((ref) {
              supportProviderReads += 1;
              return courses.future;
            }),
            servingAssignmentsProvider.overrideWith((ref) {
              supportProviderReads += 1;
              return servingAssignments.future;
            }),
            careRequestsProvider.overrideWith((ref) {
              supportProviderReads += 1;
              return careRequests.future;
            }),
          ],
          child: MaterialApp(
            localizationsDelegates: AppLocalizations.localizationsDelegates,
            supportedLocales: AppLocalizations.supportedLocales,
            theme: AppTheme.build(null, Brightness.light),
            home: const LifeTab(),
          ),
        ),
      );

      await _pumpUntilFound(tester, find.byType(RefreshIndicator));
      expect(supportProviderReads, 0);

      final initialPeriods = lifeRepository.requests
          .where((request) => request.from != null && request.to != null)
          .toList();
      expect(
        initialPeriods.any(
          (request) => request.to!.difference(request.from!).inDays == 7,
        ),
        isTrue,
      );
      expect(
        initialPeriods.any((request) {
          final days = request.to!.difference(request.from!).inDays;
          return days >= 28 && days <= 31;
        }),
        isTrue,
      );

      final refreshIndicator = tester.widget<RefreshIndicator>(
        find.byType(RefreshIndicator),
      );
      lifeRepository.armNextRefresh();
      final refreshFuture = refreshIndicator.onRefresh();
      var didComplete = false;
      unawaited(refreshFuture.then((_) => didComplete = true));

      await tester.pump();
      expect(didComplete, isFalse);
      expect(lifeRepository.refreshCount, 3);

      lifeRepository.completeRefreshes();
      await tester.pump();

      await refreshFuture.timeout(const Duration(milliseconds: 200));
      expect(didComplete, isTrue);
      expect(publicPrayerRequests.isCompleted, isFalse);
      expect(memberPrayerRequests.isCompleted, isFalse);
      expect(ministryGroups.isCompleted, isFalse);
      expect(courses.isCompleted, isFalse);
      expect(servingAssignments.isCompleted, isFalse);
      expect(careRequests.isCompleted, isFalse);
      expect(supportProviderReads, 0);
    },
  );

  testWidgets('life pull refresh survives the tab closing mid-refresh', (
    tester,
  ) async {
    final lifeRepository = _RefreshAwareLifeRepository();
    final showLife = ValueNotifier(true);
    addTearDown(showLife.dispose);
    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          lifeRepositoryProvider.overrideWithValue(lifeRepository),
          memberSessionOverride(null),
          appSettingsProvider.overrideWith((ref) async => AppSettings.defaults),
        ],
        child: MaterialApp(
          localizationsDelegates: AppLocalizations.localizationsDelegates,
          supportedLocales: AppLocalizations.supportedLocales,
          theme: AppTheme.build(null, Brightness.light),
          home: ValueListenableBuilder<bool>(
            valueListenable: showLife,
            builder: (context, show, child) =>
                show ? const LifeTab() : const SizedBox.shrink(),
          ),
        ),
      ),
    );
    await _pumpUntilFound(tester, find.byType(RefreshIndicator));

    final refreshIndicator = tester.widget<RefreshIndicator>(
      find.byType(RefreshIndicator),
    );
    lifeRepository.armNextRefresh();
    final refreshFuture = refreshIndicator.onRefresh();
    await tester.pump();

    // The tab closes, for example on sign-out, before the posts arrive.
    showLife.value = false;
    await tester.pump();
    expect(find.byType(LifeTab), findsNothing);

    lifeRepository.completeRefreshes();
    await tester.pump();
    await expectLater(
      refreshFuture.timeout(const Duration(milliseconds: 200)),
      completes,
    );
    expect(tester.takeException(), isNull);
  });
}

Future<void> _pumpUntilFound(
  WidgetTester tester,
  Finder finder, {
  int maxPumps = 20,
}) async {
  for (var i = 0; i < maxPumps; i += 1) {
    await tester.pump(const Duration(milliseconds: 50));
    if (finder.evaluate().isNotEmpty) {
      return;
    }
  }
  throw TestFailure('Timed out waiting for $finder');
}

class _RefreshAwareLifeRepository extends LifeRepository {
  bool _nextCallIsRefresh = false;
  final List<LifePostListRequest> requests = [];
  final List<Completer<List<LifePost>>> _refreshCompleters = [];

  int get refreshCount => _refreshCompleters.length;

  void armNextRefresh() {
    _nextCallIsRefresh = true;
  }

  @override
  Future<List<LifePost>> getLifePosts({
    MemberSession? session,
    LifePostListRequest request = const LifePostListRequest(),
  }) {
    requests.add(request);
    if (_nextCallIsRefresh) {
      final completer = Completer<List<LifePost>>();
      _refreshCompleters.add(completer);
      return completer.future;
    }
    return Future.value([_post('initial-life-post', 'Initial Life Post')]);
  }

  void completeRefreshes() {
    if (_refreshCompleters.length != 3) {
      throw StateError('Refresh was not started');
    }
    for (final completer in _refreshCompleters) {
      completer.complete([_post('refreshed-life-post', 'Refreshed Life Post')]);
    }
  }

  @override
  Future<LifePost?> getLifePostById(
    String postId, {
    MemberSession? session,
  }) async {
    return null;
  }

  @override
  Future<LifePost?> getLatestBulletin({
    MemberSession? session,
    required LifePostListRequest request,
  }) async => selectLatestLifeBulletin(
    await getLifePosts(session: session, request: request),
  );

  @override
  Future<LifePost> markLifePostRead(String postId, MemberSession session) {
    throw UnimplementedError();
  }

  @override
  Future<LifePost> registerForEvent(
    String postId,
    MemberSession session, {
    required int partySize,
    String? note,
  }) {
    throw UnimplementedError();
  }

  @override
  Future<LifePost> updateEventRegistration(
    String postId,
    MemberSession session, {
    required int partySize,
    String? note,
  }) {
    throw UnimplementedError();
  }

  @override
  Future<LifePost> cancelEventRegistration(
    String postId,
    MemberSession session,
  ) {
    throw UnimplementedError();
  }

  @override
  Future<LifePost> checkInEventRegistration(
    String postId,
    MemberSession session,
  ) {
    throw UnimplementedError();
  }

  @override
  Future<LifePost> checkInEventRegistrationWithCode(
    String code,
    MemberSession session,
  ) {
    throw UnimplementedError();
  }
}

LifePost _post(String id, String title) {
  return LifePost(
    id: id,
    type: LifePostType.announcement,
    title: title,
    body: 'Life refresh test body.',
    meta: '',
    iconName: 'campaign',
    startsAt: DateTime.utc(2026, 6, 27, 17),
    status: LifePostStatus.published,
  );
}
