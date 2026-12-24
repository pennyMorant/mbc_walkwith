import 'package:firebase_messaging/firebase_messaging.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/features/notifications/data/push_notification_inbox_repository.dart';
import 'package:mbc_walkwith/features/notifications/domain/push_notification_inbox_item.dart';
import 'package:shared_preferences/shared_preferences.dart';

void main() {
  test(
    'keeps each push under the account the device was registered to',
    () async {
      SharedPreferences.setMockInitialValues({});
      final repository = PushNotificationInboxRepository(
        preferences: await SharedPreferences.getInstance(),
      );
      addTearDown(repository.dispose);

      await repository.saveRegistrationOwner('member:member-1');
      await repository.recordRemoteMessage(
        _push('member-push', to: 'member:member-1'),
      );
      await repository.saveRegistrationOwner('guest');
      await repository.recordRemoteMessage(_push('guest-push', to: 'guest'));

      expect(_ids(repository.listItems(accountKey: 'guest')), ['guest-push']);
      expect(_ids(repository.listItems(accountKey: 'member:member-1')), [
        'member-push',
      ]);
    },
  );

  test('keeps no push while no registration owner is confirmed', () async {
    SharedPreferences.setMockInitialValues({});
    final repository = PushNotificationInboxRepository(
      preferences: await SharedPreferences.getInstance(),
    );
    addTearDown(repository.dispose);
    final changes = <PushInboxChange>[];
    final subscription = repository.changes.listen(changes.add);
    addTearDown(subscription.cancel);

    await repository.saveRegistrationOwner('member:member-1');
    await repository.saveRegistrationOwner(null);
    final item = await repository.recordRemoteMessage(
      _push('ownerless', to: 'member:member-1'),
    );
    await Future<void>.delayed(Duration.zero);

    expect(item, isNull);
    expect(repository.registrationOwner, isNull);
    expect(repository.listItems(accountKey: 'guest'), isEmpty);
    expect(repository.listItems(accountKey: 'member:member-1'), isEmpty);
    expect(changes, isEmpty);
  });

  test('keeps a push only for the account it was sent to', () async {
    SharedPreferences.setMockInitialValues({});
    final repository = PushNotificationInboxRepository(
      preferences: await SharedPreferences.getInstance(),
    );
    addTearDown(repository.dispose);
    final changes = <PushInboxChange>[];
    final subscription = repository.changes.listen(changes.add);
    addTearDown(subscription.cancel);
    await repository.saveRegistrationOwner('guest');

    // A member's push left in the tray and opened after sign-out, and a
    // push that names no account.
    final opened = await repository.recordRemoteMessage(
      _push('members-only-push', to: 'member:member-1'),
      markRead: true,
    );
    final unnamed = await repository.recordRemoteMessage(
      _push('unnamed-push', to: null),
    );
    await Future<void>.delayed(Duration.zero);

    expect(opened, isNull);
    expect(unnamed, isNull);
    expect(repository.listItems(accountKey: 'guest'), isEmpty);
    expect(repository.listItems(accountKey: 'member:member-1'), isEmpty);
    expect(changes, isEmpty);
  });

  test('announces each saved push with its account', () async {
    SharedPreferences.setMockInitialValues({});
    final repository = PushNotificationInboxRepository(
      preferences: await SharedPreferences.getInstance(),
    );
    addTearDown(repository.dispose);
    final changes = <PushInboxChange>[];
    final subscription = repository.changes.listen(changes.add);
    addTearDown(subscription.cancel);

    await repository.saveRegistrationOwner('guest');
    await repository.recordRemoteMessage(
      _push('guest-push', to: 'guest'),
      markRead: true,
    );
    await Future<void>.delayed(Duration.zero);

    final received = changes.single as PushInboxReceived;
    expect(received.accountKey, 'guest');
    expect(received.item.id, 'guest-push');
    expect(received.item.isRead, isTrue);
  });

  test('drops the retired device-wide inbox without showing it', () async {
    SharedPreferences.setMockInitialValues({
      'push_notification_inbox_items_v1': [
        '{"id":"old-push","type":"church_update","title":"Old","body":"Old '
            'body","receivedAt":"2026-07-14T12:00:00.000Z","data":{}}',
      ],
    });
    final preferences = await SharedPreferences.getInstance();
    final repository = PushNotificationInboxRepository(
      preferences: preferences,
    );
    addTearDown(repository.dispose);

    expect(
      preferences.getStringList('push_notification_inbox_items_v1'),
      isNull,
    );
    expect(repository.listItems(accountKey: 'guest'), isEmpty);
  });

  test('marks and clears only the given account', () async {
    SharedPreferences.setMockInitialValues({});
    final repository = PushNotificationInboxRepository(
      preferences: await SharedPreferences.getInstance(),
    );
    addTearDown(repository.dispose);
    await repository.saveRegistrationOwner('guest');
    await repository.recordRemoteMessage(_push('guest-push', to: 'guest'));
    await repository.saveRegistrationOwner('member:member-1');
    await repository.recordRemoteMessage(
      _push('member-push', to: 'member:member-1'),
    );

    await repository.markAllRead(accountKey: 'member:member-1');
    expect(repository.listItems(accountKey: 'guest').single.isRead, isFalse);

    await repository.clear(accountKey: 'member:member-1');
    expect(repository.listItems(accountKey: 'member:member-1'), isEmpty);
    expect(_ids(repository.listItems(accountKey: 'guest')), ['guest-push']);
  });

  test('announces each mark and clear as an update to its account, never as '
      'a new push, and a mark that changes nothing not at all', () async {
    SharedPreferences.setMockInitialValues({});
    final repository = PushNotificationInboxRepository(
      preferences: await SharedPreferences.getInstance(),
    );
    addTearDown(repository.dispose);
    await repository.saveRegistrationOwner('guest');
    await repository.recordRemoteMessage(_push('guest-push', to: 'guest'));
    await repository.recordRemoteMessage(_push('second-push', to: 'guest'));
    final changes = <PushInboxChange>[];
    final subscription = repository.changes.listen(changes.add);
    addTearDown(subscription.cancel);

    await repository.markRead('guest-push', accountKey: 'guest');
    expect(
      {
        for (final item in repository.listItems(accountKey: 'guest'))
          item.id: item.isRead,
      },
      {'guest-push': true, 'second-push': false},
    );
    // Already read, and a push no longer kept (dropped with its account).
    await repository.markRead('guest-push', accountKey: 'guest');
    await repository.markRead('gone-push', accountKey: 'member:member-1');
    await repository.markAllRead(accountKey: 'guest');
    await repository.markAllRead(accountKey: 'guest');
    await repository.clear(accountKey: 'guest');
    await repository.clear(accountKey: 'guest');
    await Future<void>.delayed(Duration.zero);

    expect(changes, hasLength(3));
    for (final change in changes) {
      expect(change, isA<PushInboxUpdated>());
      expect(change.accountKey, 'guest');
    }
    expect(repository.listItems(accountKey: 'guest'), isEmpty);
  });

  test('retains only the given accounts', () async {
    SharedPreferences.setMockInitialValues({});
    final repository = PushNotificationInboxRepository(
      preferences: await SharedPreferences.getInstance(),
    );
    addTearDown(repository.dispose);
    for (final account in ['guest', 'member:member-1', 'member:member-2']) {
      await repository.saveRegistrationOwner(account);
      await repository.recordRemoteMessage(_push('$account-push', to: account));
    }

    final changes = <PushInboxChange>[];
    final subscription = repository.changes.listen(changes.add);
    addTearDown(subscription.cancel);

    await repository.retainAccounts({'guest', 'member:member-2'});
    await repository.retainAccounts({'guest', 'member:member-2'});
    await Future<void>.delayed(Duration.zero);

    expect(changes.single, isA<PushInboxUpdated>());
    expect(changes.single.accountKey, 'member:member-1');
    expect(repository.listItems(accountKey: 'member:member-1'), isEmpty);
    expect(_ids(repository.listItems(accountKey: 'guest')), ['guest-push']);
    expect(_ids(repository.listItems(accountKey: 'member:member-2')), [
      'member:member-2-push',
    ]);
  });

  test('caps each account without evicting the others', () async {
    SharedPreferences.setMockInitialValues({});
    final repository = PushNotificationInboxRepository(
      preferences: await SharedPreferences.getInstance(),
    );
    addTearDown(repository.dispose);
    await repository.saveRegistrationOwner('member:member-1');
    await repository.recordRemoteMessage(
      _push('member-push', to: 'member:member-1'),
    );
    await repository.saveRegistrationOwner('guest');
    for (var index = 0; index < 51; index += 1) {
      await repository.recordRemoteMessage(
        _push(
          'guest-$index',
          to: 'guest',
          sentTime: DateTime.utc(2026, 7, 1, 0, index),
        ),
      );
    }

    final guestIds = _ids(repository.listItems(accountKey: 'guest'));
    expect(guestIds, hasLength(50));
    expect(guestIds.first, 'guest-50');
    expect(guestIds, isNot(contains('guest-0')));
    expect(_ids(repository.listItems(accountKey: 'member:member-1')), [
      'member-push',
    ]);
  });
}

List<String> _ids(List<PushNotificationInboxItem> items) {
  return items.map((item) => item.id).toList();
}

/// A push the backend sent to the account [to]; null names no account.
RemoteMessage _push(String id, {required String? to, DateTime? sentTime}) {
  return RemoteMessage(
    messageId: id,
    sentTime: sentTime ?? DateTime.utc(2026, 7, 14, 12),
    notification: const RemoteNotification(
      title: 'Church update',
      body: 'A synthetic update for testing.',
    ),
    data: {
      'type': 'sermon_published',
      'sermonId': 'sermon-1',
      'recipientAccount': ?to,
    },
  );
}
