import 'package:mbc_walkwith/core/content_packs/content_pack_models.dart';
import 'package:mbc_walkwith/features/bible/domain/bible_translation.dart';

/// The translations of the bundled pack manifest, as tests need them without
/// opening the packs.
const testWebTranslation = BibleTranslation(
  id: 'web',
  localeCode: 'en',
  name: 'World English Bible',
  abbreviation: 'WEB',
);

const testCuvsTranslation = BibleTranslation(
  id: 'cuvs',
  localeCode: 'zh-Hans',
  name: '新标点和合本',
  abbreviation: '和合本',
);

const testCuvtTranslation = BibleTranslation(
  id: 'cuvt',
  localeCode: 'zh-Hant',
  name: '新標點和合本',
  abbreviation: '和合本',
);

const testRvr1909Translation = BibleTranslation(
  id: 'rvr1909',
  localeCode: 'es',
  name: 'Reina-Valera 1909',
  abbreviation: 'RVR1909',
);

const testWlcTranslation = BibleTranslation(
  id: 'hebwlc',
  localeCode: 'hbo',
  name: 'Westminster Leningrad Codex (Hebrew OT)',
  abbreviation: 'WLC',
  textDirection: ContentTextDirection.rtl,
  scope: ContentPackScope.ot,
  capabilities: ContentPackCapabilities.referenceOnly(),
);

/// In manifest order.
const testBundledTranslations = [
  testCuvsTranslation,
  testCuvtTranslation,
  testWebTranslation,
  testRvr1909Translation,
  testWlcTranslation,
];
