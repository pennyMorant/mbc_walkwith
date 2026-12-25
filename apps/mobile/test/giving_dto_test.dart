import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/features/giving/data/dto/giving_checkout_dto.dart';
import 'package:mbc_walkwith/features/giving/data/dto/giving_fund_dto.dart';
import 'package:mbc_walkwith/features/giving/data/dto/giving_record_dto.dart';
import 'package:mbc_walkwith/features/giving/domain/giving_record.dart';

import 'wire_enum_checks.dart';

void main() {
  group('giving DTO boundary', () {
    test('maps valid financial responses without fallback values', () {
      final transactionsResponse = {
        'data': {
          'items': [_transactionJson],
          'summary': _summaryJson,
        },
      };
      final transaction = readGivingTransactionItems(
        transactionsResponse,
      ).single;
      final summary = readGivingSummary(transactionsResponse);
      final statement = readGivingStatementItems({
        'data': {
          'items': [_statementJson],
        },
      }).single;

      expect(transaction.id, 'giving-1');
      expect(transaction.givenAt.year, 2026);
      expect(summary.totalAmountCents, 5000);
      expect(statement.status, GivingStatementStatus.ready);
      expect(statement.downloadAvailable, isTrue);
    });

    test('maps every statement status and the backend download rule', () {
      const statuses = {
        'pending': GivingStatementStatus.pending,
        'ready': GivingStatementStatus.ready,
        'sent': GivingStatementStatus.sent,
        'failed': GivingStatementStatus.failed,
      };
      for (final entry in statuses.entries) {
        final statement = GivingStatementDto.fromJson({
          ..._statementJson,
          'status': entry.key,
          'downloadAvailable': false,
        }).toDomain();
        expect(statement.status, entry.value);
        expect(statement.downloadAvailable, isFalse);
      }
    });

    test('rejects statements outside the contract', () {
      for (final status in ['requires_review', 'READY', '', null]) {
        expect(
          () => GivingStatementDto.fromJson({
            ..._statementJson,
            'status': status,
          }),
          throwsFormatException,
          reason: '$status',
        );
      }
      expect(
        () => GivingStatementDto.fromJson(
          {..._statementJson}..remove('downloadAvailable'),
        ),
        throwsFormatException,
      );
      expect(
        () => GivingStatementDto.fromJson({
          ..._statementJson,
          'downloadAvailable': 'true',
        }),
        throwsFormatException,
      );
    });

    test('maps every transaction status in the contract', () {
      const statuses = {
        'pending': GivingTransactionStatus.pending,
        'succeeded': GivingTransactionStatus.succeeded,
        'failed': GivingTransactionStatus.failed,
        'refunded': GivingTransactionStatus.refunded,
      };
      expectWireContract(givingTransactionStatusWire, statuses);

      for (final entry in statuses.entries) {
        final transaction = GivingTransactionDto.fromJson({
          ..._transactionJson,
          'status': entry.key,
        }).toDomain();
        expect(transaction.status, entry.value);
      }
    });

    test('rejects a transaction with a missing identity or invalid status', () {
      expect(
        () => GivingTransactionDto.fromJson({..._transactionJson, 'id': ''}),
        throwsFormatException,
      );
      // The member view always carries the currency; none is assumed.
      expect(
        () => GivingTransactionDto.fromJson(
          {..._transactionJson}..remove('currency'),
        ),
        throwsFormatException,
      );
      expectRejectsInvalidWireValues(
        (value) => GivingTransactionDto.fromJson({
          ..._transactionJson,
          'status': value,
        }),
      );
    });

    test('maps every fund status and reads only active funds', () {
      const statuses = {
        'draft': GivingFundStatus.draft,
        'active': GivingFundStatus.active,
        'paused': GivingFundStatus.paused,
        'archived': GivingFundStatus.archived,
      };
      expectWireContract(givingFundStatusWire, statuses);

      for (final entry in statuses.entries) {
        final fund = {..._fundJson, 'status': entry.key};
        expect(GivingFundDto.fromJson(fund).toDomain().status, entry.value);
        List<GivingFund> read() => readActiveGivingFunds({
          'data': {
            'items': [fund],
          },
        });
        if (entry.value == GivingFundStatus.active) {
          expect(read().single.status, GivingFundStatus.active);
        } else {
          expect(read, throwsFormatException, reason: entry.key);
        }
      }
      expectRejectsInvalidWireValues(
        (value) => GivingFundDto.fromJson({..._fundJson, 'status': value}),
      );
    });

    test('rejects invalid financial dates and negative amounts', () {
      expect(
        () => GivingTransactionDto.fromJson({
          ..._transactionJson,
          'givenAt': 'not-a-date',
        }),
        throwsFormatException,
      );
      expect(
        () => GivingStatementDto.fromJson({
          ..._statementJson,
          'totalAmountCents': -1,
        }),
        throwsFormatException,
      );
    });

    test('rejects inactive funds from the member active-fund endpoint', () {
      expect(
        () => readActiveGivingFunds({
          'data': {
            'items': [
              {..._fundJson, 'status': 'paused'},
            ],
          },
        }),
        throwsFormatException,
      );
    });

    test('rejects malformed checkout and export payloads', () {
      expect(
        () => readGivingCheckoutSession({
          'data': {
            'checkoutSessionId': 'cs_test_1',
            'checkoutUrl': 'not-a-url',
            'transactionId': 'giving-pending-1',
          },
        }),
        throwsFormatException,
      );
      expect(
        () => readGivingStatementExport({
          'data': {
            'filename': 'giving-statement-2025.csv',
            'contentType': 'text/csv',
            'csv': '',
            'pdfBase64': 42,
          },
        }),
        throwsFormatException,
      );
    });
  });
}

/// `memberGivingTransactionSchema`: exactly the fields a member reads.
const _transactionJson = {
  'id': 'giving-1',
  'amountCents': 5000,
  'currency': 'USD',
  'category': 'offering',
  'status': 'succeeded',
  'givenAt': '2026-05-10T18:30:00.000Z',
};

/// `memberGivingSummarySchema`.
const _summaryJson = {
  'year': 2026,
  'totalAmountCents': 5000,
  'transactionCount': 1,
  'currency': 'USD',
};

const _statementJson = {
  'id': 'statement-2025',
  'taxYear': 2025,
  'totalAmountCents': 8000,
  'currency': 'USD',
  'status': 'ready',
  'downloadAvailable': true,
  'generatedAt': '2026-01-15T00:00:00.000Z',
};

const _fundJson = {
  'id': 'fund-offering',
  'code': 'offering',
  'name': 'General Offering',
  'description': 'General church offering.',
  'status': 'active',
  'targetAmountCents': null,
  'sort': 10,
};
