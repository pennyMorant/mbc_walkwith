import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../app/app_routes.dart';
import '../../../core/api/api_error.dart';
import '../../../core/diagnostics/app_error_reporter.dart';
import '../../../core/diagnostics/unexpected_error_reporting.dart';
import '../../../core/identity/current_member.dart';
import '../../../core/platform/external_link_service.dart';
import '../../../l10n/app_localizations.dart';
import '../../../shared/utils/app_formatters.dart';
import '../../../shared/utils/session_retry.dart';
import '../../../shared/widgets/app_markdown_body.dart';
import '../../../shared/widgets/life_error_view.dart';
import '../../../shared/widgets/secondary_app_bar.dart';
import '../application/life_post_actions.dart';
import '../data/life_repository.dart';
import '../domain/event_registration_note.dart';
import '../domain/event_registration_party_choice.dart';
import '../domain/life_post.dart';
import 'event_registration_error_message.dart';
import 'life_post_action.dart';
import 'widgets/event_registration_card.dart';
import 'widgets/event_registration_pending_action.dart';
import 'widgets/life_loading_view.dart';
import 'widgets/life_post_image.dart';
import 'widgets/life_post_unavailable_view.dart';

class LifePostDetailPage extends ConsumerWidget {
  const LifePostDetailPage({super.key, required this.postId});

  final String postId;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final postAsync = ref.watch(lifePostByIdProvider(postId));
    void retry() => retryAfterSessionError(ref, lifePostByIdProvider(postId));

    return Scaffold(
      appBar: SecondaryAppBar(title: '', onBack: () => _goBack(context)),
      body: postAsync.when(
        loading: () => const LifeLoadingView(),
        error: (error, stackTrace) => LifeErrorView(onRetry: retry),
        data: (post) => post == null
            ? LifePostUnavailableView(onBack: () => _goBack(context))
            : LifePostDetailContent(post: post),
      ),
    );
  }

  void _goBack(BuildContext context) {
    if (context.canPop()) {
      context.pop();
      return;
    }
    context.goNamed(AppRouteNames.life);
  }
}

class LifePostDetailContent extends ConsumerStatefulWidget {
  const LifePostDetailContent({
    super.key,
    required this.post,
    this.scrollController,
    this.bottomPadding = 0,
  });

  final LifePost post;
  final ScrollController? scrollController;
  final double bottomPadding;

  @override
  ConsumerState<LifePostDetailContent> createState() =>
      _LifePostDetailContentState();
}

class _LifePostDetailContentState extends ConsumerState<LifePostDetailContent> {
  final _registrationNoteController = TextEditingController();
  EventRegistrationPendingAction? _pendingRegistrationAction;

  /// The party size on the form and whether the member picked it.
  late EventRegistrationPartyChoice _partyChoice;

  /// The note the backend holds; the note on the form is the member's own
  /// edit while it differs.
  String _savedNote = '';
  String? _pendingReadKey;
  String? _lastMarkedReadKey;

  @override
  void initState() {
    super.initState();
    _syncRegistrationFormFromPost(widget.post);
  }

