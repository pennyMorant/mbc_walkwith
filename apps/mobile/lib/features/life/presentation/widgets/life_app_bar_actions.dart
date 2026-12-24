import 'package:flutter/material.dart';
import 'package:intl/intl.dart';

import '../../../../l10n/app_localizations.dart';
import '../../../../shared/utils/date_period.dart';
import '../../../../shared/widgets/app_chip.dart';
import '../../../../shared/widgets/period_picker_button.dart';
import 'life_dashboard_tab_bar.dart';
import 'life_week_range_label.dart';

/// The Life app bar's actions, after the title: the check-in scan button,
/// then the week's dates on the week tab or the month picker on the events
/// tab.
///
/// The scan button shows its short label only when the bar still has room
/// for the whole title; otherwise it is the icon alone, with its tooltip.
/// The room is measured, not guessed from the text scale: [barWidth] is the
/// bar's width (a `LayoutBuilder` around the page), and the title and labels
/// are laid out with this context's text scaler, which the app bar already
/// clamps.
class LifeAppBarActions extends StatelessWidget {
  const LifeAppBarActions({
    super.key,
    required this.barWidth,
    required this.title,
    required this.selectedTab,
    required this.week,
    required this.month,
    required this.onMonthChanged,
    required this.onCheckIn,
  });

  final double barWidth;

  /// The app bar title, as `ShellAppBar` shows it.
  final String title;
  final LifeDashboardTab selectedTab;

  /// The week the week tab's request loads.
  final DatePeriod week;
  final DatePeriod month;
  final ValueChanged<DatePeriod> onMonthChanged;
  final VoidCallback onCheckIn;

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    final theme = Theme.of(context);
    final locale = Localizations.localeOf(context);
    final weekLabel = lifeWeekRangeLabel(week, locale);
    final monthLabel = _monthLabel(context, month);

    double textWidth(String text, TextStyle? style) {
      final painter = TextPainter(
        text: TextSpan(text: text, style: style),
        textDirection: Directionality.of(context),
        textScaler: MediaQuery.textScalerOf(context),
        locale: locale,
        maxLines: 1,
      )..layout();
      final width = painter.width;
      painter.dispose();
      return width;
    }

    final periodWidth = selectedTab == LifeDashboardTab.week
        ? _chipChrome + textWidth(weekLabel, _chipStyle(theme))
        : _pickerChrome + textWidth(monthLabel, _pickerStyle(theme));
    final labelledWidth =
        _labelChrome +
        textWidth(l10n.lifeCheckInAction, _LifeCheckInButton.labelStyle(theme));
    final showLabel =
        _barChrome +
            textWidth(title, _titleStyle(theme)) +
            labelledWidth +
            periodWidth <=
        barWidth;

    return Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        _LifeCheckInButton(showLabel: showLabel, onPressed: onCheckIn),
        const SizedBox(width: _actionGap),
        if (selectedTab == LifeDashboardTab.week)
          AppChip(label: weekLabel, variant: AppChipVariant.filled)
        else
          PeriodPickerButton(
            period: month,
            onChanged: onMonthChanged,
            labelBuilder: _monthLabel,
          ),
      ],
    );
  }
}

String _monthLabel(BuildContext context, DatePeriod period) {
  final locale = Localizations.localeOf(context).toLanguageTag();
  return DateFormat.MMM(locale).format(period.start);
}

// The widths around the measured texts. ShellAppBar: 16 title spacing on
// each side and 8 between the title and the actions; AppChip: 11 padding on
// each side and a labelMedium w700 label; PeriodPickerButton: 12 padding,
// a 21 icon, a 6 gap and a labelLarge w800 label.
const _actionGap = 8.0;
const _barChrome = 16 + 8 + _actionGap + 16;
const _chipChrome = 11.0 * 2;
const _pickerChrome = 12 + 21 + 6 + 12.0;
const _labelChrome =
    _LifeCheckInButton.padding * 2 +
    _LifeCheckInButton.iconSize +
    _LifeCheckInButton.gap;

TextStyle? _titleStyle(ThemeData theme) =>
    theme.textTheme.headlineSmall?.copyWith(fontWeight: FontWeight.w800);

TextStyle? _chipStyle(ThemeData theme) =>
    theme.textTheme.labelMedium?.copyWith(fontWeight: FontWeight.w700);

TextStyle? _pickerStyle(ThemeData theme) =>
    theme.textTheme.labelLarge?.copyWith(fontWeight: FontWeight.w800);

/// Opens the event check-in scanner. The tooltip keeps the full action name
/// ("Scan onsite code") for both the labelled and the icon-only button.
class _LifeCheckInButton extends StatelessWidget {
  const _LifeCheckInButton({required this.showLabel, required this.onPressed});

  final bool showLabel;
  final VoidCallback onPressed;

  static const padding = 12.0;
  static const iconSize = 22.0;
  static const gap = 6.0;

  static TextStyle? labelStyle(ThemeData theme) => theme.textTheme.labelLarge
      ?.copyWith(color: theme.colorScheme.primary, fontWeight: FontWeight.w800);

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    final theme = Theme.of(context);
    final colorScheme = theme.colorScheme;
    final icon = Icon(
      Icons.qr_code_scanner_outlined,
      color: colorScheme.primary,
      size: iconSize,
    );
    return Tooltip(
      message: l10n.eventCheckInScanAction,
      child: Semantics(
        button: true,
        child: Material(
          color: colorScheme.primary.withValues(alpha: 0.10),
          borderRadius: BorderRadius.circular(999),
          child: InkWell(
            onTap: onPressed,
            borderRadius: BorderRadius.circular(999),
            child: ConstrainedBox(
              constraints: const BoxConstraints(minWidth: 44, minHeight: 44),
              child: showLabel
                  ? Padding(
                      padding: const EdgeInsets.symmetric(horizontal: padding),
                      child: Row(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          icon,
                          const SizedBox(width: gap),
                          Text(
                            l10n.lifeCheckInAction,
                            style: labelStyle(theme),
                          ),
                        ],
                      ),
                    )
                  : Center(widthFactor: 1, heightFactor: 1, child: icon),
            ),
          ),
        ),
      ),
    );
  }
}
