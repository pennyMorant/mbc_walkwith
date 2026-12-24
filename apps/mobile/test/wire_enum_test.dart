import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/core/api/wire_enum.dart';

import 'wire_enum_checks.dart';

enum _Color { lightBlue, red }

const _colorWire = WireEnum(_Color.values, _colorWireName);

String _colorWireName(_Color color) => switch (color) {
  _Color.lightBlue => 'light_blue',
  _Color.red => 'red',
};

void main() {
  test('reads only the wire names of the contract', () {
    expectWireContract(_colorWire, const {
      'light_blue': _Color.lightBlue,
      'red': _Color.red,
    });
    expect(_colorWire.read({'color': 'light_blue'}, 'color'), _Color.lightBlue);
    expectRejectsInvalidWireValues(
      (value) => _colorWire.read({'color': value}, 'color'),
    );
    expect(
      () => _colorWire.read(const {}, 'color'),
      throwsFormatException,
      reason: 'a missing required value',
    );
    expect(
      () => _colorWire.parse('lightBlue', field: 'color'),
      throwsFormatException,
      reason: 'the Dart name is not a wire name',
    );
  });

  test('tries a wire name without throwing for another value', () {
    expect(_colorWire.tryParse('light_blue'), _Color.lightBlue);
    expect(_colorWire.tryParse('red'), _Color.red);
    expect(_colorWire.tryParse('lightBlue'), isNull);
    expect(_colorWire.tryParse(''), isNull);
  });

  test('reads a missing or null optional value as null', () {
    expect(_colorWire.readNullable(const {}, 'color'), isNull);
    expect(_colorWire.readNullable({'color': null}, 'color'), isNull);
    expect(_colorWire.readNullable({'color': 'red'}, 'color'), _Color.red);
    expectRejectsInvalidWireValues(
      (value) => _colorWire.readNullable({'color': value}, 'color'),
      nullable: true,
    );
  });
}
