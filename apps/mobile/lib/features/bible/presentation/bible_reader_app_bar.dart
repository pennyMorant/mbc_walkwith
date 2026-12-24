import 'package:flutter/material.dart';

import '../../../l10n/app_localizations.dart';
import '../../../shared/widgets/secondary_app_bar.dart';

enum _ChapterMenuItem { people, places }

/// The reader's app bar: Read aloud while nothing is read aloud here, the
/// verse picker, reader settings, and the chapter's people and places in a
/// menu, so the chapter title keeps its room on a narrow phone.
class BibleReaderAppBar extends StatelessWidget implements PreferredSizeWidget {
  const BibleReaderAppBar({
    super.key,
    required this.title,
    required this.onBack,
    required this.showChapterPeople,
    required this.showChapterPlaces,
    required this.onShowChapterPeople,
    required this.onShowChapterPlaces,
    required this.onShowReaderSettings,
    this.onShowVersePicker,
    this.onReadAloud,
  });

  final String title;
  final VoidCallback onBack;
  final bool showChapterPeople;
  final bool showChapterPlaces;
  final VoidCallback onShowChapterPeople;
  final VoidCallback onShowChapterPlaces;
  final VoidCallback onShowReaderSettings;
  final VoidCallback? onShowVersePicker;

  /// Starts reading the chapter aloud; null hides the action, as when the
  /// chapter cannot be read aloud or its reading's controls are shown.
  final VoidCallback? onReadAloud;

  @override
  Size get preferredSize => const Size.fromHeight(kToolbarHeight + 8);

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    final onReadAloud = this.onReadAloud;
    return SecondaryAppBar(
      title: title,
      onBack: onBack,
      actions: [
        if (onReadAloud != null)
          IconButton(
            tooltip: l10n.bibleTtsReadAloudAction,
            onPressed: onReadAloud,
            icon: const Icon(Icons.record_voice_over_outlined),
          ),
        IconButton(
          tooltip: l10n.versePickerTooltip,
          onPressed: onShowVersePicker,
          icon: const Icon(Icons.format_list_numbered),
        ),
        IconButton(
          tooltip: l10n.readerSettingsTooltip,
          onPressed: onShowReaderSettings,
          icon: const Icon(Icons.text_fields),
        ),
        if (showChapterPeople || showChapterPlaces)
          PopupMenuButton<_ChapterMenuItem>(
            onSelected: (item) {
              switch (item) {
                case _ChapterMenuItem.people:
                  onShowChapterPeople();
                case _ChapterMenuItem.places:
                  onShowChapterPlaces();
              }
            },
            itemBuilder: (context) => [
              if (showChapterPeople)
                _menuItem(
                  _ChapterMenuItem.people,
                  Icons.person_search,
                  l10n.chapterPeopleTooltip,
                ),
              if (showChapterPlaces)
                _menuItem(
                  _ChapterMenuItem.places,
                  Icons.travel_explore,
                  l10n.chapterPlacesTooltip,
                ),
            ],
          ),
      ],
    );
  }

  PopupMenuItem<_ChapterMenuItem> _menuItem(
    _ChapterMenuItem item,
    IconData icon,
    String label,
  ) {
    return PopupMenuItem(
      value: item,
      child: Row(
        children: [
          Icon(icon),
          const SizedBox(width: 12),
          Flexible(child: Text(label)),
        ],
      ),
    );
  }
}
