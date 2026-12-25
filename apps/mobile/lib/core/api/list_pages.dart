/// The rows to ask for when every page of a list is read: the most a page
/// of a member-facing list may hold.
const everyListPageSize = 100;

/// Every item of a paged list, following `data.nextCursor`
/// (`docs/api_standards.md`, section 11).
///
/// For a list the App shows or counts whole. An item that changed while the
/// list was read can come on two pages; it is kept once, where it came first.
/// A page that sends the reader back to one already read is a contract
/// failure.
Future<List<T>> readEveryListPage<T>({
  required Future<Map<String, Object?>> Function(String? cursor) fetchPage,
  required List<T> Function(Map<String, Object?> response) readItems,
  required String Function(T item) idOf,
}) async {
  final items = <T>[];
  final ids = <String>{};
  final cursors = <String>{};
  String? cursor;
  do {
    final response = await fetchPage(cursor);
    items.addAll(readItems(response).where((item) => ids.add(idOf(item))));
    cursor = nextListCursor(response);
    if (cursor != null && !cursors.add(cursor)) {
      throw const FormatException(
        'List nextCursor must move to the next page.',
      );
    }
  } while (cursor != null);
  return items;
}

/// The cursor of the page after a list response, null on the last page.
String? nextListCursor(Map<String, Object?> response) {
  final data = response['data'];
  if (data is! Map<String, Object?>) {
    throw const FormatException('List response data must be an object.');
  }
  final cursor = data['nextCursor'];
  if (cursor != null && (cursor is! String || cursor.isEmpty)) {
    throw const FormatException('List nextCursor must be a string or null.');
  }
  return cursor as String?;
}

/// [path] with the query of one page: the first, or the one after [cursor].
String listPagePath(
  String path, {
  int limit = everyListPageSize,
  String? cursor,
}) {
  final query = Uri(queryParameters: {'limit': '$limit', 'cursor': ?cursor})
      .query;
  return '$path?$query';
}
