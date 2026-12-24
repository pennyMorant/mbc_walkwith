import 'dart:async';
import 'dart:convert';

import 'package:firebase_messaging/firebase_messaging.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../../../core/identity/local_account_key.dart';
import '../../../core/storage/shared_preferences_provider.dart';
import '../domain/push_notification_inbox_item.dart';
import 'push_notification_inbox_item_dto.dart';

/// The App's one local push inbox: the push platform service records into
/// it; the notification opener, the inbox notifier and the push controller
/// mark, clear or drop its pushes; the inbox notifier listens to
/// [PushNotificationInboxRepository.changes].
final pushNotificationInboxRepositoryProvider =
    Provider<PushNotificationInboxRepository>((ref) {
      final repository = PushNotificationInboxRepository(
        preferences: ref.watch(sharedPreferencesProvider),
      );
      ref.onDispose(repository.dispose);
      return repository;
    });

/// A push saved to the local inbox under the account it was sent to.
typedef RecordedPushNotification = ({
  String accountKey,
  PushNotificationInboxItem item,
});

/// A change to the pushes kept for [accountKey], on
/// [PushNotificationInboxRepository.changes].
sealed class PushInboxChange {
  const PushInboxChange(this.accountKey);

  final String accountKey;
}

/// A push was saved: it arrived, or was opened from the system tray.
final class PushInboxReceived extends PushInboxChange {
  PushInboxReceived(RecordedPushNotification recorded)
    : item = recorded.item,
      super(recorded.accountKey);

  final PushNotificationInboxItem item;
}

/// Pushes already kept were marked read or removed; no push arrived.
final class PushInboxUpdated extends PushInboxChange {
  const PushInboxUpdated(super.accountKey);
}

/// Pushes received on this device. Each one is kept under the account the
/// backend sent it to (`guest` or `member:<id>`, the `localAccountKeyFor`
/// format), and only while this device is registered to that account, so
/// one account never reads another's pushes.
class PushNotificationInboxRepository {
  PushNotificationInboxRepository({required SharedPreferences preferences})
    : _preferences = preferences {
    // Items under the retired key carry no account, so no one may read them.
    unawaited(preferences.remove(_retiredItemsKey));
  }

  static const _itemsKey = 'push_notification_inbox_items_v2';
  static const _retiredItemsKey = 'push_notification_inbox_items_v1';
  static const _registrationOwnerKey = 'push_notification_registration_owner';
  static const _maxItemsPerAccount = 50;

  /// The FCM data key naming the account a push was sent to; the backend's
  /// `pushRecipientAccountDataKey`.
  static const recipientAccountDataKey = 'recipientAccount';

  final SharedPreferences _preferences;
  final _changes = StreamController<PushInboxChange>.broadcast();

  /// Emits after each change to the kept pushes: [PushInboxReceived] once a
  /// push is saved, and [PushInboxUpdated] for each account whose pushes
  /// were marked read or removed.
  Stream<PushInboxChange> get changes => _changes.stream;

  /// The account the backend last confirmed this device's push registration
  /// for, or null while none is confirmed: after sign-out, or while the device
  /// moves to another account.
  String? get registrationOwner =>
      _preferences.getString(_registrationOwnerKey);

  Future<void> saveRegistrationOwner(String? accountKey) async {
    if (accountKey == null) {
      await _preferences.remove(_registrationOwnerKey);
    } else {
      await _preferences.setString(_registrationOwnerKey, accountKey);
    }
  }

  List<PushNotificationInboxItem> listItems({required String accountKey}) {
    return [
      for (final entry in _readEntries())
        if (entry.accountKey == accountKey) entry.item,
    ]..sort(_newestFirst);
  }

  /// Saves [message] under the account it was sent to, when that account is
  /// the current [registrationOwner].
  ///
  /// A push is opened when its notification is tapped, which can be long
  /// after it arrived: a member's push left in the system tray may be opened
  /// after sign-out or an account switch. It is not kept then, nor while no
  /// owner is confirmed, nor when it names no account. Returns the push as
  /// kept, or null.
  Future<RecordedPushNotification?> recordRemoteMessage(
    RemoteMessage message, {
    bool markRead = false,
  }) async {
    final accountKey = registrationOwner;
    if (accountKey == null ||
        message.data[recipientAccountDataKey] != accountKey) {
      return null;
    }
    final item = inboxItemFromRemoteMessage(message, markRead: markRead);
    if (item == null) {
      return null;
    }
    final entries = _readEntries();
    final sameAccount = [
      for (final entry in entries)
        if (entry.accountKey == accountKey && entry.item.id != item.id)
          entry.item,
    ]..sort(_newestFirst);
    await _writeEntries([
      (accountKey: accountKey, item: item),
      for (final kept in sameAccount.take(_maxItemsPerAccount - 1))
        (accountKey: accountKey, item: kept),
      ...entries.where((entry) => entry.accountKey != accountKey),
    ]);
    final recorded = (accountKey: accountKey, item: item);
    _emit(PushInboxReceived(recorded));
    return recorded;
  }

