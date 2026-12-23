/// `givingTransactionStatusSchema` in `packages/api_contracts`.
enum GivingTransactionStatus { pending, succeeded, failed, refunded }

class GivingTransaction {
  const GivingTransaction({
    required this.id,
    required this.amountCents,
    required this.currency,
    required this.category,
    required this.status,
    required this.givenAt,
  });

  final String id;
  final int amountCents;
  final String currency;
  final String category;
  final GivingTransactionStatus status;
  final DateTime givenAt;
}

/// `givingStatementStatusSchema` in `packages/api_contracts`.
enum GivingStatementStatus { pending, ready, sent, failed }

class GivingStatement {
  const GivingStatement({
    required this.id,
    required this.taxYear,
    required this.totalAmountCents,
    required this.currency,
    required this.status,
    required this.downloadAvailable,
    required this.generatedAt,
  });

  final String id;
  final int taxYear;
  final int totalAmountCents;
  final String currency;
  final GivingStatementStatus status;

  /// Whether the member may export this statement. The backend owns this
  /// rule and sends it as `downloadAvailable`; the App does not derive it
  /// from [status].
  final bool downloadAvailable;
  final DateTime? generatedAt;
}

class GivingSummary {
  const GivingSummary({
    required this.year,
    required this.totalAmountCents,
    required this.transactionCount,
    required this.currency,
  });

  final int year;
  final int totalAmountCents;
  final int transactionCount;
  final String currency;
}

class GivingOverview {
  const GivingOverview({
    required this.transactions,
    required this.summary,
    required this.statements,
  });

  final List<GivingTransaction> transactions;
  final GivingSummary summary;
  final List<GivingStatement> statements;
}

/// `givingFundStatusSchema` in `packages/api_contracts`.
enum GivingFundStatus { draft, active, paused, archived }

class GivingFund {
  const GivingFund({
    required this.id,
    required this.code,
    required this.name,
    required this.description,
    required this.status,
    required this.targetAmountCents,
    required this.sort,
  });

  final String id;
  final String code;
  final String name;
  final String description;
  final GivingFundStatus status;
  final int? targetAmountCents;
  final int sort;
}

class GivingCheckoutSession {
  const GivingCheckoutSession({
    required this.checkoutSessionId,
    required this.checkoutUrl,
    required this.transactionId,
  });

  final String checkoutSessionId;
  final String checkoutUrl;
  final String transactionId;
}

class GivingStatementExport {
  const GivingStatementExport({
    required this.filename,
    required this.contentType,
    required this.csv,
    this.pdfBase64,
  });

  final String filename;
  final String contentType;
  final String csv;
  final String? pdfBase64;
}
