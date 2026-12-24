import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../../l10n/app_localizations.dart';
import '../../application/reader_assist_settings_provider.dart';

class ReaderSettingsSheet extends ConsumerStatefulWidget {
  const ReaderSettingsSheet({
    super.key,
    required this.readerScale,
    required this.onReaderScaleChanged,
  });

  final double readerScale;
  final ValueChanged<double> onReaderScaleChanged;

  @override
  ConsumerState<ReaderSettingsSheet> createState() =>
      _ReaderSettingsSheetState();
}

class _ReaderSettingsSheetState extends ConsumerState<ReaderSettingsSheet> {
  late double _readerScale;

  @override
  void initState() {
    super.initState();
    _readerScale = widget.readerScale;
  }

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    final assistSettings = ref.watch(readerAssistSettingsProvider);

    // The sheet reaches the bottom edge of the screen, under the system's
    // bottom bar, so its last control keeps clear of that bar.
    return Padding(
      padding: EdgeInsets.fromLTRB(
        20,
        4,
        20,
        28 + MediaQuery.paddingOf(context).bottom,
      ),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            l10n.readerSettingsTitle,
            style: Theme.of(context).textTheme.titleLarge
                ?.copyWith(fontWeight: FontWeight.w800),
          ),
          const SizedBox(height: 20),
          Row(
            children: [
              const Icon(Icons.format_size),
              Expanded(
                child: Slider(
                  value: _readerScale,
                  min: 0.9,
                  max: 1.35,
                  divisions: 9,
                  label: '${(_readerScale * 100).round()}%',
                  onChanged: (value) {
                    setState(() {
                      _readerScale = value;
                    });
                    widget.onReaderScaleChanged(value);
                  },
                ),
              ),
            ],
          ),
          const SizedBox(height: 8),
          SwitchListTile.adaptive(
            contentPadding: EdgeInsets.zero,
            secondary: const Icon(Icons.translate_rounded),
            title: Text(l10n.bibleHebrewParallelTitle),
            subtitle: Text(l10n.bibleHebrewParallelSubtitle),
            value: assistSettings.showHebrewParallel,
            onChanged: (enabled) {
              ref
                  .read(readerAssistSettingsProvider.notifier)
                  .updateHebrewParallel(enabled);
            },
          ),
          const SizedBox(height: 8),
        ],
      ),
    );
  }
}
