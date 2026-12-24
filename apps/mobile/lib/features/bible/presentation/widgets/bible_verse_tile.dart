import 'package:flutter/material.dart';

import '../../../../l10n/app_localizations.dart';
import '../../domain/bible_verse.dart';
import '../../domain/study_annotation.dart';
import 'verse_highlight_options.dart';

class BibleVerseTile extends StatelessWidget {
  const BibleVerseTile({
    super.key,
    required this.verse,
    required this.readerScale,
    this.isHighlighted = false,
    this.isRtl = false,
    this.isReferenceOnly = false,
    this.parallelHebrewText,
    this.annotation,
    this.onExplain,
    this.onOpenTools,
  });

  final BibleVerse verse;
  final double readerScale;
  final bool isHighlighted;
  final bool isRtl;
  final bool isReferenceOnly;
  final String? parallelHebrewText;
  final StudyVerseAnnotation? annotation;
  final VoidCallback? onExplain;
  final VoidCallback? onOpenTools;

  @override
  Widget build(BuildContext context) {
    final colorScheme = Theme.of(context).colorScheme;
    final textStyle = Theme.of(context).textTheme.bodyLarge?.copyWith(
      fontSize: (isRtl ? 20 : 18) * readerScale,
      height: isRtl ? 1.9 : 1.75,
      letterSpacing: 0,
    );
    final highlightColor = isReferenceOnly
        ? null
        : studyHighlightColor(context, annotation?.highlightColor);

    final verseRow = Row(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        SizedBox(
          width: 36,
          child: Text(
            '${verse.number}',
            textAlign: isRtl ? TextAlign.end : TextAlign.start,
            style: Theme.of(context).textTheme.labelLarge?.copyWith(
              color: colorScheme.primary,
              fontWeight: FontWeight.w800,
            ),
          ),
        ),
        if (isRtl) const SizedBox(width: 8),
        Expanded(
          child: verse.hasText
              ? Text(verse.text, style: textStyle)
              : Text(
                  AppLocalizations.of(context)!.bibleVerseWithoutText,
                  style: Theme.of(context).textTheme.bodyMedium
                      ?.copyWith(color: colorScheme.onSurfaceVariant),
                ),
        ),
      ],
    );

    final hebrewLine = parallelHebrewText?.trim();

    return Padding(
      padding: const EdgeInsets.symmetric(horizontal: 12),
      child: AnimatedContainer(
        duration: const Duration(milliseconds: 180),
        curve: Curves.easeOut,
        // A verse that fits on one line is still a 44 px tap target.
        constraints: const BoxConstraints(minHeight: 44),
        decoration: BoxDecoration(
          color: isHighlighted
              ? colorScheme.primaryContainer.withValues(alpha: 0.42)
              : highlightColor?.withValues(alpha: 0.72) ?? Colors.transparent,
          borderRadius: BorderRadius.circular(12),
        ),
        child: InkWell(
          borderRadius: BorderRadius.circular(12),
          onLongPress: isReferenceOnly ? null : onExplain,
          onTap: isReferenceOnly ? null : onOpenTools,
          // 6 above and below, plus the list's 4 between tiles, keeps verses
          // reading as one passage; the line height gives the text its air
          // and a highlight still ends before the next verse's begins.
          child: Padding(
            padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 6),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                if (isRtl)
                  Directionality(
                    textDirection: TextDirection.rtl,
                    child: verseRow,
                  )
                else
                  verseRow,
                if (hebrewLine != null && hebrewLine.isNotEmpty) ...[
                  const SizedBox(height: 8),
                  Padding(
                    padding: const EdgeInsets.only(left: 36),
                    child: DecoratedBox(
                      decoration: BoxDecoration(
                        color: colorScheme.surfaceContainerHighest.withValues(
                          alpha: 0.45,
                        ),
                        borderRadius: BorderRadius.circular(10),
                      ),
                      child: Padding(
                        padding: const EdgeInsets.symmetric(
                          horizontal: 12,
                          vertical: 8,
                        ),
                        child: Directionality(
                          textDirection: TextDirection.rtl,
                          child: SelectableText(
                            hebrewLine,
                            style: Theme.of(context).textTheme.bodyLarge
                                ?.copyWith(
                                  fontSize: 19 * readerScale,
                                  height: 1.85,
                                  color: colorScheme.onSurfaceVariant,
                                ),
                          ),
                        ),
                      ),
                    ),
                  ),
                ],
                if (!isReferenceOnly &&
                    _hasAnnotationIndicator(annotation)) ...[
                  const SizedBox(height: 8),
                  Padding(
                    padding: const EdgeInsets.only(left: 36),
                    child: _AnnotationIndicators(annotation: annotation!),
                  ),
                ],
              ],
            ),
          ),
        ),
      ),
    );
  }
}

bool _hasAnnotationIndicator(StudyVerseAnnotation? annotation) {
  if (annotation == null) {
    return false;
  }
  return annotation.isBookmarked ||
      annotation.hasHighlight ||
      annotation.hasNote;
}

class _AnnotationIndicators extends StatelessWidget {
  const _AnnotationIndicators({required this.annotation});

  final StudyVerseAnnotation annotation;

  @override
  Widget build(BuildContext context) {
    final colorScheme = Theme.of(context).colorScheme;

    return Wrap(
      spacing: 6,
      runSpacing: 6,
      children: [
        if (annotation.isBookmarked)
          Icon(Icons.bookmark, size: 18, color: colorScheme.primary),
        if (annotation.hasHighlight)
          Icon(Icons.format_color_fill, size: 18, color: colorScheme.primary),
        if (annotation.hasNote)
          Icon(
            Icons.sticky_note_2_outlined,
            size: 18,
            color: colorScheme.primary,
          ),
      ],
    );
  }
}
