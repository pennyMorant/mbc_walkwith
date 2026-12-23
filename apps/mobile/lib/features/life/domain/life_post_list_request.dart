class LifePostListRequest {
  const LifePostListRequest({
    this.limit = 20,
    this.offset = 0,
    this.loadAll = false,
    this.query,
    this.from,
    this.to,
    this.memberStateRequired = false,
  });

  final int limit;
  final int offset;
  final bool loadAll;
  final String? query;
  final DateTime? from;
  final DateTime? to;

  /// The screen shows the member's own state of each post, such as their
  /// event registrations. The offline cache holds content only, so it cannot
  /// stand in when the backend is unreachable: the request fails instead of
  /// showing posts without that state.
  final bool memberStateRequired;

  bool get isDefault =>
      limit == 20 &&
      offset == 0 &&
      !loadAll &&
      (query == null || query!.trim().isEmpty) &&
      from == null &&
      to == null;

  bool get isUnfiltered =>
      (query == null || query!.trim().isEmpty) && from == null && to == null;

  bool get canReplaceCache => isUnfiltered && offset == 0 && loadAll;

  Map<String, String> toQueryParameters() {
    return {
      'limit': '$limit',
      'offset': '$offset',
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
            offset == other.offset &&
            loadAll == other.loadAll &&
            query == other.query &&
            from == other.from &&
            to == other.to &&
            memberStateRequired == other.memberStateRequired;
  }

  @override
  int get hashCode =>
      Object.hash(limit, offset, loadAll, query, from, to, memberStateRequired);

  LifePostListRequest page(int nextOffset) => LifePostListRequest(
    limit: limit,
    offset: nextOffset,
    loadAll: loadAll,
    query: query,
    from: from,
    to: to,
    memberStateRequired: memberStateRequired,
  );
}
