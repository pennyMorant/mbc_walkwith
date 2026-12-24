import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/core/providers/shown_content.dart';

/// What a screen shows for a provider's state, through the states Riverpod
/// 3 really produces: a value whenever there is one, the error only once a
/// load without a value gave up retrying, and loading otherwise.
void main() {
  test(
    'a first load shows loading through its retries, then the error',
    () async {
      final load = _Load()..fails = true;
      final container = ProviderContainer.test(retry: _retryOnce);
      final content = load.provider;
      container.listen(content, (_, _) {});
      expect(container.read(content).shown, isA<AsyncLoading<String?>>());

      await _settle();
      // The first attempt failed and a retry is waiting.
      expect(container.read(content).hasError, isTrue);
      expect(container.read(content).shown, isA<AsyncLoading<String?>>());

      await _settle(const Duration(milliseconds: 30));
      expect(load.loads, 2);
      final shown = container.read(content).shown;
      expect(shown, isA<AsyncError<String?>>());
      expect(shown.error, _offline);
    },
  );

  test(
    'content stays through a refresh, its retries and its failure',
    () async {
      final load = _Load();
      final container = ProviderContainer.test(retry: _retryOnce);
      final content = load.provider;
      container.listen(content, (_, _) {});
      await container.read(content.future);
      expect(container.read(content).shown, const AsyncData<String?>('sermon'));

      load.fails = true;
      container.invalidate(content);
      expect(container.read(content).isRefreshing, isTrue);
      expect(container.read(content).shown, const AsyncData<String?>('sermon'));

      await _settle();
      // Retrying: an AsyncLoading holding the value and the error.
      expect(container.read(content), isA<AsyncLoading<String?>>());
      expect(container.read(content).hasError, isTrue);
      expect(container.read(content).shown, const AsyncData<String?>('sermon'));

      await _settle(const Duration(milliseconds: 30));
      expect(load.loads, 3);
      expect(container.read(content), isA<AsyncError<String?>>());
      final shown = container.read(content).shown;
      expect(shown, const AsyncData<String?>('sermon'));
      expect(shown.hasError, isFalse);
      expect(shown.isLoading, isFalse);
    },
  );

  test('no content is content too', () async {
    final load = _Load()..answer = null;
    final container = ProviderContainer.test(retry: _retryOnce);
    container.listen(load.provider, (_, _) {});
    await container.read(load.provider.future);

    load.fails = true;
    container.invalidate(load.provider);
    await _settle(const Duration(milliseconds: 40));

    expect(container.read(load.provider).hasError, isTrue);
    expect(container.read(load.provider).shown, const AsyncData<String?>(null));
  });
}

const _offline = 'offline';

Duration? _retryOnce(int retryCount, Object error) =>
    retryCount < 1 ? const Duration(milliseconds: 10) : null;

Future<void> _settle([Duration duration = Duration.zero]) =>
    Future<void>.delayed(duration);

/// Answers [answer] until [fails] is set.
class _Load {
  var loads = 0;
  var fails = false;
  String? answer = 'sermon';

  late final provider = FutureProvider<String?>((ref) async {
    loads += 1;
    if (fails) {
      throw _offline;
    }
    return answer;
  });
}
