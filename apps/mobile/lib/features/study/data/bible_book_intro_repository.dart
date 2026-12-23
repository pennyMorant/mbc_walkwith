import 'dart:convert';
import 'dart:ui';

import 'package:flutter/services.dart';

class BibleBookIntroRepository {
  BibleBookIntroRepository._();

  static final BibleBookIntroRepository instance = BibleBookIntroRepository._();

  static const String _assetPath = 'assets/bible_knowledge/book_intros.json';

  Map<String, Map<String, String>>? _cache;
  Future<Map<String, Map<String, String>>>? _pendingLoad;

  String? introSync(String bookId, Locale locale) {
    final cache = _cache;
    if (cache == null) {
      return null;
    }
    return _resolve(cache, bookId, locale);
  }

  Future<String?> loadIntro(String bookId, Locale locale) async {
    final data = await _ensureLoaded();
    return _resolve(data, bookId, locale);
  }

  Future<Map<String, Map<String, String>>> _ensureLoaded() {
    final existing = _cache;
    if (existing != null) {
      return Future.value(existing);
    }
    return _pendingLoad ??= _loadFromBundle().catchError((
      Object _,
      StackTrace _,
    ) {
      _pendingLoad = null;
      return const <String, Map<String, String>>{};
    });
  }

  Future<Map<String, Map<String, String>>> _loadFromBundle() async {
    final raw = await rootBundle.loadString(_assetPath);
    final decoded = jsonDecode(raw);
    if (decoded is! Map) {
      _cache = const <String, Map<String, String>>{};
      return _cache!;
    }

    final parsed = <String, Map<String, String>>{};
    for (final entry in decoded.entries) {
      final bookId = entry.key.toString();
      final value = entry.value;
      if (value is Map) {
        parsed[bookId] = {
          for (final langEntry in value.entries)
            if (langEntry.value != null)
              langEntry.key.toString(): langEntry.value.toString().trim(),
        };
      }
    }
    _cache = parsed;
    return parsed;
  }

  String? _resolve(
    Map<String, Map<String, String>> data,
    String bookId,
    Locale locale,
  ) {
    final entry = data[bookId];
    if (entry == null || entry.isEmpty) {
      return null;
    }
    final key = _localeKey(locale);
    final localized = entry[key];
    if (localized != null && localized.isNotEmpty) {
      return localized;
    }
    final fallback = entry['zh_Hans'] ?? entry['en'];
    return (fallback != null && fallback.isNotEmpty) ? fallback : null;
  }

  String _localeKey(Locale locale) {
    if (locale.languageCode == 'es') {
      return 'es';
    }
    if (locale.languageCode != 'zh') {
      return 'en';
    }
    if (locale.scriptCode == 'Hant') {
      return 'zh_Hant';
    }
    if (locale.scriptCode == 'Hans') {
      return 'zh_Hans';
    }
    return switch (locale.countryCode) {
      'TW' || 'HK' || 'MO' => 'zh_Hant',
      _ => 'zh_Hans',
    };
  }
}
