import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/core/identity/local_account_key.dart';
import 'package:mbc_walkwith/core/identity/member_scoped_value.dart';
import 'package:mbc_walkwith/core/identity/member_session_notifier.dart';
import 'package:mbc_walkwith/core/identity/member_session_repository.dart';
import 'package:mbc_walkwith/core/providers/shown_content.dart';
import 'package:mbc_walkwith/features/prayer/application/prayer_request_providers.dart';
import 'package:mbc_walkwith/features/prayer/data/prayer_repository.dart';
import 'package:mbc_walkwith/features/prayer/domain/prayer_feed.dart';
import 'package:mbc_walkwith/features/prayer/domain/prayer_request.dart';
import 'package:mbc_walkwith/features/prayer/presentation/widgets/prayer_request_section.dart';
import 'package:mbc_walkwith/l10n/app_localizations.dart';

import 'life_test_fakes.dart';
import 'member_session_test_support.dart';
import 'member_switch_test_support.dart';

/// The prayer wall loads further pages when asked, and keeps what it loaded
/// when one fails.
void main() {
  group('the wall', () {
    test('holds back own requests older than the loaded pages', () {
      final own = [_request('own-new', 9), _request('own-old', 2)];
      final feed = PrayerFeed(
        items: [_request('b', 8), _request('a', 5)],
        nextCursor: 'p2',
      );

      expect(_ids(prayerWall(own: own, feed: feed)), ['own-new', 'b', 'a']);
      expect(
        _ids(
          prayerWall(
            own: own,
            feed: feed.withNextPage(
              PrayerRequestPage(
                items: [_request('a', 5), _request('z', 1)],
                nextCursor: null,
              ),
            ),
          ),
        ),
        ['own-new', 'b', 'a', 'own-old', 'z'],
      );
    });

    test('shows a request that is both own and shared once', () {
      final feed = PrayerFeed(items: [_request('a', 5)], nextCursor: null);
      expect(_ids(prayerWall(own: [_request('a', 5)], feed: feed)), ['a']);
    });
  });

  group('loading more', () {
    late _PagedPrayerRepository repository;
    late ProviderContainer container;
    MemberSession? member;
    setUp(() {
      member = null;
      repository = _PagedPrayerRepository();
      container = ProviderContainer.test(
        overrides: [
          memberSessionOverrideWith(() => member),
          prayerRepositoryProvider.overrideWithValue(repository),
        ],
        retry: (_, _) => null,
      );
      container.listen(publicPrayerFeedProvider, (_, _) {});
    });
    PrayerFeed feed() => container.read(publicPrayerFeedProvider).value!;
    Future<void> loadMore() =>
        container.read(publicPrayerFeedProvider.notifier).loadMore();

    test('adds the next page until the last', () async {
      await container.read(publicPrayerFeedProvider.future);
      expect(feed().hasMore, isTrue);

      await loadMore();
      expect(_ids(feed().items), ['b', 'a']);
      expect(feed().hasMore, isFalse);

      await loadMore();
      expect(repository.cursors, [null, 'p2']);
    });

    test('asks once while a page is loading', () async {
      await container.read(publicPrayerFeedProvider.future);
      final page = repository.nextAnswer = Completer();
      final first = loadMore();
      expect(feed().isLoadingMore, isTrue);
      await loadMore();
      page.complete(_lastPage);
      await first;
      expect(repository.cursors, [null, 'p2']);
      expect(feed().isLoadingMore, isFalse);
    });

    test('keeps the list when a page fails, and retries it', () async {
      await container.read(publicPrayerFeedProvider.future);
      repository.nextAnswer = Completer()..completeError(memberSwitchOffline);
      await loadMore();
      expect(_ids(feed().items), ['b']);
      expect(feed().loadMoreFailed, isTrue);

      await loadMore();
      expect(_ids(feed().items), ['b', 'a']);
      expect(feed().loadMoreFailed, isFalse);
    });

    test('a page that names itself as the next one fails', () async {
      await container.read(publicPrayerFeedProvider.future);
      repository.nextAnswer = Completer()
        ..complete(const PrayerRequestPage(items: [], nextCursor: 'p2'));
      await loadMore();
      expect(feed().loadMoreFailed, isTrue);
    });

    test('a page that arrives after a refresh is dropped', () async {
      await container.read(publicPrayerFeedProvider.future);
      final page = repository.nextAnswer = Completer();
      final loading = loadMore();
      container.invalidate(publicPrayerFeedProvider);
      await container.read(publicPrayerFeedProvider.future);
      page.complete(_lastPage);
      await loading;
      expect(_ids(feed().items), ['b']);
      expect(feed().isLoadingMore, isFalse);
      expect(feed().hasMore, isTrue);
    });

    test('a page that arrives after a refresh failed is added', () async {
      await container.read(publicPrayerFeedProvider.future);
      final page = repository.nextAnswer = Completer();
      final loading = loadMore();
      repository.firstPageFails = true;
      container.invalidate(publicPrayerFeedProvider);
      await expectLater(
        container.read(publicPrayerFeedProvider.future),
        throwsA(memberSwitchOffline),
      );
      page.complete(_lastPage);
      await loading;
      expect(_ids(feed().items), ['b', 'a']);
      expect(feed().isLoadingMore, isFalse);
    });

    test('a page that arrives during a refresh gives way to it', () async {
      await container.read(publicPrayerFeedProvider.future);
      final page = repository.nextAnswer = Completer();
      final loading = loadMore();
      final refreshed = repository.firstAnswer = Completer();
      container.invalidate(publicPrayerFeedProvider);
      container.read(publicPrayerFeedProvider);
      page.complete(_lastPage);
      await loading;
      refreshed.complete(
        PrayerRequestPage(items: [_request('new', 9)], nextCursor: null),
      );
      await Future<void>.delayed(Duration.zero);
      expect(_ids(feed().items), ['new']);
    });

    test('a member\'s pages never show for the next member', () async {
      member = lifeTestMember;
      container.invalidate(memberSessionProvider);
      container.listen(sharedPrayerFeedProvider, (_, _) {});
      container.listen(localAccountKeyProvider, (_, _) {});
      await container.read(sharedPrayerFeedProvider.future);
      await container.read(sharedPrayerFeedProvider.notifier).loadMore();
      AsyncValue<PrayerFeed> shown() => container
          .read(sharedPrayerFeedProvider)
          .memberStateFor(container.read(localAccountKeyProvider));
      expect(_ids(shown().value!.items), ['b', 'a']);

      member = memberSwitchB;
      repository.firstPageFails = true;
      container.invalidate(memberSessionProvider);
      // The session, the account and then the feed settle one after another.
      for (var i = 0; i < 10 && !shown().hasError; i++) {
        expect(shown().hasValue && i > 0, isFalse);
        await Future<void>.delayed(Duration.zero);
      }
      expect(shown().hasError, isTrue);
      expect(shown().hasValue, isFalse);
    });
  });

  testWidgets('a guest loads the rest of the public wall', (tester) async {
    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          memberSessionOverride(null),
          prayerRepositoryProvider.overrideWithValue(_PagedPrayerRepository()),
        ],
        child: MaterialApp(
          locale: const Locale('en'),
          localizationsDelegates: AppLocalizations.localizationsDelegates,
          supportedLocales: AppLocalizations.supportedLocales,
          home: Scaffold(
            body: SingleChildScrollView(
              child: Consumer(
                builder: (context, ref, _) => PrayerRequestSection(
                  feedAsync: ref.watch(publicPrayerFeedProvider).shown,
                  ownRequestsAsync: const AsyncData([]),
                  memberSession: null,
                ),
              ),
            ),
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();
    expect(find.text('Prayer a'), findsNothing);

    await tester.tap(find.text('Load more'));
    await tester.pumpAndSettle();

    expect(find.text('Prayer a'), findsOneWidget);
    expect(find.text('Load more'), findsNothing);
  });
}

class _PagedPrayerRepository extends MockPrayerRepository {
  final cursors = <String?>[];
  bool firstPageFails = false;

  /// Answers the next first page or further page, once, when set.
  Completer<PrayerRequestPage>? firstAnswer;
  Completer<PrayerRequestPage>? nextAnswer;

  @override
  Future<PrayerRequestPage> fetchPublicRequests({String? cursor}) async {
    cursors.add(cursor);
    if (cursor == null) {
      final answer = firstAnswer;
      firstAnswer = null;
      if (answer != null) return answer.future;
      if (firstPageFails) throw memberSwitchOffline;
      return PrayerRequestPage(items: [_request('b', 8)], nextCursor: 'p2');
    }
    final answer = nextAnswer;
    nextAnswer = null;
    return answer == null ? _lastPage : answer.future;
  }

  @override
  Future<PrayerRequestPage> fetchSharedRequests(
    MemberSession session, {
    String? cursor,
  }) => fetchPublicRequests(cursor: cursor);
}

final _lastPage = PrayerRequestPage(
  items: [_request('a', 5)],
  nextCursor: null,
);

List<String> _ids(List<PrayerRequest> requests) => [
  for (final request in requests) request.id,
];

PrayerRequest _request(String id, int day) => PrayerRequest(
  id: id,
  title: 'Prayer $id',
  body: 'Please pray.',
  visibility: PrayerVisibility.public,
  groupId: null,
  status: PrayerStatus.approved,
  submitterName: '',
  createdAt: DateTime.utc(2026, 5, day),
  updatedAt: DateTime.utc(2026, 5, day),
);
