import 'package:flutter/widgets.dart';

import '../localization/app_content_locale.dart';

/// The locale an AI answer is written in, for the locale the screen shows.
String aiLocaleFor(Locale locale) => contentLocaleFor(locale);
