class SermonListRequest {
  const SermonListRequest({
    this.limit = 50,
    this.offset = 0,
    this.cursor,
    this.query,
    this.speaker,
    this.series,
    this.topic,
    this.from,
    this.to,
  });

  /// The sermons tab's list. A search or filter looks across all dates. Without
  /// one, a chosen month ([monthFrom] to [monthTo]) lists that month's
  /// sermons; with no month the tab lists the [recentLimit] newest sermons,
  /// which the backend returns first (it orders by sermon date).
  factory SermonListRequest.forTab({
    String query = '',
    String? speaker,
    String? series,
    String? topic,
    DateTime? monthFrom,
    DateTime? monthTo,
  }) {
    final searchOrFilter = SermonListRequest(
      query: query,
      speaker: speaker,
      series: series,
      topic: topic,
    );
    if (searchOrFilter.hasActiveSearchOrFilter) {
      return searchOrFilter;
    }
    if (monthFrom == null || monthTo == null) {
      return searchOrFilter.copyWith(limit: recentLimit);
    }
    return searchOrFilter.copyWith(from: monthFrom, to: monthTo);
  }

  /// How many sermons the tab lists before a month is chosen.
  static const recentLimit = 4;

  final int limit;
  final int offset;
  final String? cursor;
  final String? query;
  final String? speaker;
  final String? series;
  final String? topic;
  final DateTime? from;
  final DateTime? to;

  bool get isDefault =>
      limit == 50 &&
      offset == 0 &&
      !_hasValue(cursor) &&
      !hasActiveSearchOrFilter &&
      from == null &&
      to == null;

  bool get hasDiscoveryFilters =>
      _hasValue(speaker) || _hasValue(series) || _hasValue(topic);

  bool get hasActiveSearchOrFilter => _hasValue(query) || hasDiscoveryFilters;

  /// The tab's newest sermons, before any month, search or filter is chosen.
  bool get isRecent =>
      limit == recentLimit &&
      offset == 0 &&
      !_hasValue(cursor) &&
      !hasActiveSearchOrFilter &&
      from == null &&
      to == null;

  bool get canRefreshCache =>
      offset == 0 && !_hasValue(cursor) && !hasActiveSearchOrFilter;

  SermonListRequest copyWith({
    int? limit,
    int? offset,
    String? cursor,
    String? query,
    String? speaker,
    String? series,
    String? topic,
    DateTime? from,
    DateTime? to,
  }) {
    return SermonListRequest(
      limit: limit ?? this.limit,
      offset: offset ?? this.offset,
      cursor: cursor ?? this.cursor,
      query: query ?? this.query,
      speaker: speaker ?? this.speaker,
      series: series ?? this.series,
      topic: topic ?? this.topic,
      from: from ?? this.from,
      to: to ?? this.to,
    );
  }

  Map<String, String> toQueryParameters() {
    return {
      'limit': '$limit',
      if (offset > 0) 'offset': '$offset',
      if (_hasValue(cursor)) 'cursor': cursor!.trim(),
      if (_hasValue(query)) 'query': query!.trim(),
      if (_hasValue(speaker)) 'speaker': speaker!.trim(),
      if (_hasValue(series)) 'series': series!.trim(),
      if (_hasValue(topic)) 'topic': topic!.trim(),
      if (from != null) 'from': from!.toUtc().toIso8601String(),
      if (to != null) 'to': to!.toUtc().toIso8601String(),
    };
  }

  @override
  bool operator ==(Object other) {
    return identical(this, other) ||
        other is SermonListRequest &&
            runtimeType == other.runtimeType &&
            limit == other.limit &&
            offset == other.offset &&
            cursor == other.cursor &&
            query == other.query &&
            speaker == other.speaker &&
            series == other.series &&
            topic == other.topic &&
            from == other.from &&
            to == other.to;
  }

  @override
  int get hashCode => Object.hash(
    limit,
    offset,
    cursor,
    query,
    speaker,
    series,
    topic,
    from,
    to,
  );
}

bool _hasValue(String? value) => value != null && value.trim().isNotEmpty;
