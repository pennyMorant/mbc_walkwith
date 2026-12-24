import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../app/app_routes.dart';
import '../../../core/diagnostics/app_error_reporter.dart';
import '../../../core/diagnostics/unexpected_error_reporting.dart';
import '../../../core/identity/member_session_repository.dart';
import '../../../l10n/app_localizations.dart';
import '../../../shared/widgets/app_button.dart';
import '../../../shared/widgets/md3_expressive.dart';
import '../../../shared/widgets/secondary_app_bar.dart';
import '../../member_auth/application/member_sign_out_coordinator.dart';
import '../application/member_profile_actions.dart';
import '../domain/member_profile_text_limits.dart';
import 'member_profile_error_message.dart';
import 'member_profile_form_controllers.dart';
import 'member_profile_input_validation.dart';
import 'widgets/member_profile_form_fields.dart';
import 'widgets/member_profile_summary_card.dart';

class MemberProfilePage extends ConsumerStatefulWidget {
  const MemberProfilePage({super.key});

  @override
  ConsumerState<MemberProfilePage> createState() => _MemberProfilePageState();
}

class _MemberProfilePageState extends ConsumerState<MemberProfilePage> {
  final _form = MemberProfileFormControllers();
  bool _isSaving = false;
  bool _isSigningOut = false;
  String? _error;

  @override
  void dispose() {
    _form.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    final session = ref
        .watch(memberSessionProvider)
        .maybeWhen(data: (session) => session, orElse: () => null);
    if (session == null) {
      return Scaffold(
        appBar: SecondaryAppBar(
          title: l10n.memberProfileTitle,
          onBack: _goBack,
        ),
        body: Center(
          child: Padding(
            padding: const EdgeInsets.all(20),
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 400),
              child: Md3ExpressiveEmptyCard(
                icon: Icons.person_outline_rounded,
                title: l10n.memberOptionalSignInTitle,
                body: l10n.lifeTabMemberSignInBody,
                actionLabel: l10n.memberSignInAction,
                actionIcon: Icons.login_rounded,
                onAction: () =>
                    context.pushNamed(AppRouteNames.memberLoginEmail),
              ),
            ),
          ),
        ),
      );
    }
    // A profile that arrives later (the startup check, an admin edit)
    // refills the form unless the member is editing it.
    _form.sync(session.member);
    final member = session.member;
    final colorScheme = Theme.of(context).colorScheme;
    final formEnabled = !_isSaving && !_isSigningOut;

    return Scaffold(
      appBar: SecondaryAppBar(
        title: l10n.memberProfileTitle,
        onBack: _goBack,
        actions: [
          Padding(
            padding: const EdgeInsets.only(right: 12),
            child: IconButton.filledTonal(
              tooltip: l10n.memberSignOutAction,
              onPressed: _isSaving || _isSigningOut
                  ? null
                  : () => _confirmLogout(session),
              icon: _isSigningOut
                  ? SizedBox(
                      width: 18,
                      height: 18,
                      child: CircularProgressIndicator(
                        strokeWidth: 2,
                        color: colorScheme.primary,
                      ),
                    )
                  : const Icon(Icons.logout),
            ),
          ),
        ],
      ),
      body: ListView(
        padding: const EdgeInsets.fromLTRB(20, 4, 20, 28),
        children: [
          MemberProfileSummaryCard(member: member),
          const SizedBox(height: 14),
          MemberProfileFormFields(
            form: _form,
            enabled: formEnabled,
            error: _error,
          ),
          const SizedBox(height: 16),
          AppButton(
            label: l10n.memberProfileSaveAction,
            icon: Icons.save_outlined,
            variant: AppButtonVariant.filled,
            minHeight: 52,
            loading: _isSaving,
            onPressed: _isSaving || _isSigningOut ? null : _save,
          ),
        ],
      ),
    );
  }

  Future<void> _save() async {
    final l10n = AppLocalizations.of(context)!;
    final loaded = _form.loaded;
    if (loaded == null) {
      return;
    }
    final edited = _form.values;
    if (!isValidMemberDisplayName(edited.displayName)) {
      setState(() => _error = l10n.memberProfileNameRequiredError);
      return;
    }
    if (!isValidOptionalMemberYear(edited.faithStartYear) ||
        !isValidOptionalMemberYear(edited.baptizedYear) ||
        !isValidOptionalIsoDate(edited.joinedChurchAt)) {
      setState(() => _error = l10n.memberProfileDateValidationError);
      return;
    }
    setState(() {
      _isSaving = true;
      _error = null;
    });
    try {
      // The action reports unexpected failures.
      final member = await ref
          .read(memberProfileActionsProvider)
          .save(loaded: loaded, edited: edited);
      if (!mounted) {
        return;
      }
      _form.fill(MemberProfileFormValues.fromProfile(member));
      ScaffoldMessenger.of(context)
          .showSnackBar(SnackBar(content: Text(l10n.memberProfileSaved)));
    } on RequestTextTooLong catch (tooLong) {
      if (mounted) {
        setState(() => _error = l10n.textTooLongError(tooLong.max));
      }
    } catch (error) {
      if (mounted) {
        setState(
          () => _error = memberProfileErrorMessage(
            error,
            fallback: l10n.memberProfileRequestError,
            requestInvalid: l10n.formRequestInvalidError,
          ),
        );
      }
    } finally {
      if (mounted) {
        setState(() => _isSaving = false);
      }
    }
  }

  Future<void> _confirmLogout(MemberSession session) async {
    final l10n = AppLocalizations.of(context)!;
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (dialogContext) => AlertDialog(
        title: Text(l10n.memberSignOutAction),
        content: Text(session.member.email),
        actions: [
          TextButton(
            onPressed: () => Navigator.of(dialogContext).pop(false),
            child: Text(MaterialLocalizations.of(context).cancelButtonLabel),
          ),
          FilledButton(
            onPressed: () => Navigator.of(dialogContext).pop(true),
            child: Text(l10n.memberSignOutAction),
          ),
        ],
      ),
    );
    if (confirmed ?? false) {
      await _logout();
    }
  }

  Future<void> _logout() async {
    final signOutError = AppLocalizations.of(context)!.memberSignOutError;
    setState(() {
      _isSigningOut = true;
      _error = null;
    });
    final errorReporter = ref.read(appErrorReporterProvider);
    try {
      await ref.read(memberSignOutCoordinatorProvider).signOut();
      if (mounted && context.canPop()) {
        context.pop();
      }
    } catch (error, stack) {
      // The device signs out even when the backend logout or the local clear
      // fails; what is left is a session restore that failed again or a bug.
      errorReporter.reportUnlessExpected(error, stack, context: 'signing out');
      if (!mounted) {
        return;
      }
      setState(() => _error = signOutError);
    } finally {
      if (mounted) {
        setState(() => _isSigningOut = false);
      }
    }
  }

  void _goBack() {
    if (context.canPop()) {
      context.pop();
      return;
    }
    context.goNamed(AppRouteNames.mine);
  }
}
