import 'package:drift/drift.dart' show Value;
import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/core/database/app_database.dart';
import 'package:mbc_walkwith/features/life/data/dto/life_post_dto.dart';
import 'package:mbc_walkwith/features/life/data/local/life_local_data_source.dart';
import 'package:mbc_walkwith/features/life/domain/life_post.dart';
import 'package:mbc_walkwith/features/life/domain/life_post_list_request.dart';

import 'test_database.dart';

void main() {
  test('life post cache preserves meta and icon fields', () async {
    final database = AppDatabase(openTestDatabaseConnection());
    addTearDown(database.close);
    final dataSource = LifeLocalDataSource(database: database);

    await dataSource.replaceLifePosts([
      const LifePostDto(
        id: 'life-prayer-night',
        type: LifePostType.announcement,
        title: 'Prayer Night',
        body: 'Join us for prayer.',
        meta: 'Wednesday 7 PM',
        iconName: 'prayer',
        visibility: VisibilityLevel.public,
        status: LifePostStatus.published,
        sort: 100,
        ctaLabel: '报名参加',
        ctaUrl: 'https://example.com/register',
      ),
    ]);

    final posts = await dataSource.fetchLifePosts();

    expect(posts, hasLength(1));
    expect(posts.single.meta, 'Wednesday 7 PM');
    expect(posts.single.iconName, 'prayer');
    expect(posts.single.status, LifePostStatus.published);
    expect(posts.single.sort, 100);
    expect(posts.single.ctaLabel, '报名参加');
    expect(posts.single.ctaUrl, 'https://example.com/register');
  });

  test('life post cache keeps registration settings but no registration '
      'summary', () async {
    final database = AppDatabase(openTestDatabaseConnection());
    addTearDown(database.close);
    final dataSource = LifeLocalDataSource(database: database);

    await dataSource.upsertLifePost(
      const LifePostDto(
        id: 'retreat',
        type: LifePostType.announcement,
        title: 'Retreat',
        body: '',
        meta: '',
        iconName: 'event',
        registrationEnabled: true,
        registrationCapacity: 30,
        registrationDeadline: '2026-12-26T18:00:00.000Z',
        registrationAllowCancellation: false,
        registrationMaxPartySize: 4,
        registrationSummary: EventRegistrationSummaryDto(
          enabled: true,
          capacity: 30,
          registeredCount: 3,
          remainingCount: 27,
          myRegistrationStatus: EventRegistrationStatus.confirmed,
          myPartySize: 3,
          myNote: 'Private note',
        ),
      ),
    );

    final post = (await dataSource.fetchLifePostById('retreat'))!;
    expect(post.registrationEnabled, isTrue);
    expect(post.registrationCapacity, 30);
    expect(
      DateTime.parse(post.registrationDeadline!).toUtc(),
      DateTime.utc(2026, 12, 26, 18),
    );
    expect(post.registrationAllowCancellation, isFalse);
    expect(post.registrationMaxPartySize, 4);
    expect(post.registrationSummary, isNull);
    final columns = await database
        .customSelect('PRAGMA table_info(local_life_posts)')
        .get();
    expect(
      columns.map((row) => row.data['name']),
      isNot(anyOf(contains('my_note'), contains('my_registration_status'))),
    );
  });

  test('life post cache stores the contract type and searches by it', () async {
    final database = AppDatabase(openTestDatabaseConnection());
    addTearDown(database.close);
    final dataSource = LifeLocalDataSource(database: database);

    await dataSource.replaceLifePosts([
      for (final type in [LifePostType.weeklyBulletin, LifePostType.serving])
        LifePostDto(
          id: 'cached-${type.name}',
          type: type,
          title: 'Cached ${type.name}',
          body: 'Cached life post.',
          meta: '',
          iconName: 'church',
          visibility: VisibilityLevel.public,
        ),
    ]);

    final rows = await database.select(database.localLifePosts).get();
    final all = await dataSource.fetchLifePosts();
    final searched = await dataSource.fetchLifePosts(
      request: const LifePostListRequest(query: 'serving'),
    );

    expect(rows.map((row) => row.type), {'weekly_bulletin', 'serving'});
    expect(all.map((post) => post.type), {
      LifePostType.weeklyBulletin,
      LifePostType.serving,
    });
    expect(searched.map((post) => post.id), ['cached-serving']);
  });

  test('life post cache stores status and visibility wire names', () async {
    final database = AppDatabase(openTestDatabaseConnection());
    addTearDown(database.close);
    final dataSource = LifeLocalDataSource(database: database);

    await dataSource.replaceLifePosts([
      for (final (index, visibility) in VisibilityLevel.values.indexed)
        LifePostDto(
          id: 'cached-${visibility.name}',
          type: LifePostType.announcement,
          title: 'Cached ${visibility.name}',
          body: 'Cached life post.',
          meta: '',
          iconName: 'church',
          visibility: visibility,
          status: LifePostStatus.values[index],
        ),
    ]);

    final rows = await database.select(database.localLifePosts).get();
    final posts = await dataSource.fetchLifePosts(
      request: const LifePostListRequest(loadAll: true),
    );

    expect(
      {for (final row in rows) row.id: (row.visibility, row.status)},
      {
        'cached-public': ('public', 'draft'),
        'cached-members': ('members', 'needs_review'),
        'cached-group': ('group', 'published'),
        'cached-private': ('private', 'archived'),
      },
    );
    expect(
      {for (final post in posts) post.id: (post.visibility, post.status)},
      {
        'cached-public': (VisibilityLevel.public, LifePostStatus.draft),
        'cached-members': (VisibilityLevel.members, LifePostStatus.needsReview),
        'cached-group': (VisibilityLevel.group, LifePostStatus.published),
        'cached-private': (VisibilityLevel.private, LifePostStatus.archived),
      },
    );
  });

  test('a cached row outside the contract fails to read', () async {
    final database = AppDatabase(openTestDatabaseConnection());
    addTearDown(database.close);
    final dataSource = LifeLocalDataSource(database: database);

    for (final (id, visibility, status) in [
      ('bad-visibility', 'regional', 'published'),
      ('bad-status', 'public', 'requires_review'),
    ]) {
      await database
          .into(database.localLifePosts)
          .insert(
            LocalLifePostsCompanion.insert(
              id: id,
              type: 'announcement',
              title: 'Damaged row',
              body: '',
              visibility: visibility,
              status: Value(status),
              updatedAt: DateTime.utc(2026, 6, 1),
            ),
          );
      await expectLater(
        dataSource.fetchLifePostById(id),
        throwsFormatException,
        reason: id,
      );
    }
  });

  test('life post cache includes a point event at the range start', () async {
    final database = AppDatabase(openTestDatabaseConnection());
    addTearDown(database.close);
    final dataSource = LifeLocalDataSource(database: database);
    const boundary = '2026-08-01T07:00:00.000Z';

    await dataSource.replaceLifePosts([
      const LifePostDto(
        id: 'month-boundary',
        type: LifePostType.announcement,
        title: 'Month boundary',
        body: 'Visible at the first instant of the selected month.',
        meta: '',
        iconName: 'event',
        startsAt: boundary,
        visibility: VisibilityLevel.public,
      ),
    ]);

    final included = await dataSource.fetchLifePosts(
      request: LifePostListRequest(
        from: DateTime.parse(boundary),
        to: DateTime.parse('2026-09-01T07:00:00.000Z'),
      ),
    );
    final excluded = await dataSource.fetchLifePosts(
      request: LifePostListRequest(
        from: DateTime.parse('2026-07-01T07:00:00.000Z'),
        to: DateTime.parse(boundary),
      ),
    );

    expect(included.map((post) => post.id), contains('month-boundary'));
    expect(excluded.map((post) => post.id), isNot(contains('month-boundary')));
  });
}
