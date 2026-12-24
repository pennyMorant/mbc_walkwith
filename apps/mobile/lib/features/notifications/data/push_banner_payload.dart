import 'dart:convert';

/// The local inbox item a push was kept as: its id under the account it was
/// kept for (`PushNotificationInboxRepository`).
typedef KeptPush = ({String accountKey, String itemId});

/// The payload of a push shown while the App is open
/// (`PushLocalNotificationPresenter`), as JSON: the screen its push names,
/// if any, and the inbox item it was kept as, if it was kept.
///
/// The reading plan reminder's payload is its route as is; a route starts
/// with `/`, so the two never mix.
class PushBannerPayload {
  const PushBannerPayload({this.route, this.kept});

  /// The screen the push names (`routeFromPushData`), or null.
  final String? route;
  final KeptPush? kept;

  String encode() {
    return jsonEncode({
      'route': ?route,
      if (kept case final kept?) ...{
        'itemId': kept.itemId,
        'accountKey': kept.accountKey,
      },
    });
  }

  /// The banner [payload] names, or null when it is not a banner's (the
  /// reading plan reminder's route). A damaged banner payload names nothing.
  static PushBannerPayload? decode(String payload) {
    if (!payload.startsWith('{')) return null;
    Object? json;
    try {
      json = jsonDecode(payload);
    } on FormatException {
      return const PushBannerPayload();
    }
    if (json is! Map) return const PushBannerPayload();
    final route = json['route'];
    final itemId = json['itemId'];
    final accountKey = json['accountKey'];
    return PushBannerPayload(
      route: route is String ? route : null,
      kept:
          itemId is String &&
              itemId.isNotEmpty &&
              accountKey is String &&
              accountKey.isNotEmpty
          ? (accountKey: accountKey, itemId: itemId)
          : null,
    );
  }
}
