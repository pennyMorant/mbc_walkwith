import '../../../../core/api/wire_enum.dart';
import '../../domain/giving_record.dart';
import 'giving_json_reader.dart';

const givingTransactionStatusWire = WireEnum(
  GivingTransactionStatus.values,
  _transactionStatusWireName,
);

String _transactionStatusWireName(GivingTransactionStatus status) =>
    switch (status) {
      GivingTransactionStatus.pending => 'pending',
      GivingTransactionStatus.succeeded => 'succeeded',
      GivingTransactionStatus.failed => 'failed',
      GivingTransactionStatus.refunded => 'refunded',
    };

const givingStatementStatusWire = WireEnum(
  GivingStatementStatus.values,
  _statementStatusWireName,
);

String _statementStatusWireName(GivingStatementStatus status) =>
    switch (status) {
      GivingStatementStatus.pending => 'pending',
      GivingStatementStatus.ready => 'ready',
      GivingStatementStatus.sent => 'sent',
      GivingStatementStatus.failed => 'failed',
    };

/// `memberGivingTransactionSchema` in `packages/api_contracts`: a member's
/// own gift without the finance view. The backend always sends every field.
class GivingTransactionDto {
  const GivingTransactionDto({
    required this.id,
    required this.amountCents,
    required this.currency,
    required this.category,
    required this.status,
    required this.givenAt,
  });

  factory GivingTransactionDto.fromJson(Map<String, Object?> json) {
    return GivingTransactionDto(
      id: readGivingString(json, 'id', allowEmpty: false),
      amountCents: readGivingNonNegativeInt(json, 'amountCents'),
      currency: readGivingString(json, 'currency', allowEmpty: false),
      category: readGivingString(json, 'category', allowEmpty: false),
      status: givingTransactionStatusWire.read(json, 'status'),
      givenAt: readGivingDateTime(json, 'givenAt'),
    );
  }

  final String id;
  final int amountCents;
  final String currency;
  final String category;
  final GivingTransactionStatus status;
  final DateTime givenAt;

  GivingTransaction toDomain() => GivingTransaction(
    id: id,
    amountCents: amountCents,
    currency: currency,
    category: category,
    status: status,
    givenAt: givenAt,
  );
}

class GivingStatementDto {
  const GivingStatementDto({
    required this.id,
    required this.taxYear,
    required this.totalAmountCents,
    required this.currency,
    required this.status,
    required this.downloadAvailable,
    required this.generatedAt,
  });

  factory GivingStatementDto.fromJson(Map<String, Object?> json) {
    final taxYear = readGivingInt(json, 'taxYear');
    if (taxYear < 2000 || taxYear > 2100) {
      throw const FormatException('taxYear must be between 2000 and 2100.');
    }
    return GivingStatementDto(
      id: readGivingString(json, 'id', allowEmpty: false),
      taxYear: taxYear,
      totalAmountCents: readGivingNonNegativeInt(json, 'totalAmountCents'),
      currency: readGivingString(
        json,
        'currency',
        allowEmpty: false,
        defaultValue: 'USD',
      ),
      status: givingStatementStatusWire.read(json, 'status'),
      downloadAvailable: readGivingBool(json, 'downloadAvailable'),
      generatedAt: readNullableGivingDateTime(json, 'generatedAt'),
    );
  }

  final String id;
  final int taxYear;
  final int totalAmountCents;
  final String currency;
  final GivingStatementStatus status;
  final bool downloadAvailable;
  final DateTime? generatedAt;

  GivingStatement toDomain() => GivingStatement(
    id: id,
    taxYear: taxYear,
    totalAmountCents: totalAmountCents,
    currency: currency,
    status: status,
    downloadAvailable: downloadAvailable,
    generatedAt: generatedAt,
  );
}

/// `memberGivingSummarySchema` in `packages/api_contracts`.
class GivingSummaryDto {
  const GivingSummaryDto({
    required this.year,
    required this.totalAmountCents,
    required this.transactionCount,
    required this.currency,
  });

  factory GivingSummaryDto.fromJson(Map<String, Object?> json) {
    final year = readGivingInt(json, 'year');
    if (year < 2000 || year > 2100) {
      throw const FormatException('year must be between 2000 and 2100.');
    }
    return GivingSummaryDto(
      year: year,
      totalAmountCents: readGivingNonNegativeInt(json, 'totalAmountCents'),
      transactionCount: readGivingNonNegativeInt(json, 'transactionCount'),
      currency: readGivingString(json, 'currency', allowEmpty: false),
    );
  }

  final int year;
  final int totalAmountCents;
  final int transactionCount;
  final String currency;

  GivingSummary toDomain() => GivingSummary(
    year: year,
    totalAmountCents: totalAmountCents,
    transactionCount: transactionCount,
    currency: currency,
  );
}

List<GivingTransaction> readGivingTransactionItems(
  Map<String, Object?> response,
) {
  return readGivingObjectList(readGivingData(response), 'items')
      .map(GivingTransactionDto.fromJson)
      .map((dto) => dto.toDomain())
      .toList(growable: false);
}

/// The totals of every gift the transactions request matches, which each of
/// its pages carries.
GivingSummary readGivingSummary(Map<String, Object?> response) {
  return GivingSummaryDto.fromJson(
    _readGivingObject(readGivingData(response), 'summary'),
  ).toDomain();
}

List<GivingStatement> readGivingStatementItems(Map<String, Object?> response) {
  return readGivingObjectList(readGivingData(response), 'items')
      .map(GivingStatementDto.fromJson)
      .map((dto) => dto.toDomain())
      .toList(growable: false);
}

Map<String, Object?> _readGivingObject(Map<String, Object?> json, String key) {
  final value = json[key];
  if (value is! Map<String, Object?>) {
    throw FormatException('$key must be an object.');
  }
  return value;
}
