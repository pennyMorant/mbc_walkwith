import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/features/life/data/life_repository_contract.dart';
import 'package:mbc_walkwith/features/life/domain/life_post.dart';
import 'package:mbc_walkwith/features/life/domain/life_post_classification.dart';

void main() {
  test('Sunday post stays the hero over higher-weight non-Sunday updates', () {
    final hero = lifePostHero([
      _post(id: 'announcement', type: LifePostType.announcement, sort: 100),
      _post(
        id: 'sunday',
        type: LifePostType.sunday,
        startsAt: DateTime.utc(2026, 6, 28, 17),
      ),
    ]);

    expect(hero?.id, 'sunday');
  });

  test('Registration-enabled life posts are event cards', () {
    final post = _post(
      id: 'announcement',
      type: LifePostType.announcement,
      registrationEnabled: true,
    );

    expect(lifePostIsEventLike(post), isTrue);
  });

  test('localized titles do not override the canonical post type', () {
    final post = _post(
      id: 'announcement',
      type: LifePostType.announcement,
      title: '小组课程与代祷更新',
    );

    expect(lifePostIsGroupLike(post), isFalse);
    expect(lifePostIsCourseLike(post), isFalse);
    expect(lifePostIsPrayerLike(post), isFalse);
  });

  test('every post type lands in exactly its Life sections', () {
    const expected = <LifePostType, Set<String>>{
      LifePostType.weeklyBulletin: {'sunday'},
      LifePostType.sunday: {'sunday'},
      LifePostType.announcement: {},
      LifePostType.event: {'event'},
      LifePostType.fellowship: {'event'},
      LifePostType.group: {'group'},
      LifePostType.course: {'course'},
      LifePostType.serving: {'serving'},
      LifePostType.prayer: {'prayer'},
      LifePostType.care: {'prayer'},
      LifePostType.giving: {},
    };
    expect(expected.keys, unorderedEquals(LifePostType.values));

    for (final entry in expected.entries) {
      final post = _post(id: entry.key.name, type: entry.key);
      final sections = {
        if (lifePostIsSundayMain(post)) 'sunday',
        if (lifePostIsEventLike(post)) 'event',
        if (lifePostIsGroupLike(post)) 'group',
        if (lifePostIsCourseLike(post)) 'course',
        if (lifePostIsServingLike(post)) 'serving',
        if (lifePostIsPrayerLike(post)) 'prayer',
      };
      expect(sections, entry.value, reason: entry.key.name);
      expect(entry.key.isBulletin, entry.value.contains('sunday'));
    }
  });

  test('latest bulletin selection ignores non-bulletin posts', () {
    final latest = selectLatestLifeBulletin([
      _post(id: 'event', type: LifePostType.event, sort: 100),
      _post(id: 'older-bulletin', type: LifePostType.weeklyBulletin, sort: 1),
      _post(id: 'sunday', type: LifePostType.sunday, sort: 10),
    ]);

    expect(latest?.id, 'sunday');
    expect(
      selectLatestLifeBulletin([
        _post(id: 'announcement', type: LifePostType.announcement),
      ]),
      isNull,
    );
  });
}

LifePost _post({
  required String id,
  required LifePostType type,
  String title = 'Life post',
  int sort = 0,
  bool registrationEnabled = false,
  DateTime? startsAt,
}) {
  return LifePost(
    id: id,
    type: type,
    title: title,
    body: 'Life post body.',
    meta: '',
    iconName: 'church',
    sort: sort,
    registrationEnabled: registrationEnabled,
    startsAt: startsAt,
  );
}
