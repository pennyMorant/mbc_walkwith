import 'package:flutter/material.dart';

import '../../../../l10n/app_localizations.dart';
import '../../../../shared/widgets/md3_expressive.dart';
import 'life_hub_bento_cell.dart';
import 'life_hub_destination.dart';

export 'life_hub_destination.dart';

/// The four ministry entries. They are equal: every tile has the neutral
/// card surface and only its icon badge has a colour, so the weekly bulletin
/// above stays the one emphasised card on the Life screen. Two columns are
/// used only while every title fits on one line in a column; otherwise, and
/// at large text sizes, the tiles stack.
class LifeMinistryHubGrid extends StatelessWidget {
  const LifeMinistryHubGrid({
    super.key,
    required this.onSelect,
    this.subtitles = const {},
    this.unreadCounts = const {},
    this.isGuest = false,
  });

  final ValueChanged<LifeHubDestination> onSelect;
  final Map<LifeHubDestination, String> subtitles;
  final Map<LifeHubDestination, int> unreadCounts;
  final bool isGuest;

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    final textScale = MediaQuery.textScalerOf(context).scale(1);

    Widget cell(LifeHubDestination destination, BorderRadius borderRadius) {
      return LifeHubBentoCell(
        destination: destination,
        title: destination.label(l10n),
        subtitle: subtitles[destination] ?? '',
        unreadCount: unreadCounts[destination] ?? 0,
        borderRadius: borderRadius,
        isLocked: isGuest && destination == LifeHubDestination.serving,
        onTap: () => onSelect(destination),
      );
    }

    return LayoutBuilder(
      builder: (context, constraints) {
        final singleColumn =
            constraints.maxWidth < 280 ||
            textScale > 1.45 ||
            !_titlesFitInColumns(context, l10n, constraints.maxWidth);
        const destinations = LifeHubDestination.values;

        if (singleColumn) {
          return Column(
            children: [
              for (var i = 0; i < destinations.length; i++) ...[
                cell(
                  destinations[i],
                  Md3ExpressiveTokens.segmentedRadius(i, destinations.length),
                ),
                if (i < destinations.length - 1)
                  const SizedBox(height: Md3ExpressiveTokens.seamGap),
              ],
            ],
          );
        }

        // Two rows of two: groups and courses, then serving and prayer.
        Widget row(int first, {required bool isTop}) {
          return IntrinsicHeight(
            child: Row(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                for (var column = 0; column < 2; column++) ...[
                  if (column > 0)
                    const SizedBox(width: Md3ExpressiveTokens.seamGap),
                  Expanded(
                    child: cell(
                      destinations[first + column],
                      Md3ExpressiveTokens.bentoCellRadius(
                        isTop: isTop,
                        isBottom: !isTop,
                        isLeft: column == 0,
                        isRight: column == 1,
                      ),
                    ),
                  ),
                ],
              ],
            ),
          );
        }

        return Column(
          children: [
            row(0, isTop: true),
            const SizedBox(height: Md3ExpressiveTokens.seamGap),
            row(2, isTop: false),
          ],
        );
      },
    );
  }
}

/// Whether every tile title fits on one line in half of [gridWidth], so a
/// title never breaks inside a word in the two-column grid.
bool _titlesFitInColumns(
  BuildContext context,
  AppLocalizations l10n,
  double gridWidth,
) {
  final textWidth =
      (gridWidth - Md3ExpressiveTokens.seamGap) / 2 -
      LifeHubBentoCell.contentPadding * 2;
  final style = LifeHubBentoCell.titleStyle(Theme.of(context));
  for (final destination in LifeHubDestination.values) {
    final painter = TextPainter(
      text: TextSpan(text: destination.label(l10n), style: style),
      textDirection: Directionality.of(context),
      textScaler: MediaQuery.textScalerOf(context),
      maxLines: 1,
    )..layout();
    final fits = painter.width <= textWidth;
    painter.dispose();
    if (!fits) {
      return false;
    }
  }
  return true;
}
