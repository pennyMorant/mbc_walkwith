import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../app/app_routes.dart';
import '../../../l10n/app_localizations.dart';
import '../../../shared/widgets/app_bottom_sheet_scaffold.dart';
import '../../../shared/widgets/app_loading_state.dart';
import '../../../shared/widgets/app_message_card.dart';
import '../../../shared/widgets/secondary_app_bar.dart';
import '../application/giving_providers.dart';
import '../application/giving_statement_actions.dart';
import 'giving_error_message.dart';
import 'widgets/annual_statement_card.dart';
import 'widgets/annual_statement_export_sheet.dart';
import 'widgets/giving_overview_error_card.dart';

class AnnualStatementsPage extends ConsumerStatefulWidget {
  const AnnualStatementsPage({super.key});

  @override
  ConsumerState<AnnualStatementsPage> createState() =>
      _AnnualStatementsPageState();
}

class _AnnualStatementsPageState extends ConsumerState<AnnualStatementsPage> {
  /// The year whose export is loading or showing. One at a time: a second
  /// export of the member's giving would otherwise run alongside it and its
  /// sheet stack on the first.
  int? _loadingYear;

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    // Null for a guest; it waits for session restore.
    final overviewAsync = ref.watch(memberGivingOverviewProvider);

    return Scaffold(
      appBar: SecondaryAppBar(title: l10n.annualStatementsTitle),
      body: overviewAsync.when(
        loading: () => const AppLoadingState(),
        error: (error, stackTrace) => GivingOverviewErrorCard(
          error: error,
          title: l10n.annualStatementsTitle,
          fallback: l10n.annualStatementLoadError,
        ),
        data: (overview) {
          if (overview == null) {
            return _StatementsGuestView(
              onSignIn: () => context.pushNamed(AppRouteNames.memberLoginEmail),
            );
          }
          if (overview.statements.isEmpty) {
            return ListView(
              padding: const EdgeInsets.fromLTRB(20, 0, 20, 24),
              children: [
                _StatementsMessageCard(body: l10n.annualStatementsEmptyBody),
              ],
            );
          }

          return ListView(
            padding: const EdgeInsets.fromLTRB(20, 0, 20, 24),
            children: [
              for (final statement in overview.statements) ...[
                AnnualStatementCard(
                  statement: statement,
                  isLoading: _loadingYear == statement.taxYear,
                  previewEnabled: _loadingYear == null,
                  onPreview: statement.downloadAvailable
                      ? () => _previewStatement(statement.taxYear)
                      : null,
                ),
                const SizedBox(height: 8),
              ],
            ],
          );
        },
      ),
    );
  }

  Future<void> _previewStatement(int year) async {
    // A second tap can land in the same frame, before the cards disable.
    if (_loadingYear != null) {
      return;
    }
    final messenger = ScaffoldMessenger.of(context);
    final actionError = AppLocalizations.of(context)!
        .annualStatementActionError;
    setState(() => _loadingYear = year);
    try {
      // The action reports unexpected failures.
      final export = await ref
          .read(givingStatementActionsProvider)
          .fetchExport(year);
      if (!mounted) {
        return;
      }
      await showAppBottomSheet<void>(
        context: context,
        heightFactor: 0.85,
        builder: (context) => AnnualStatementExportSheet(export: export),
      );
    } catch (error) {
      if (!mounted) {
        return;
      }
      messenger.showSnackBar(
        SnackBar(
          content: Text(givingErrorMessage(error, fallback: actionError)),
        ),
      );
    } finally {
      if (mounted) {
        setState(() => _loadingYear = null);
      }
    }
  }
}

class _StatementsGuestView extends StatelessWidget {
  const _StatementsGuestView({required this.onSignIn});

  final VoidCallback onSignIn;

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    return ListView(
      padding: const EdgeInsets.fromLTRB(20, 0, 20, 24),
      children: [
        _StatementsMessageCard(
          body: l10n.givingGuestBody,
          action: FilledButton.icon(
            onPressed: onSignIn,
            icon: const Icon(Icons.login),
            label: Text(l10n.memberSignInAction),
          ),
        ),
      ],
    );
  }
}

class _StatementsMessageCard extends StatelessWidget {
  const _StatementsMessageCard({required this.body, this.action});

  final String body;
  final Widget? action;

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    return AppMessageCard(
      title: l10n.annualStatementsTitle,
      body: body,
      action: action,
    );
  }
}
