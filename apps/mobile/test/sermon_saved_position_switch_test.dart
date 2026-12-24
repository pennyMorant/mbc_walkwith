import 'dart:async';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/core/identity/local_account_key.dart';
import 'package:mbc_walkwith/features/sermons/application/sermon_progress_providers.dart';
import 'package:mbc_walkwith/features/sermons/data/sermon_progress_repository.dart';

/// A sermon card's saved position is the account's own: after a sign-in
/// change, the previous account's position does not show while the new
/// account's local store answers.
void main() {
  test(
    'the previous account\'s position does not show after a switch',
    () async {
      var account = 'member:a';
      final positions = _Positions(() => account);
      final container = ProviderContainer.test(
        overrides: [
          sermonProgressRepositoryProvider.overrideWithValue(positions),
          localAccountKeyProvider.overrideWith((ref) async => account),
        ],
      );
      container.listen(sermonSavedPositionProvider('sermon-1'), (_, _) {});
      await _settle();
      expect(
        container.read(sermonSavedPositionProvider('sermon-1')),
        const Duration(minutes: 6),
      );

      account = 'member:b';
      container.invalidate(localAccountKeyProvider);
      await _settle();

      expect(positions.watched.last, 'member:b');
      expect(
        container.read(sermonSavedPositionProvider('sermon-1')),
        Duration.zero,
      );

      positions.memberB.add(const Duration(minutes: 2));
      await _settle();
      expect(
        container.read(sermonSavedPositionProvider('sermon-1')),
        const Duration(minutes: 2),
      );
    },
  );
}

Future<void> _settle() async {
  for (var turn = 0; turn < 10; turn += 1) {
    await Future<void>.delayed(Duration.zero);
  }
}

/// Member A's store has a position at once; member B's answers when the
/// test adds one.
class _Positions implements SermonProgressRepository {
  _Positions(this._account);

  final String Function() _account;
  final memberB = StreamController<Duration>.broadcast();
  final watched = <String>[];

  @override
  Stream<Duration> watchSavedPosition(String sermonId) {
    final account = _account();
    watched.add(account);
    return account == 'member:a'
        ? Stream.value(const Duration(minutes: 6))
        : memberB.stream;
  }

  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}
