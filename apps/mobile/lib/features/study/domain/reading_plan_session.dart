import 'reading_plan.dart';

class ReadingPlanSessionContext {
  const ReadingPlanSessionContext({
    required this.planId,
    required this.planTitle,
    required this.dayId,
    required this.dayNumber,
    required this.references,
    this.assignmentId,
    this.dayTitle = '',
    this.currentIndex = 0,
    this.isDayCompleted = false,
  });

  final String planId;
  final String planTitle;
  final String? assignmentId;
  final String dayId;
  final int dayNumber;
  final String dayTitle;
  final List<ScriptureReference> references;
  final int currentIndex;
  final bool isDayCompleted;

  bool get hasReferences => references.isNotEmpty;

  int get safeIndex =>
      references.isEmpty ? 0 : currentIndex.clamp(0, references.length - 1);

  ScriptureReference? get currentReference =>
      references.isEmpty ? null : references[safeIndex];

  bool get hasNextReference => safeIndex + 1 < references.length;

  ScriptureReference? get nextReference =>
      hasNextReference ? references[safeIndex + 1] : null;

  bool get hasPreviousReference => safeIndex > 0;

  ScriptureReference? get previousReference =>
      hasPreviousReference ? references[safeIndex - 1] : null;

  bool get canCompleteDay =>
      assignmentId != null && assignmentId!.trim().isNotEmpty && !isDayCompleted;

  ReadingPlanSessionContext copyWith({
    int? currentIndex,
    bool? isDayCompleted,
  }) {
    return ReadingPlanSessionContext(
      planId: planId,
      planTitle: planTitle,
      assignmentId: assignmentId,
      dayId: dayId,
      dayNumber: dayNumber,
      dayTitle: dayTitle,
      references: references,
      currentIndex: currentIndex ?? this.currentIndex,
      isDayCompleted: isDayCompleted ?? this.isDayCompleted,
    );
  }
}
