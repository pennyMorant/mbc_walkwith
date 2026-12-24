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
      kept: switch ((json['accountKey'], json['itemId'])) {
        (null, null) => null,
        (final String accountKey, final String itemId)
            when accountKey.isNotEmpty && itemId.isNotEmpty =>
          (accountKey: accountKey, itemId: itemId),
        _ => throw const FormatException('A push banner kept item is damaged.'),
      },
    );
  }
}
