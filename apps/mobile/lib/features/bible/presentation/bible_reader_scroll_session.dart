import 'dart:async';

import 'package:flutter/material.dart';

import '../domain/bible_reading_source.dart';
import '../domain/bible_verse.dart';

class BibleReaderScrollSession extends ChangeNotifier {
  BibleReaderScrollSession({
    required this.isMounted,
    required this.readOffset,
    required this.saveOffset,
    required BibleReadingSource readingSource,
  }) : _readingSource = readingSource {
    controller.addListener(_handleScroll);
  }

  final bool Function() isMounted;

  /// Reads and saves the offset of one translation's chapter, keyed like
  /// `kjv:JHN:3`.
  final double? Function(String passageKey) readOffset;
  final Future<void> Function(String passageKey, double offset) saveOffset;

  /// Only personal reading saves where a chapter was scrolled to.
  BibleReadingSource _readingSource;

  final ScrollController controller = ScrollController();
  final _verseKeys = <String, GlobalKey>{};
  Timer? _saveScrollOffsetTimer;
  Timer? _clearHighlightTimer;
  String? _activeScrollOffsetKey;
  String? _restoredScrollOffsetKey;
  String? _scrolledTargetVerseId;

  /// The offset last seen while the list was attached. The list detaches
  /// before this session is disposed, so the final save relies on it.
  double? _lastOffset;

  String? highlightedVerseId;

  GlobalKey verseKey(String verseId) {
    return _verseKeys.putIfAbsent(verseId, GlobalKey.new);
  }

  /// Follows the reader to another [readingSource]: the chapter so far is
  /// saved, or not, by its old source, and the next one starts afresh.
  void updateReadingSource(BibleReadingSource readingSource) {
    if (readingSource == _readingSource) return;
    unawaited(saveCurrentScrollOffset());
    _readingSource = readingSource;
    _activeScrollOffsetKey = null;
    _lastOffset = null;
  }

  void resetRouteState() {
    _restoredScrollOffsetKey = null;
    _scrolledTargetVerseId = null;
    highlightedVerseId = null;
    _notify();
  }

  void syncScrollOffsetKey({
    required String translationId,
    required String bookId,
    required int chapter,
  }) {
    final nextKey = '$translationId:$bookId:$chapter';
    if (_activeScrollOffsetKey == nextKey) {
      return;
    }

    unawaited(saveCurrentScrollOffset());
    _activeScrollOffsetKey = nextKey;
    _restoredScrollOffsetKey = null;
    _lastOffset = null;
  }

  void restoreScrollOffsetIfNeeded({
    required bool restoreScrollOffset,
    required String? targetVerseId,
  }) {
    if (!restoreScrollOffset || targetVerseId != null) {
      return;
    }

    final key = _activeScrollOffsetKey;
    if (key == null || _restoredScrollOffsetKey == key) {
      return;
    }

    _restoredScrollOffsetKey = key;
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (!isMounted() || !controller.hasClients) {
        return;
      }

      final savedOffset = readOffset(key);
      if (savedOffset == null || savedOffset <= 0) {
        return;
      }

      final maxOffset = controller.position.maxScrollExtent;
      final targetOffset = savedOffset.clamp(0, maxOffset).toDouble();
      if (targetOffset <= 0) {
        return;
      }

      controller.jumpTo(targetOffset);
    });
  }

  void scrollToTargetVerseIfNeeded({
    required String? targetVerseId,
    required List<BibleVerse> verses,
  }) {
    if (targetVerseId == null || _scrolledTargetVerseId == targetVerseId) {
      return;
    }

    final verseIds = verses.map((verse) => verse.id).toSet();
    _verseKeys.removeWhere((verseId, _) => !verseIds.contains(verseId));
    if (!verseIds.contains(targetVerseId)) {
      return;
    }

    _scrolledTargetVerseId = targetVerseId;
    WidgetsBinding.instance.addPostFrameCallback((_) {
      unawaited(scrollToTargetVerse(targetVerseId));
    });
  }

  Future<void> scrollToTargetVerse(String verseId) async {
    if (!isMounted()) {
      return;
    }

    final targetContext = _verseKeys[verseId]?.currentContext;
    if (targetContext == null) {
      return;
    }

    await Scrollable.ensureVisible(
      targetContext,
      duration: const Duration(milliseconds: 360),
      curve: Curves.easeOutCubic,
      alignment: 0.18,
    );

    if (!isMounted()) {
      return;
    }

    _clearHighlightTimer?.cancel();
    highlightedVerseId = verseId;
    _notify();
    _clearHighlightTimer = Timer(const Duration(seconds: 3), () {
      if (!isMounted()) {
        return;
      }
      highlightedVerseId = null;
      _notify();
    });
  }

  /// Saves the chapter's current offset, for personal reading only.
  Future<void> saveCurrentScrollOffset() async {
    final key = _activeScrollOffsetKey;
    final offset = controller.hasClients ? controller.offset : _lastOffset;
    if (!_readingSource.countsAsPersonalProgress ||
        key == null ||
        offset == null) {
      return;
    }

    await saveOffset(key, offset);
  }

  /// The first of [verses] in view. The list's own bounds decide: a reading
  /// plan banner above it and the controls below it take part of the screen.
  int? firstVisibleVerseIndex(List<BibleVerse> verses) {
    if (!isMounted() || !controller.hasClients) {
      return null;
    }
    final list = controller.position.context.storageContext.findRenderObject();
    if (list is! RenderBox) {
      return null;
    }
    final topEdge = list.localToGlobal(Offset.zero).dy;
    final bottomEdge = topEdge + list.size.height - 24;
    for (var index = 0; index < verses.length; index += 1) {
      final verseContext = _verseKeys[verses[index].id]?.currentContext;
      final renderObject = verseContext?.findRenderObject();
      if (renderObject is! RenderBox || !renderObject.hasSize) {
        continue;
      }

      final top = renderObject.localToGlobal(Offset.zero).dy;
      final bottom = top + renderObject.size.height;
      if (bottom > topEdge && top < bottomEdge) {
        return index;
      }
    }

    return null;
  }

  Future<void> bringVerseIntoView(String verseId) async {
    if (!isMounted()) {
      return;
    }
    final targetContext = _verseKeys[verseId]?.currentContext;
    if (targetContext == null) {
      return;
    }

    await Scrollable.ensureVisible(
      targetContext,
      duration: const Duration(milliseconds: 320),
      curve: Curves.easeOutCubic,
      alignment: 0.28,
    );
  }

  @override
  void dispose() {
    unawaited(saveCurrentScrollOffset());
    _saveScrollOffsetTimer?.cancel();
    _clearHighlightTimer?.cancel();
    controller.dispose();
    super.dispose();
  }

  void _handleScroll() {
    if (controller.hasClients) {
      _lastOffset = controller.offset;
    }
    _saveScrollOffsetTimer?.cancel();
    _saveScrollOffsetTimer = Timer(
      const Duration(milliseconds: 300),
      () => unawaited(saveCurrentScrollOffset()),
    );
  }

  void _notify() {
    if (isMounted()) {
      notifyListeners();
    }
  }
}
