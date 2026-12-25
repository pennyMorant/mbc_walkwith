class LifePostListRequest {
  const LifePostListRequest({
    this.limit = 20,
    this.loadAll = false,
    this.query,
    this.from,
    this.to,
  });

  final int limit;
  final bool loadAll;
  final String? query;
  final DateTime? from;
  final DateTime? to;

  bool get isDefault =>
      limit == 20 &&
      !loadAll &&
      (query == null || query!.trim().isEmpty) &&
      from == null &&
      to == null;

  /// The answer holds every post of the period, so a cached post of that
  /// period it lacks is gone.
  bool get isComplete => loadAll && (query == null || query!.trim().isEmpty);

  Map<String, String> toQueryParameters() {
    return {
      'limit': '$limit',
      if (query != null && query!.trim().isNotEmpty) 'query': query!.trim(),
      if (from != null) 'from': from!.toUtc().toIso8601String(),
      if (to != null) 'to': to!.toUtc().toIso8601String(),
    };
  }

  @override
  bool operator ==(Object other) {
    return identical(this, other) ||
        other is LifePostListRequest &&
            runtimeType == other.runtimeType &&
            limit == other.limit &&
            loadAll == other.loadAll &&
            query == other.query &&
            from == other.from &&
            to == other.to;
  }

  @override
  int get hashCode => Object.hash(limit, loadAll, query, from, to);
}
