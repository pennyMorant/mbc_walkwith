import 'dart:convert';

import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/api/api_client.dart';
import '../../../core/api/api_error.dart';
import '../../../core/config/app_config.dart';
import 'bible_knowledge_language.dart';
import 'dto/bible_knowledge_envelope.dart';
import '../domain/bible_place.dart';

final biblePlacesRepositoryProvider = Provider<BiblePlacesRepository>((ref) {
  final assetRepository = AssetBiblePlacesRepository();
  final config = ref.watch(appConfigProvider);
  if (config.useMockRemoteData) {
    return assetRepository;
  }
  return RemoteFirstBiblePlacesRepository(
    apiClient: ref.watch(apiClientProvider),
    assetRepository: assetRepository,
  );
});

/// Kept alive: public reference data, one entry per Bible translation, that
/// every reader chapter matches against. Dropping it would fetch it from the
/// API again on each visit to the reader.
final biblePlacesProvider = FutureProvider.family<List<BiblePlace>, String>((
  ref,
  translationId,
) {
  return ref.watch(biblePlacesRepositoryProvider).getPlaces(translationId);
});

abstract class BiblePlacesRepository {
  Future<List<BiblePlace>> getPlaces(String translationId);
}

class AssetBiblePlacesRepository implements BiblePlacesRepository {
  AssetBiblePlacesRepository({AssetBundle? assetBundle})
    : assetBundle = assetBundle ?? rootBundle;

  final AssetBundle assetBundle;

  @override
  Future<List<BiblePlace>> getPlaces(String translationId) async {
    final language = BibleKnowledgeLanguage.forTranslation(translationId);
    if (language == null) {
      return const [];
    }
    final raw = await assetBundle.loadString(
      'assets/bible_knowledge/places.json',
    );
    final rows = (jsonDecode(raw) as List<Object?>)
        .cast<Map<String, Object?>>();

    return rows
        .map((row) => _placeFromJson(row, translationId, language))
        .toList();
  }
}

class RemoteFirstBiblePlacesRepository implements BiblePlacesRepository {
  const RemoteFirstBiblePlacesRepository({
    required this.apiClient,
    required this.assetRepository,
  });

  final ApiClient apiClient;
  final BiblePlacesRepository assetRepository;

  @override
  Future<List<BiblePlace>> getPlaces(String translationId) async {
    final language = BibleKnowledgeLanguage.forTranslation(translationId);
    if (language == null) {
      return const [];
    }
    try {
      return await _fetchRemotePlaces(translationId, language);
    } on ApiError {
      // Fall back to bundled knowledge when the backend is unavailable.
      return assetRepository.getPlaces(translationId);
    }
  }

  Future<List<BiblePlace>> _fetchRemotePlaces(
    String translationId,
    BibleKnowledgeLanguage language,
  ) async {
    final query = Uri(
      queryParameters: {
        'type': 'place',
        'translationId': translationId,
        'locale': language.locale,
        'limit': '100',
      },
    ).query;
    final response = await apiClient.getJsonMap('/bible-knowledge?$query');
    return readBibleKnowledgeItems(
      response,
      expectedType: 'place',
      translationId: translationId,
    ).map((json) => _placeFromApiJson(json, language)).toList(growable: false);
  }
}

BiblePlace _placeFromJson(
  Map<String, Object?> row,
  String translationId,
  BibleKnowledgeLanguage language,
) {
  final localeSuffix = language.fieldSuffix;
  final aliasesByTranslation =
      (row['aliases'] as Map<String, Object?>?) ?? const {};
  final rawAliases =
      (aliasesByTranslation[translationId] as List<Object?>?) ?? const [];
  final aliases = rawAliases.cast<String>().toList(growable: false);
  final verseAliases = _localizedVerseAliases(row, translationId);
  final description = row['description$localeSuffix'] as String;
  final summary = (row['summary$localeSuffix'] as String?) ?? description;
  final sections = _localizedSections(
    row: row,
    language: language,
    fallbackBody: description,
  );

  return BiblePlace(
    id: row['id'] as String,
    name: row['name$localeSuffix'] as String,
    category: row['category$localeSuffix'] as String,
    summary: summary,
    description: description,
    sections: sections,
    aliases: aliases,
    verseAliases: verseAliases,
  );
}

