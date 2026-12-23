import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/core/platform/external_link_service.dart';

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();
  const channel = MethodChannel('plugins.flutter.io/url_launcher');
  final messenger =
      TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger;

  tearDown(() => messenger.setMockMethodCallHandler(channel, null));

  test('a link no app can open returns false', () async {
    messenger.setMockMethodCallHandler(channel, (call) async {
      throw PlatformException(code: 'ACTIVITY_NOT_FOUND');
    });

    expect(
      await const ExternalLinkService().openExternalUrl('https://example.com'),
      isFalse,
    );
  });

  test('an opened link returns true', () async {
    messenger.setMockMethodCallHandler(channel, (call) async => true);

    expect(
      await const ExternalLinkService().openExternalUrl('https://example.com'),
      isTrue,
    );
  });

  test('an empty link opens nothing', () async {
    expect(await const ExternalLinkService().openExternalUrl('  '), isFalse);
  });
}