  /// Marks the push kept as [itemId] for [accountKey] read: tapped in the
  /// inbox, or tapped as shown while the App was open, as a push opened from
  /// the system tray is kept read. A push no longer kept, or already read,
  /// changes nothing.
  Future<void> markRead(String itemId, {required String accountKey}) async {
    final now = DateTime.now().toUtc();
    await _updateAccount(
      accountKey,
      (item) => item.id == itemId && item.readAt == null
          ? item.copyWith(readAt: now)
          : item,
    );
  }

  Future<void> markAllRead({required String accountKey}) async {
    final now = DateTime.now().toUtc();
    await _updateAccount(
      accountKey,
      (item) => item.readAt == null ? item.copyWith(readAt: now) : item,
    );
  }

  Future<void> clear({required String accountKey}) {
    return _updateAccount(accountKey, (_) => null);
  }

  /// The App is now used by [accountKey]. Until this device registers for
  /// it, the backend still sends the previous owner's pushes, so the owner
  /// is cleared now, not when the queued registration runs (which it skips
  /// while notifications are off); then other members' pushes are dropped.
  Future<void> switchAccount(String accountKey) async {
    if (registrationOwner != accountKey) {
      await saveRegistrationOwner(null);
    }
    await dropOtherMembersPushes(accountKey);
  }

  /// Deletes every member's pushes except those of [currentAccountKey], the
  /// account using the App now; guest pushes stay. Members read their own
  /// pushes from the backend inbox, so a device never keeps another member's.
  Future<void> dropOtherMembersPushes(String currentAccountKey) {
    return retainAccounts({localAccountKeyFor(null), currentAccountKey});
  }

  /// Deletes the pushes of every account not in [accountKeys].
  Future<void> retainAccounts(Set<String> accountKeys) async {
    final entries = _readEntries();
    final dropped = {
      for (final entry in entries)
        if (!accountKeys.contains(entry.accountKey)) entry.accountKey,
    };
    if (dropped.isEmpty) {
      return;
    }
    await _writeEntries([
      for (final entry in entries)
        if (accountKeys.contains(entry.accountKey)) entry,
    ]);
    dropped.map(PushInboxUpdated.new).forEach(_emit);
  }

  void dispose() {
    unawaited(_changes.close());
  }

  /// Replaces each push kept for [accountKey] with [update] of it (null
  /// removes it), and announces the change when anything changed.
  Future<void> _updateAccount(
    String accountKey,
    PushNotificationInboxItem? Function(PushNotificationInboxItem) update,
  ) async {
    var changed = false;
    final entries = <RecordedPushNotification>[];
    for (final entry in _readEntries()) {
      final item = entry.accountKey == accountKey
          ? update(entry.item)
          : entry.item;
      changed |= !identical(item, entry.item);
      if (item != null) {
        entries.add((accountKey: entry.accountKey, item: item));
      }
    }
    if (!changed) {
      return;
    }
    await _writeEntries(entries);
    _emit(PushInboxUpdated(accountKey));
  }

  void _emit(PushInboxChange change) {
    if (!_changes.isClosed) {
      _changes.add(change);
    }
  }

  List<RecordedPushNotification> _readEntries() {
    final rawEntries = _preferences.getStringList(_itemsKey) ?? const [];
    return rawEntries.map(_decodeEntry).nonNulls.toList();
  }

  Future<void> _writeEntries(List<RecordedPushNotification> entries) async {
    await _preferences.setStringList(_itemsKey, [
      for (final entry in entries)
        jsonEncode({
          ...storedInboxItemToJson(entry.item),
          'accountKey': entry.accountKey,
        }),
    ]);
  }
}

int _newestFirst(
  PushNotificationInboxItem left,
  PushNotificationInboxItem right,
) {
  return right.receivedAt.compareTo(left.receivedAt);
}

RecordedPushNotification? _decodeEntry(String raw) {
  try {
    final decoded = jsonDecode(raw);
    if (decoded is Map) {
      final json = decoded.map((key, value) => MapEntry(key.toString(), value));
      final accountKey = json['accountKey'];
      final item = storedInboxItemFromJson(json);
      if (accountKey is String &&
          accountKey.isNotEmpty &&
          item.id.isNotEmpty &&
          item.title.isNotEmpty &&
          item.body.isNotEmpty) {
        return (accountKey: accountKey, item: item);
      }
    }
  } catch (_) {
    // A damaged entry fails as bad JSON, a bad date or a field of the wrong
    // type. It is skipped so the other pushes still show, and the next write
    // leaves it out.
    return null;
  }
  return null;
}
