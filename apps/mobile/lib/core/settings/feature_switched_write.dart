import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../api/api_error.dart';
import 'app_settings_repository.dart';

extension FeatureSwitchedWrite on Ref {
  /// Sends [write], a write a church feature switch guards: a prayer request
  /// (`features.prayerEnabled`) or a giving checkout
  /// (`features.givingEnabled`). The App shows those entry points from its
  /// public settings, which can be older than the switch.
  ///
  /// When the backend refuses the write because the feature is off
  /// ([ApiError.isFeatureDisabled]), the public settings are read again so
  /// the feature's entry points go away, and the error is rethrown for the
  /// screen to show. It is the backend's answer, so it is not reported.
  Future<T> sendFeatureSwitchedWrite<T>(Future<T> Function() write) async {
    try {
      return await write();
    } on ApiError catch (error) {
      if (error.isFeatureDisabled) {
        invalidate(appSettingsProvider);
      }
      rethrow;
    }
  }
}
