import 'package:firebase_messaging/firebase_messaging.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/app/app_routes.dart';
import 'package:mbc_walkwith/features/notifications/data/push_notification_inbox_item_dto.dart';
import 'package:mbc_walkwith/features/notifications/data/push_notification_route.dart';
import 'package:mbc_walkwith/features/notifications/domain/notification_route.dart';

void main() {
  group('the App builds the screen from the type and its ids', () {
    test('a sermon push opens that sermon, not the sermon list the backend '
        'named', () {
      expect(
        routeFromPushData({
          'type': 'sermon_published',
          'route': '/sermons',
          'sermonId': 'sermon-1',
        }),
        '/sermons/sermon-1',
      );
    });

    test('a sermon inbox item opens that sermon', () {
      final item = memberNotificationItemFromJson(const {
        'id': 'item-1',
        'messageId': 'message-1',
        'type': 'sermon_published',
        'title': 'New sermon',
        'body': 'A synthetic sermon.',
        'route': '/sermons',
        'data': {'sermonId': 'sermon-1'},
        'readAt': null,
        'archivedAt': null,
        'createdAt': '2026-07-14T12:00:00.000Z',
      });

      expect(item.targetRoute, '/sermons/sermon-1');
    });

    test('ids are one encoded path segment', () {
      expect(
        routeFromPushData({
          'type': 'life_post_published',
          'lifePostId': 'life/post 1',
        }),
        '/life/posts/life%2Fpost%201',
      );
      expect(
        routeFromPushData({'type': 'sermon_published', 'sermonId': 'sermon/1'}),
        '/sermons/sermon%2F1',
      );
      expect(
        routeFromPushData({
          'type': 'weekly_bulletin_published',
          'targetId': 'weekly/1',
        }),
        '/life/posts/weekly%2F1',
      );
    });

    test('a type without its id opens the screen that type falls back to, '
        'or the backend route when it is openable', () {
      expect(routeFromPushData({'type': 'prayer_update_published'}), '/life');
      expect(routeFromPushData({'type': 'weekly_bulletin_published'}), '/life');
      expect(
        routeFromPushData({'type': 'sermon_published', 'route': '/sermons'}),
        '/sermons',
      );
      expect(routeFromPushData({'type': 'sermon_published'}), isNull);
    });
  });

  group('a backend or payload route opens only an App screen', () {
    test('a type this App does not know opens an openable route', () {
      expect(
        routeFromPushData({'type': 'event_reminder', 'route': '/life/posts/p'}),
        '/life/posts/p',
      );
    });

    for (final route in [
      '/mine/giving',
      '/auth/login',
      '/life/check-in',
      '/no-such-screen',
      '/sermons/',
      '/sermons/a/b',
      '/sermons/..',
      '/sermons/s?autoplay=1',
      '/sermons/s#top',
      // A percent escape that is not UTF-8: the path cannot be decoded.
      '/sermons/%E0%A4',
      'https://example.com/sermons/s',
      '//example.com/sermons',
      'sermons/s',
      '',
    ]) {
      test('"$route" is not opened', () {
        expect(openableRouteOrNull(route), isNull);
        expect(
          routeFromPushData({'type': 'event_reminder', 'route': route}),
          isNull,
        );
        expect(openableNotificationRoute(route), notificationHomeRoute);
      });
    }

    test('the reading plan reminder and the App tabs are openable', () {
      for (final route in [
        AppRoutePaths.myReadingPlans,
        AppRoutePaths.study,
        AppRoutePaths.sermons,
        AppRoutePaths.life,
        AppRoutePaths.mine,
        AppRoutePaths.notifications,
        '/sermons/sermon%2F1',
      ]) {
        expect(openableNotificationRoute(route), route);
      }
      expect(openableNotificationRoute(null), AppRoutePaths.study);
    });
  });

  group('the local inbox keeps only pushes it can read', () {
    RemoteMessage push(Map<String, String> data) => RemoteMessage(
      messageId: 'push-1',
      notification: const RemoteNotification(title: 'Title', body: 'Body'),
      data: data,
    );

    test('a contract type is kept with the route it opens', () {
      final item = inboxItemFromRemoteMessage(
        push({'type': 'sermon_published', 'sermonId': 'sermon-1'}),
        markRead: false,
      );
      expect(item?.targetRoute, '/sermons/sermon-1');
      expect(
        storedInboxItemFromJson(storedInboxItemToJson(item!)).type,
        item.type,
      );
    });

    test('an unknown or missing type is not kept', () {
      expect(
        inboxItemFromRemoteMessage(
          push({'type': 'church_update'}),
          markRead: false,
        ),
        isNull,
      );
      expect(inboxItemFromRemoteMessage(push({}), markRead: false), isNull);
      expect(
        () => storedInboxItemFromJson({
          'id': 'old',
          'type': 'church_update',
          'title': 'Old',
          'body': 'Old',
        }),
        throwsFormatException,
      );
    });
  });
}
