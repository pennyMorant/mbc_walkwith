import '../../../../core/api/wire_enum.dart';
import '../../domain/giving_record.dart';
import 'giving_json_reader.dart';

const givingFundStatusWire = WireEnum(
  GivingFundStatus.values,
  _fundStatusWireName,
);

String _fundStatusWireName(GivingFundStatus status) => switch (status) {
  GivingFundStatus.draft => 'draft',
  GivingFundStatus.active => 'active',
  GivingFundStatus.paused => 'paused',
  GivingFundStatus.archived => 'archived',
};

class GivingFundDto {
  const GivingFundDto({
    required this.id,
    required this.code,
    required this.name,
    required this.description,
    required this.status,
    required this.targetAmountCents,
    required this.sort,
  });

  factory GivingFundDto.fromJson(Map<String, Object?> json) {
    return GivingFundDto(
      id: readGivingString(json, 'id', allowEmpty: false),
      code: readGivingString(json, 'code', allowEmpty: false),
      name: readGivingString(json, 'name', allowEmpty: false),
      description: readGivingString(json, 'description', defaultValue: ''),
      status: givingFundStatusWire.read(json, 'status'),
      targetAmountCents: readNullableGivingNonNegativeInt(
        json,
        'targetAmountCents',
      ),
      sort: readGivingInt(json, 'sort', defaultValue: 0),
    );
  }

  final String id;
  final String code;
  final String name;
  final String description;
  final GivingFundStatus status;
  final int? targetAmountCents;
  final int sort;

  GivingFund toDomain() => GivingFund(
    id: id,
    code: code,
    name: name,
    description: description,
    status: status,
    targetAmountCents: targetAmountCents,
    sort: sort,
  );
}

List<GivingFund> readActiveGivingFunds(Map<String, Object?> response) {
  final funds = readGivingObjectList(
    readGivingData(response),
    'items',
  ).map(GivingFundDto.fromJson).toList(growable: false);
  if (funds.any((fund) => fund.status != GivingFundStatus.active)) {
    throw const FormatException(
      'Active giving funds response contains an inactive fund.',
    );
  }
  return funds.map((dto) => dto.toDomain()).toList(growable: false);
}
