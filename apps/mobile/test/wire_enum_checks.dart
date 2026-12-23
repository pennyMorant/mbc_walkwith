import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/core/api/wire_enum.dart';

/// Values outside every contract enum: unknown, wrong case, empty and
/// non-string.
const invalidWireValues = <Object?>['unknown_value', 'PUBLIC', '', 1, true];

/// Checks that [wire] maps each wire name of [contract] to its enum value
/// and back, and that [contract] covers every enum value.
void expectWireContract<T extends Enum>(
  WireEnum<T> wire,
  Map<String, T> contract,
) {
  expect(contract.values, unorderedEquals(wire.values));
  for (final entry in contract.entries) {
    expect(wire.wireName(entry.value), entry.key);
    expect(wire.parse(entry.key, field: 'value'), entry.value);
  }
}

/// Expects [read] to throw a [FormatException] for every invalid wire
/// value, and for null unless the field is [nullable].
void expectRejectsInvalidWireValues(
  Object? Function(Object? value) read, {
  bool nullable = false,
}) {
  for (final value in [...invalidWireValues, if (!nullable) null]) {
    expect(() => read(value), throwsFormatException, reason: '$value');
  }
}
