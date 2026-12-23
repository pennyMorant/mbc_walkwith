import 'dart:convert';

import 'package:firebase_messaging/firebase_messaging.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../../../core/storage/shared_preferences_provider.dart';
import 'push_notification_inbox_item.dart';

export 'push_notification_inbox_item.dart';
export 'push_notification_route.dart';

final pushNotificationInboxRepositoryProvider =
    Provider<PushNotificationInboxRepository>(
      (ref) => PushNotificationInboxRepository(
        preferences: ref.watch(sharedPreferencesProvider),
      ),
    );

class PushNotificationInboxRepository {
  const PushNotificationInboxRepository({required this.preferences});

  static const _storageKey = 'push_notification_inbox_items_v1';
  static const _maxItems = 50;

  final SharedPreferences preferences;

  List<PushNotificationInboxItem> listItems() {
    final rawItems = preferences.getStringList(_storageKey) ?? const [];
    final items =
        rawItems
            .map(_decodeItem)
            .whereType<PushNotificationInboxItem>()
            .toList()
          ..sort((left, right) => right.receivedAt.compareTo(left.receivedAt));
    return items;
  }

  Future<PushNotificationInboxItem?> recordRemoteMessage(
    RemoteMessage message, {
    bool markRead = false,
  }) async {
    final item = PushNotificationInboxItem.fromRemoteMessage(
      message,
      markRead: markRead,
    );
    if (item == null) {
      return null;
    }
    final existing = listItems();
    final next = [
      item,
      ...existing.where((candidate) => candidate.id != item.id),
    ].take(_maxItems).toList();
    await _writeItems(next);
    return item;
  }

  Future<void> markRead(String itemId) async {
    final now = DateTime.now().toUtc();
    final next = listItems()
        .map(
          (item) => item.id == itemId && item.readAt == null
              ? item.copyWith(readAt: now)
              : item,
        )
        .toList();
    await _writeItems(next);
  }

  Future<void> markAllRead() async {
    final now = DateTime.now().toUtc();
    final next = listItems()
        .map((item) => item.readAt == null ? item.copyWith(readAt: now) : item)
        .toList();
    await _writeItems(next);
  }

  Future<void> clear() async {
    await preferences.remove(_storageKey);
  }

  Future<void> _writeItems(List<PushNotificationInboxItem> items) async {
    await preferences.setStringList(
      _storageKey,
      items.map((item) => jsonEncode(item.toJson())).toList(),
    );
  }
}

PushNotificationInboxItem? _decodeItem(String raw) {
  try {
    final decoded = jsonDecode(raw);
    if (decoded is Map) {
      final item = PushNotificationInboxItem.fromJson(
        decoded.map((key, value) => MapEntry(key.toString(), value)),
      );
      if (item.id.isNotEmpty && item.title.isNotEmpty && item.body.isNotEmpty) {
        return item;
      }
    }
  } catch (_) {
    return null;
  }
  return null;
}