BiblePlace _placeFromApiJson(
  Map<String, Object?> row,
  BibleKnowledgeLanguage language,
) {
  final description = (row['description'] as String?) ?? '';
  final summary = (row['summary'] as String?) ?? description;
  final sections = _sectionsFromApiJson(
    row['sections'],
    language: language,
    fallbackBody: description,
  );
  return BiblePlace(
    id: row['id'] as String? ?? '',
    name: row['name'] as String? ?? '',
    category: row['category'] as String? ?? '',
    summary: summary,
    description: description,
    sections: sections,
    aliases: ((row['aliases'] as List<Object?>?) ?? const [])
        .cast<String>()
        .toList(growable: false),
    verseAliases: _verseAliasesFromApiJson(row['verseAliases']),
  );
}

List<BiblePlaceSection> _sectionsFromApiJson(
  Object? value, {
  required BibleKnowledgeLanguage language,
  required String fallbackBody,
}) {
  final sections = ((value as List<Object?>?) ?? const [])
      .cast<Map<String, Object?>>()
      .map(
        (section) => BiblePlaceSection(
          type: section['type'] as String? ?? 'overview',
          title: _nonEmptyString(section['title']) ?? language.overviewTitle,
          body: _nonEmptyString(section['body']) ?? fallbackBody,
        ),
      )
      .where((section) => section.body.trim().isNotEmpty)
      .toList(growable: false);

  if (sections.isNotEmpty) {
    return sections;
  }
  return [
    BiblePlaceSection(
      type: 'overview',
      title: language.overviewTitle,
      body: fallbackBody,
    ),
  ];
}

List<BiblePlaceSection> _localizedSections({
  required Map<String, Object?> row,
  required BibleKnowledgeLanguage language,
  required String fallbackBody,
}) {
  final localeSuffix = language.fieldSuffix;
  final rawSections = (row['sections'] as List<Object?>?) ?? const [];
  final sections = rawSections
      .cast<Map<String, Object?>>()
      .map((section) {
        return BiblePlaceSection(
          type: (section['type'] as String?) ?? 'overview',
          title:
              (section['title$localeSuffix'] as String?) ??
              language.overviewTitle,
          body: (section['body$localeSuffix'] as String?) ?? fallbackBody,
        );
      })
      .where((section) => section.body.trim().isNotEmpty)
      .toList(growable: false);

  if (sections.isNotEmpty) {
    return sections;
  }

  return [
    BiblePlaceSection(
      type: 'overview',
      title: language.overviewTitle,
      body: fallbackBody,
    ),
  ];
}

String? _nonEmptyString(Object? value) {
  if (value is! String) {
    return null;
  }
  final trimmed = value.trim();
  return trimmed.isEmpty ? null : trimmed;
}

Map<String, List<String>> _localizedVerseAliases(
  Map<String, Object?> row,
  String translationId,
) {
  final rawVerseAliases =
      (row['verseAliases'] as Map<String, Object?>?) ?? const {};
  if (rawVerseAliases.isEmpty) {
    return const {};
  }

  return rawVerseAliases.map((verseId, aliasesByTranslation) {
    final aliasesMap =
        (aliasesByTranslation as Map<String, Object?>?) ?? const {};
    final rawAliases =
        (aliasesMap[translationId] as List<Object?>?) ?? const [];
    return MapEntry(verseId, rawAliases.cast<String>().toList(growable: false));
  });
}

Map<String, List<String>> _verseAliasesFromApiJson(Object? value) {
  final aliases = (value as Map<String, Object?>?) ?? const {};
  return aliases.map((verseId, rawAliases) {
    return MapEntry(
      verseId,
      ((rawAliases as List<Object?>?) ?? const []).cast<String>().toList(
        growable: false,
      ),
    );
  });
}
