import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../../core/identity/local_account_key.dart';
import '../../../../l10n/app_localizations.dart';
import '../../application/giving_statement_actions.dart';
import '../../domain/giving_record.dart';
import '../giving_error_message.dart';

class AnnualStatementExportSheet extends ConsumerWidget {
  const AnnualStatementExportSheet({super.key, required this.export});

  final GivingStatementExport export;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l10n = AppLocalizations.of(context)!;
    // The statement belongs to the member who asked for it.
    ref.listen(localAccountKeyProvider, (previous, next) {
      final before = previous?.value;
      final account = settledAccountKey(next);
      final route = ModalRoute.of(context);
      if (before != null &&
          account != null &&
          account != before &&
          route != null &&
          route.isActive) {
        Navigator.of(context).removeRoute(route);
      }
    });
    return SafeArea(
      top: false,
      child: Padding(
        padding: EdgeInsets.fromLTRB(
          20,
          8,
          20,
          MediaQuery.paddingOf(context).bottom + 20,
        ),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              l10n.annualStatementExportTitle,
              style: Theme.of(context).textTheme.titleLarge
                  ?.copyWith(fontWeight: FontWeight.w800),
            ),
            const SizedBox(height: 8),
            Text(
              export.filename,
              style: Theme.of(context).textTheme.bodyMedium?.copyWith(
                color: Theme.of(context).colorScheme.onSurfaceVariant,
              ),
            ),
            const SizedBox(height: 16),
            Expanded(
              child: Container(
                width: double.infinity,
                padding: const EdgeInsets.all(14),
                decoration: BoxDecoration(
                  color: Theme.of(context).colorScheme.surfaceContainerHighest,
                  borderRadius: BorderRadius.circular(18),
                ),
                child: SingleChildScrollView(
                  child: SelectableText(
                    export.csv,
                    style: Theme.of(context).textTheme.bodySmall
                        ?.copyWith(fontFamily: 'monospace'),
                  ),
                ),
              ),
            ),
            const SizedBox(height: 14),
            if (export.pdfBase64 != null && export.pdfBase64!.isNotEmpty) ...[
              FilledButton.icon(
                onPressed: () => _sharePdf(context, ref, export),
                icon: const Icon(Icons.ios_share_outlined),
                label: Text(l10n.annualStatementSharePdfAction),
              ),
              const SizedBox(height: 8),
            ],
            FilledButton.icon(
              onPressed: () async {
                await Clipboard.setData(ClipboardData(text: export.csv));
                if (context.mounted) {
                  // The sheet closes, so the message shows on the page.
                  final navigator = Navigator.of(context)..pop();
                  ScaffoldMessenger.of(navigator.context).showSnackBar(
                    SnackBar(content: Text(l10n.annualStatementCopiedMessage)),
                  );
                }
              },
              icon: const Icon(Icons.copy_all_outlined),
              label: Text(l10n.annualStatementCopyCsvAction),
            ),
          ],
        ),
      ),
    );
  }

  Future<void> _sharePdf(
    BuildContext context,
    WidgetRef ref,
    GivingStatementExport export,
  ) async {
    final l10n = AppLocalizations.of(context)!;
    final messenger = ScaffoldMessenger.of(context);
    try {
      // The action reports unexpected failures.
      final result = await ref
          .read(givingStatementActionsProvider)
          .sharePdf(
            export,
            title: l10n.annualStatementExportTitle,
            text: l10n.annualStatementSharePdfText,
          );
      if (!context.mounted || !result.completed) {
        return;
      }
      messenger.showSnackBar(
        SnackBar(content: Text(l10n.annualStatementPdfSharedMessage)),
      );
    } catch (error) {
      if (context.mounted) {
        messenger.showSnackBar(
          SnackBar(
            content: Text(
              givingErrorMessage(
                error,
                fallback: l10n.annualStatementActionError,
              ),
            ),
          ),
        );
      }
    }
  }
}
