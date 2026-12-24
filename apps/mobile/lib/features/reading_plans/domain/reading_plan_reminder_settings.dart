class ReadingPlanReminderSettings {
  const ReadingPlanReminderSettings({
    this.enabled = false,
    this.hour = 7,
    this.minute = 30,
  });

  final bool enabled;
  final int hour;
  final int minute;

  String get formattedTime =>
      '${hour.toString().padLeft(2, '0')}:${minute.toString().padLeft(2, '0')}';

  ReadingPlanReminderSettings copyWith({
    bool? enabled,
    int? hour,
    int? minute,
  }) {
    return ReadingPlanReminderSettings(
      enabled: enabled ?? this.enabled,
      hour: hour ?? this.hour,
      minute: minute ?? this.minute,
    );
  }

  @override
  bool operator ==(Object other) {
    return identical(this, other) ||
        other is ReadingPlanReminderSettings &&
            other.enabled == enabled &&
            other.hour == hour &&
            other.minute == minute;
  }

  @override
  int get hashCode => Object.hash(enabled, hour, minute);
}
