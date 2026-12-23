import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:url_launcher/url_launcher.dart';

final externalLinkServiceProvider = Provider<ExternalLinkService>((ref) {
  return const ExternalLinkService();
});

/// Opens links in another app. Each call returns false when the link is
/// empty or invalid, or when no app on the device can open it, so callers
/// show their own "could not open" message.
class ExternalLinkService {
  const ExternalLinkService();

  Future<bool> openExternalUrl(String? url) async {
    final value = url?.trim();
    if (value == null || value.isEmpty) {
      return false;
    }
    final uri = Uri.tryParse(value);
    if (uri == null) {
      return false;
    }
    return openExternalUri(uri);
  }

  Future<bool> openExternalUri(Uri uri) async {
    try {
      return await launchUrl(uri, mode: LaunchMode.externalApplication);
    } on PlatformException {
      // Some platforms throw instead of returning false when no app can
      // open the link.
      return false;
    }
  }
}
