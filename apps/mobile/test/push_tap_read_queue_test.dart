import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/features/notifications/data/push_tap_read_queue.dart';
import 'package:shared_preferences/shared_preferences.dart';

/// The read marks of tapped member pushes that got no answer, kept on the
/// device per account.
void main() {
  final tappedAt = DateTime.utc(2026, 7, 14, 12);

  /// A queue on the device storage a test start left, at [now].
  Future<PushTapReadQueue> queueAt(DateTime now) async {
    SharedPreferences.resetStatic();
    return PushTapReadQueue(
      preferences: await SharedPreferences.getInstance(),
      now: () => now,
    );
  }

  setUp(() => SharedPreferences.setMockInitialValues({}));

  test('keeps each account\'s marks apart, oldest first', () async {
    final queue = await queueAt(tappedAt);
    await queue.add('member:member-1', 'item-1');
    await queue.add('member:member-2', 'item-9');
    await queue.add('member:member-1', 'item-2');
    // Queued again: still one mark.
    await queue.add('member:member-1', 'item-1');

    final restarted = await queueAt(tappedAt);
    expect(restarted.itemIds('member:member-1'), ['item-1', 'item-2']);
    expect(restarted.itemIds('member:member-2'), ['item-9']);
    expect(restarted.itemIds('guest'), isEmpty);

    await restarted.remove('member:member-1', 'item-1');
    expect(restarted.itemIds('member:member-1'), ['item-2']);
    expect(restarted.itemIds('member:member-2'), ['item-9']);
  });

  test('drops a mark 30 days after its tap', () async {
    final queue = await queueAt(tappedAt);
    await queue.add('member:member-1', 'item-1');
    final later = await queueAt(tappedAt.add(const Duration(days: 20)));
    await later.add('member:member-1', 'item-2');
    // Queued again later: the mark still counts from its tap.
    await later.add('member:member-1', 'item-1');

    final day29 = await queueAt(tappedAt.add(const Duration(days: 29)));
    expect(day29.itemIds('member:member-1'), ['item-1', 'item-2']);

    final day31 = await queueAt(tappedAt.add(const Duration(days: 31)));
    expect(day31.itemIds('member:member-1'), ['item-2']);
    await day31.dropExpired();
    final stored = (await SharedPreferences.getInstance()).getStringList(
      PushTapReadQueue.storageKey,
    );
    expect(stored, hasLength(1));

    final day51 = await queueAt(tappedAt.add(const Duration(days: 51)));
    await day51.dropExpired();
    expect(day51.itemIds('member:member-1'), isEmpty);
    expect(
      (await SharedPreferences.getInstance()).containsKey(
        PushTapReadQueue.storageKey,
      ),
      isFalse,
    );
  });

  test('skips a damaged entry and still sends the others', () async {
    SharedPreferences.setMockInitialValues({
      PushTapReadQueue.storageKey: [
        '{"accountKey":"member:member-1","itemId":"item-1",'
            '"queuedAt":"2026-07-14T12:00:00.000Z"}',
        'not json',
        '{"accountKey":"member:member-1","itemId":"item-2",'
            '"queuedAt":"not a date"}',
        '{"accountKey":"member:member-1","itemId":7,'
            '"queuedAt":"2026-07-14T12:00:00.000Z"}',
      ],
    });
    final queue = await queueAt(tappedAt);

    expect(queue.itemIds('member:member-1'), ['item-1']);
  });
}
