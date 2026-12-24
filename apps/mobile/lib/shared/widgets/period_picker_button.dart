import 'package:flutter/material.dart';

import '../../l10n/app_localizations.dart';
import '../utils/date_period.dart';
import 'period_selector_sheet.dart';

typedef DatePeriodLabelBuilder = String Function(
  BuildContext context,
  DatePeriod period,
);

/// The app bar's period button: a calendar icon, the period and a
/// drop-down arrow, so it reads as a choice; it opens the period sheet.
class PeriodPickerButton extends StatelessWidget {
  const PeriodPickerButton({
    super.key,
    required this.period,
    required this.onChanged,
    this.labelBuilder,
    this.leadingOption,
  });

  final DatePeriod period;
  final ValueChanged<DatePeriod> onChanged;
  final DatePeriodLabelBuilder? labelBuilder;

  /// An extra choice the sheet lists above the periods.
  final PeriodSheetOption? leadingOption;

  static const _startPadding = 12.0;
  static const _endPadding = 6.0;
  static const _iconSize = 21.0;
  static const _gap = 6.0;
  static const _arrowSize = 22.0;

  /// The button's width besides its label, for an app bar that measures
  /// whether its actions fit.
  static const chromeWidth =
      _startPadding + _iconSize + _gap + _arrowSize + _endPadding;

  static TextStyle? labelStyle(ThemeData theme) => theme.textTheme.labelLarge
      ?.copyWith(color: theme.colorScheme.primary, fontWeight: FontWeight.w800);

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    final theme = Theme.of(context);
    final colorScheme = theme.colorScheme;
    final label =
        labelBuilder?.call(context, period) ??
        periodLabel(context, period, short: true);

    return Tooltip(
      message: l10n.periodPickerTooltip,
      child: Material(
        color: colorScheme.primary.withValues(alpha: 0.10),
        borderRadius: BorderRadius.circular(999),
        child: InkWell(
          borderRadius: BorderRadius.circular(999),
          onTap: () async {
            final selected = await showPeriodSelectorSheet(
              context,
              period,
              leadingOption: leadingOption,
            );
            if (selected != null) {
              onChanged(selected);
            }
          },
          child: ConstrainedBox(
            constraints: const BoxConstraints(minHeight: 44),
            child: Padding(
              padding: const EdgeInsetsDirectional.only(
                start: _startPadding,
                end: _endPadding,
              ),
              child: Row(
                mainAxisSize: MainAxisSize.min,
                children: [
                  Icon(
                    Icons.calendar_month_outlined,
                    color: colorScheme.primary,
                    size: _iconSize,
                  ),
                  const SizedBox(width: _gap),
                  Text(label, style: labelStyle(theme)),
                  Icon(
                    Icons.arrow_drop_down_rounded,
                    color: colorScheme.primary,
                    size: _arrowSize,
                  ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}