  @override
  void didUpdateWidget(covariant LifePostDetailContent oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.post.id != widget.post.id) {
      _syncRegistrationFormFromPost(widget.post);
      return;
    }
    // The post reloaded, for example after a refusal: what the member
    // entered and has not saved stays (a pick only while the event takes
    // it), and an untouched form follows the registration the backend holds.
    _partyChoice = _partyChoice.keptFor(widget.post);
    final savedNote = widget.post.registrationSummary?.myNote ?? '';
    if (_registrationNoteController.text == _savedNote) {
      _registrationNoteController.text = savedNote;
    }
    _savedNote = savedNote;
  }

  @override
  void dispose() {
    _registrationNoteController.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    final colorScheme = Theme.of(context).colorScheme;
    final post = widget.post;
    // Only chooses the controls; each action resolves the member it runs as.
    final isSignedIn = ref.watch(currentMemberProvider).value != null;
    final detailDateLabel = _detailDateLabel(context, post);
    final partySize = _partyChoice.size;
    final canSend = isSignedIn && partySize != null;
    _scheduleMarkRead(isSignedIn, post);

    return CustomScrollView(
      controller: widget.scrollController,
      slivers: [
        if (lifePostHasImage(post))
          SliverToBoxAdapter(
            child: Padding(
              padding: const EdgeInsets.fromLTRB(20, 0, 20, 18),
              child: LifePostImage(
                post: post,
                borderRadius: BorderRadius.circular(8),
              ),
            ),
          ),
        SliverToBoxAdapter(
          child: Padding(
            padding: const EdgeInsets.fromLTRB(20, 0, 20, 10),
            child: Text(
              post.title,
              style: Theme.of(context).textTheme.headlineSmall
                  ?.copyWith(fontWeight: FontWeight.w800),
            ),
          ),
        ),
        SliverToBoxAdapter(
          child: Padding(
            padding: const EdgeInsets.fromLTRB(20, 0, 20, 12),
            child: AppMarkdownBody(
              data: post.body,
              emptyFallback: l10n.lifePostNoBody,
              emptyColor: colorScheme.onSurfaceVariant,
            ),
          ),
        ),
        if (post.meta.trim().isNotEmpty)
          SliverToBoxAdapter(
            child: Padding(
              padding: const EdgeInsets.fromLTRB(20, 0, 20, 16),
              child: Card(
                margin: EdgeInsets.zero,
                child: Padding(
                  padding: const EdgeInsets.all(16),
                  child: AppMarkdownBody(data: post.meta),
                ),
              ),
            ),
          ),
        if (detailDateLabel != null)
          SliverToBoxAdapter(
            child: Padding(
              padding: const EdgeInsets.fromLTRB(20, 0, 20, 28),
              child: Text(
                detailDateLabel,
                style: Theme.of(context).textTheme.bodySmall?.copyWith(
                  color: colorScheme.onSurfaceVariant,
                  fontWeight: FontWeight.w700,
                ),
              ),
            ),
          ),
        if (post.registrationEnabled)
          SliverToBoxAdapter(
            child: Padding(
              padding: const EdgeInsets.fromLTRB(20, 0, 20, 18),
              child: EventRegistrationCard(
                post: post,
                pendingAction: _pendingRegistrationAction,
                isSignedIn: isSignedIn,
                onSignIn: () =>
                    context.pushNamed(AppRouteNames.memberLoginEmail),
                onRegister: canSend ? () => _registerForEvent(partySize) : null,
                onUpdate: canSend
                    ? () => _updateEventRegistration(partySize)
                    : null,
                onCancel: isSignedIn ? _cancelEventRegistration : null,
                onCheckIn: isSignedIn ? _openCheckInScanner : null,
                noteController: _registrationNoteController,
                partyChoice: _partyChoice,
                onPartySizeChanged: (value) => setState(
                  () =>
                      _partyChoice = EventRegistrationPartyChoice.picked(value),
                ),
              ),
            ),
          ),
        if (lifePostHasAction(post))
          SliverToBoxAdapter(
            child: Padding(
              padding: const EdgeInsets.fromLTRB(20, 0, 20, 18),
              child: Align(
                alignment: Alignment.centerLeft,
                child: FilledButton.icon(
                  onPressed: () => openLifePostAction(
                    context: context,
                    post: post,
                    linkService: ref.read(externalLinkServiceProvider),
                  ),
                  icon: const Icon(Icons.open_in_new),
                  label: Text(lifePostActionLabel(l10n, post)),
                ),
              ),
            ),
          ),
        if (widget.bottomPadding > 0)
          SliverToBoxAdapter(child: SizedBox(height: widget.bottomPadding)),
      ],
    );
  }

  Future<void> _registerForEvent(int partySize) async {
    await _runRegistrationAction(
      pendingAction: EventRegistrationPendingAction.register,
      successMessage: AppLocalizations.of(context)!.eventRegistrationSuccess,
      reportContext: 'registering for an event',
      action: () => ref
          .read(lifePostActionsProvider)
          .registerForEvent(
            widget.post.id,
            partySize: partySize,
            note: _registrationNoteController.text,
          ),
    );
  }

  Future<void> _updateEventRegistration(int partySize) async {
    await _runRegistrationAction(
      pendingAction: EventRegistrationPendingAction.update,
      successMessage: AppLocalizations.of(context)!
          .eventRegistrationUpdateSuccess,
      reportContext: 'updating an event registration',
      action: () => ref
          .read(lifePostActionsProvider)
          .updateEventRegistration(
            widget.post.id,
            partySize: partySize,
            note: _registrationNoteController.text,
          ),
    );
  }

  Future<void> _cancelEventRegistration() async {
    await _runRegistrationAction(
      pendingAction: EventRegistrationPendingAction.cancel,
      successMessage: AppLocalizations.of(context)!
          .eventRegistrationCancelSuccess,
      reportContext: 'cancelling an event registration',
      action: () => ref
          .read(lifePostActionsProvider)
          .cancelEventRegistration(widget.post.id),
    );
  }

  void _openCheckInScanner() {
    context.pushNamed(AppRouteNames.lifeCheckInScan);
  }

  Future<void> _runRegistrationAction({
    required EventRegistrationPendingAction pendingAction,
    required String successMessage,
    required String reportContext,
    required Future<LifePost> Function() action,
  }) async {
    if (_pendingRegistrationAction != null) {
      return;
    }

    setState(() => _pendingRegistrationAction = pendingAction);
    final errorReporter = ref.read(appErrorReporterProvider);
    try {
      final post = await action();
      if (!mounted) {
        return;
      }
      // The form shows the registration the backend now holds: the saved
      // note and party size, or an empty form after cancelling. Clearing it
      // instead would send an empty note with the next save.
      setState(() => _syncRegistrationFormFromPost(post));
      ScaffoldMessenger.of(context)
          .showSnackBar(SnackBar(content: Text(successMessage)));
    } catch (error, stack) {
      // A note too long to send is the member's to shorten, not a failure.
      if (error is! RequestTextTooLong) {
        errorReporter.reportFormSubmitFailure(
          error,
          stack,
          context: reportContext,
        );
      }
      final current = await _reloadedPostFor(error);
      if (!mounted) {
        return;
      }
      final message = eventRegistrationErrorMessage(
        AppLocalizations.of(context)!,
        error,
        current: current,
      );
      ScaffoldMessenger.of(context)
          .showSnackBar(SnackBar(content: Text(message)));
    } finally {
      if (mounted) {
        setState(() => _pendingRegistrationAction = null);
      }
    }
  }

  void _syncRegistrationFormFromPost(LifePost post) {
    _partyChoice = EventRegistrationPartyChoice.startingFor(post);
    _savedNote = post.registrationSummary?.myNote ?? '';
    _registrationNoteController.text = _savedNote;
  }

  /// The post as the reload after a repeat registration shows it, whose
  /// copy depends on whether the member can still change it; null for any
  /// other failure or when it cannot be read.
  Future<LifePost?> _reloadedPostFor(Object error) async {
    if (!mounted ||
        error is! ApiError ||
        error.code != 'registration_already_exists') {
      return null;
    }
    try {
      return await ref.read(lifePostByIdProvider(widget.post.id).future);
    } catch (_) {
      // The detail shows and reports its own failed reload; here it only
      // leaves the post unknown, which picks the copy without an action.
      return null;
    }
  }

  void _scheduleMarkRead(bool isSignedIn, LifePost post) {
    if (!isSignedIn || post.isRead) {
      return;
    }
    final readKey = _markReadKey(post);
    if (_pendingReadKey == readKey || _lastMarkedReadKey == readKey) {
      return;
    }
    _pendingReadKey = readKey;
    WidgetsBinding.instance.addPostFrameCallback((_) async {
      if (!mounted) {
        return;
      }
      var didMarkRead = false;
      final errorReporter = ref.read(appErrorReporterProvider);
      try {
        await ref.read(lifePostActionsProvider).markRead(post);
        didMarkRead = true;
      } catch (error, stack) {
        // Read state is server-owned, so a failed write must not interrupt
        // reading; only a failure in the App is reported.
        errorReporter.reportUnlessExpected(
          error,
          stack,
          context: 'marking a life post read',
        );
      } finally {
        if (mounted && _pendingReadKey == readKey) {
          _pendingReadKey = null;
          if (didMarkRead) {
            _lastMarkedReadKey = readKey;
          }
        }
      }
    });
  }
}

String _markReadKey(LifePost post) {
  return '${post.id}:${post.updatedAt?.toIso8601String() ?? ''}';
}

String? _detailDateLabel(BuildContext context, LifePost post) {
  if (post.startsAt != null) {
    return formatDateRangeByDay(context, post.startsAt!, end: post.endsAt);
  }
  final updatedAt = post.updatedAt;
  return updatedAt == null ? null : formatDateOnly(context, updatedAt);
}
