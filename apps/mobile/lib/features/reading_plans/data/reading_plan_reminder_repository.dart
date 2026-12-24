import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../../../core/storage/shared_preferences_provider.dart';
import '../domain/reading_plan_reminder_settings.dart';

/// The daily reading plan reminder switch and time. The reminder is a
/// notification scheduled on this device, so it is a device preference and
/// is not kept per account.
class ReadingPlanReminderRepository {
  ReadingPlanReminderRepository(this._preferences);

  static const _enabledKey = 'reading_plan_reminder_enabled_v1';
  static const _hourKey = 'reading_plan_reminder_hour_v1';
  static const _minuteKey = 'reading_plan_reminder_minute_v1';

  final SharedPreferences _preferences;

  ReadingPlanReminderSettings readSettings() {
    return ReadingPlanReminderSettings(
      enabled: _preferences.getBool(_enabledKey) ?? false,
      hour: (_preferences.getInt(_hourKey) ?? 7).clamp(0, 23),
      minute: (_preferences.getInt(_minuteKey) ?? 30).clamp(0, 59),
    );
  }

  Future<void> saveEnabled(bool enabled) async {
    await _preferences.setBool(_enabledKey, enabled);
  }

  Future<void> saveTime({required int hour, required int minute}) async {
    await _preferences.setInt(_hourKey, hour);
    await _preferences.setInt(_minuteKey, minute);
  }
}

final readingPlanReminderRepositoryProvider =
    Provider<ReadingPlanReminderRepository>(
      (ref) =>
          ReadingPlanReminderRepository(ref.watch(sharedPreferencesProvider)),
    );
