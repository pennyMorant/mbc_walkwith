import 'dart:convert';

import 'push_backend_inbox_item.dart';

/// The local inbox item a push was kept as: its id under the account it was
/// kept for (`PushNotificationInboxRepository`).
typedef KeptPush = ({String accountKey, String itemId});

/// The payload of a push shown while the App is open
/// (`PushLocalNotificationPresenter`), as JSON: the screen its push names,
/// if any, the inbox item it was kept as, if it was kept, and the member's
/// backend inbox item it names, if any.
///
/// The reading plan reminder's payload is its route as is; a route starts
/// with `/`, so the two never mix.
class PushBannerPayload {
  const PushBannerPayload({this.route, this.kept, this.backendItem});

  /// The screen the push names (`routeFromPushData`), or null.
  final String? route;
  final KeptPush? kept;

  /// The member's backend inbox item the push names
  /// (`backendInboxItemOfPush`), or null.
  final BackendInboxItemRef? backendItem;

  String encode() {
    return jsonEncode({
      'route': ?route,
      if (kept case final kept?) ...{
        'itemId': kept.itemId,
        'accountKey': kept.accountKey,
      },
      if (backendItem case final item?) ...{
        'backendItemId': item.itemId,
        'backendAccountKey': item.accountKey,
      },
    });
  }

  /// The banner [payload] names, or null when it is not a banner's (the
  /// reading plan reminder's route). The App writes this payload itself, so
  /// a damaged one is a bug and throws [FormatException] rather than naming
  /// nothing, as a banner without a screen or a kept item does.
  static PushBannerPayload? decode(String payload) {
    if (!payload.startsWith('{')) return null;
    final json = jsonDecode(payload);
    if (json is! Map<String, Object?>) {
      throw const FormatException('A push banner payload is not an object.');
    }
    return PushBannerPayload(
      route: switch (json['route']) {
        null => null,
        final String route => route,
        _ => throw const FormatException('A push banner route is not text.'),
      },
      kept: _itemRef(json['accountKey'], json['itemId'], 'kept item'),
      backendItem: _itemRef(
        json['backendAccountKey'],
        json['backendItemId'],
        'backend item',
      ),
    );
  }

  /// An account and item id, both present or both absent.
  static ({String accountKey, String itemId})? _itemRef(
    Object? accountKey,
    Object? itemId,
    String what,
  ) {
    return switch ((accountKey, itemId)) {
      (null, null) => null,
      (final String accountKey, final String itemId)
          when accountKey.isNotEmpty && itemId.isNotEmpty =>
        (accountKey: accountKey, itemId: itemId),
      _ => throw FormatException('A push banner $what is damaged.'),
    };
  }
}
