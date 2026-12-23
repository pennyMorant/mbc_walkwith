import 'package:flutter/material.dart';

import '../../../../l10n/app_localizations.dart';
import '../../../../shared/widgets/md3_expressive.dart';
import 'life_hub_bento_cell.dart';
import 'life_hub_destination.dart';

export 'life_hub_destination.dart';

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

    return LayoutBuilder(
      builder: (context, constraints) {
        final singleColumn = constraints.maxWidth < 280 || textScale > 1.45;
        final destinations = LifeHubDestination.values;

        if (singleColumn) {
          return Column(
            children: [
              for (var i = 0; i < destinations.length; i++) ...[
                LifeHubBentoCell(
                  destination: destinations[i],
                  title: destinations[i].label(l10n),
                  subtitle: subtitles[destinations[i]] ?? '',
                  unreadCount: unreadCounts[destinations[i]] ?? 0,
                  borderRadius: Md3ExpressiveTokens.segmentedRadius(
                    i,
                    destinations.length,
                  ),
                  isFocal: destinations[i] == LifeHubDestination.groups,
                  isLocked:
                      isGuest && destinations[i] == LifeHubDestination.serving,
                  onTap: () => onSelect(destinations[i]),
                ),
                if (i < destinations.length - 1)
                  const SizedBox(height: Md3ExpressiveTokens.seamGap),
              ],
            ],
          );
        }

        return Column(
          children: [
            IntrinsicHeight(
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Expanded(
                    child: LifeHubBentoCell(
                      destination: LifeHubDestination.groups,
                      title: LifeHubDestination.groups.label(l10n),
                      subtitle: subtitles[LifeHubDestination.groups] ?? '',
                      unreadCount: unreadCounts[LifeHubDestination.groups] ?? 0,
                      borderRadius: Md3ExpressiveTokens.bentoCellRadius(
                        isTop: true,
                        isBottom: false,
                        isLeft: true,
                        isRight: false,
                      ),
                      isFocal: true,
                      isLocked: false,
                      onTap: () => onSelect(LifeHubDestination.groups),
                    ),
                  ),
                  const SizedBox(width: Md3ExpressiveTokens.seamGap),
                  Expanded(
                    child: LifeHubBentoCell(
                      destination: LifeHubDestination.courses,
                      title: LifeHubDestination.courses.label(l10n),
                      subtitle: subtitles[LifeHubDestination.courses] ?? '',
                      unreadCount:
                          unreadCounts[LifeHubDestination.courses] ?? 0,
                      borderRadius: Md3ExpressiveTokens.bentoCellRadius(
                        isTop: true,
                        isBottom: false,
                        isLeft: false,
                        isRight: true,
                      ),
                      isFocal: false,
                      isLocked: false,
                      onTap: () => onSelect(LifeHubDestination.courses),
                    ),
                  ),
                ],
              ),
            ),
            const SizedBox(height: Md3ExpressiveTokens.seamGap),
            IntrinsicHeight(
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Expanded(
                    child: LifeHubBentoCell(
                      destination: LifeHubDestination.serving,
                      title: LifeHubDestination.serving.label(l10n),
                      subtitle: subtitles[LifeHubDestination.serving] ?? '',
                      unreadCount:
                          unreadCounts[LifeHubDestination.serving] ?? 0,
                      borderRadius: Md3ExpressiveTokens.bentoCellRadius(
                        isTop: false,
                        isBottom: true,
                        isLeft: true,
                        isRight: false,
                      ),
                      isFocal: false,
                      isLocked: isGuest,
                      onTap: () => onSelect(LifeHubDestination.serving),
                    ),
                  ),
                  const SizedBox(width: Md3ExpressiveTokens.seamGap),
                  Expanded(
                    child: LifeHubBentoCell(
                      destination: LifeHubDestination.prayer,
                      title: LifeHubDestination.prayer.label(l10n),
                      subtitle: subtitles[LifeHubDestination.prayer] ?? '',
                      unreadCount: unreadCounts[LifeHubDestination.prayer] ?? 0,
                      borderRadius: Md3ExpressiveTokens.bentoCellRadius(
                        isTop: false,
                        isBottom: true,
                        isLeft: false,
                        isRight: true,
                      ),
                      isFocal: false,
                      isLocked: false,
                      onTap: () => onSelect(LifeHubDestination.prayer),
                    ),
                  ),
                ],
              ),
            ),
          ],
        );
      },
    );
  }
}
