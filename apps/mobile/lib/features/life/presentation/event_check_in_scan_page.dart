import 'package:app_settings/app_settings.dart' as device_settings;
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:mobile_scanner/mobile_scanner.dart';

import '../../../app/app_routes.dart';
import '../../../core/diagnostics/app_error_reporter.dart';
import '../../../core/diagnostics/unexpected_error_reporting.dart';
import '../../../core/identity/current_member.dart';
import '../../../l10n/app_localizations.dart';
import '../../../shared/widgets/app_loading_state.dart';
import '../../../shared/widgets/secondary_app_bar.dart';
import '../../../shared/widgets/session_restore_error_view.dart';
import '../application/life_post_actions.dart';
import '../domain/life_post.dart';
import 'event_check_in_error_message.dart';
import 'widgets/event_check_in_scanner_view.dart';

class EventCheckInScanPage extends ConsumerStatefulWidget {
  const EventCheckInScanPage({super.key});

  @override
  ConsumerState<EventCheckInScanPage> createState() =>
      _EventCheckInScanPageState();
}

class _EventCheckInScanPageState extends ConsumerState<EventCheckInScanPage> {
  final MobileScannerController _scannerController = MobileScannerController(
    detectionSpeed: DetectionSpeed.noDuplicates,
  );

  bool _isSubmitting = false;
  String? _errorMessage;
  LifePost? _checkedInPost;
  bool _reportedDetectError = false;

  /// Changes with the member, so an answer to the last member's scan is not
  /// shown to the next one.
  int _memberTurn = 0;

  @override
  void initState() {
    super.initState();
    _scannerController.addListener(_reportCameraError);
  }

  @override
  void dispose() {
    _scannerController.removeListener(_reportCameraError);
    _scannerController.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    // Only chooses the view; the check-in action resolves the member. A
    // restoring session is neither guest nor member.
    final memberAsync = ref.watch(currentMemberProvider);
    ref.listen(currentMemberProvider, (previous, next) {
      if (next.hasValue &&
          previous?.value?.member.id != next.value?.member.id) {
        _startOverForMember();
      }
    });

    return Scaffold(
      appBar: SecondaryAppBar(
        title: l10n.eventCheckInScanTitle,
        onBack: () => _goBack(context),
      ),
      body: memberAsync.when(
        loading: () => const AppLoadingState(),
        error: (error, stackTrace) => const SessionRestoreErrorView(),
        data: (member) => member == null
            ? _SignInRequiredView(
                onSignIn: () =>
                    context.pushNamed(AppRouteNames.memberLoginEmail),
              )
            : _memberView(),
      ),
    );
  }

  Widget _memberView() {
    final checkedInPost = _checkedInPost;
    if (checkedInPost == null) {
      return EventCheckInScannerView(
        controller: _scannerController,
        isSubmitting: _isSubmitting,
        errorMessage: _errorMessage,
        onDetect: _handleScan,
        onScanAgain: _scanAfterFailure,
        onDetectError: _reportDetectError,
        onRetryCamera: _retryCamera,
        onOpenSettings: _openCameraSettings,
      );
    }
    return _CheckInSuccessView(
      post: checkedInPost,
      onViewEvent: () => context.goNamed(
        AppRouteNames.lifePostDetail,
        pathParameters: {'postId': checkedInPost.id},
      ),
      onScanAgain: _scanAgain,
    );
  }

  Future<void> _handleScan(BarcodeCapture capture) async {
    // After a refusal the code is usually still in view: reading it again
    // would resend it and hide why it was refused.
    if (_isSubmitting || _checkedInPost != null || _errorMessage != null) {
      return;
    }
    final memberTurn = _memberTurn;
    final code = capture.barcodes
        .map((barcode) => barcode.rawValue?.trim())
        .whereType<String>()
        .where((value) => value.isNotEmpty)
        .firstOrNull;
    if (code == null) {
      return;
    }
    setState(() {
      _isSubmitting = true;
      _errorMessage = null;
    });
    // The page can close while the camera stops; ref is unusable then.
    final errorReporter = ref.read(appErrorReporterProvider);
    final actions = ref.read(lifePostActionsProvider);
    await _runCamera(
      _scannerController.stop,
      errorReporter,
      reportContext: 'stopping the check-in camera',
    );
    try {
      final post = await actions.checkInWithCode(code);
      if (!mounted || memberTurn != _memberTurn) {
        return;
      }
      setState(() {
        _checkedInPost = post;
        _isSubmitting = false;
      });
    } catch (error, stack) {
      errorReporter.reportUnlessExpected(
        error,
        stack,
        context: 'checking in to an event with a code',
      );
      if (!mounted || memberTurn != _memberTurn) {
        return;
      }
      setState(() {
        _errorMessage = eventCheckInErrorMessage(
          AppLocalizations.of(context)!,
          error,
        );
        _isSubmitting = false;
      });
    }
  }

  /// The camera stays stopped on a refusal until the member scans again.
  Future<void> _scanAfterFailure() async {
    setState(() => _errorMessage = null);
    if (!_scannerController.value.isRunning) {
      await _retryCamera();
    }
  }

  void _startOverForMember() {
    setState(() {
      _memberTurn += 1;
      _checkedInPost = null;
      _errorMessage = null;
      _isSubmitting = false;
    });
  }

  /// Stopping the camera only keeps it from scanning while a code is sent,
  /// so a camera that fails to stop or restart never drops the scan or
  /// leaves the page submitting. The failure is still reported.
  Future<void> _runCamera(
    Future<void> Function() command,
    AppErrorReporter errorReporter, {
    required String reportContext,
  }) async {
    try {
      await command();
    } catch (error, stack) {
      errorReporter.report(error, stack, context: reportContext);
    }
  }

  /// A camera that cannot start shows its error view. Denied camera access
  /// is the member's choice; any other failure is reported, once per error.
  void _reportCameraError() {
    final error = _scannerController.value.error;
    if (error == null ||
        error.errorCode == MobileScannerErrorCode.permissionDenied) {
      return;
    }
    ref
        .read(appErrorReporterProvider)
        .reportUnlessExpected(
          error,
          StackTrace.current,
          context: 'starting the check-in camera',
        );
  }

  /// A frame the scanner could not read leaves the camera running, and the
  /// next frame is read again, so only the first such failure is reported.
  void _reportDetectError(Object error, StackTrace stack) {
    if (_reportedDetectError) {
      return;
    }
    _reportedDetectError = true;
    ref
        .read(appErrorReporterProvider)
        .reportUnlessExpected(
          error,
          stack,
          context: 'reading check-in codes from the camera',
        );
  }

  Future<void> _retryCamera() {
    return _runCamera(
      _scannerController.start,
      ref.read(appErrorReporterProvider),
      reportContext: 'restarting the check-in camera',
    );
  }

  Future<void> _openCameraSettings() async {
    final errorReporter = ref.read(appErrorReporterProvider);
    try {
      await device_settings.AppSettings.openAppSettings();
    } catch (error, stack) {
      // The member can still open settings from the home screen; settings
      // that do not open on a supported device is reported.
      errorReporter.report(error, stack, context: 'opening camera settings');
    }
  }

  void _scanAgain() {
    // The scanner view mounts again and its MobileScanner starts the camera
    // (autoStart); starting it here as well fails while that start runs.
    setState(() {
      _checkedInPost = null;
      _errorMessage = null;
      _isSubmitting = false;
    });
  }

  void _goBack(BuildContext context) {
    if (context.canPop()) {
      context.pop();
      return;
    }
    context.goNamed(AppRouteNames.life);
  }
}

class _CheckInSuccessView extends StatelessWidget {
  const _CheckInSuccessView({
    required this.post,
    required this.onViewEvent,
    required this.onScanAgain,
  });

  final LifePost post;
  final VoidCallback onViewEvent;
  final VoidCallback onScanAgain;

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    final colorScheme = Theme.of(context).colorScheme;

    return Center(
      child: Padding(
        padding: const EdgeInsets.all(24),
        child: Card(
          child: Padding(
            padding: const EdgeInsets.all(22),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                Icon(Icons.check_circle, size: 54, color: colorScheme.primary),
                const SizedBox(height: 14),
                Text(
                  l10n.eventCheckInScanSuccessTitle,
                  style: Theme.of(context).textTheme.titleLarge
                      ?.copyWith(fontWeight: FontWeight.w800),
                ),
                const SizedBox(height: 8),
                Text(
                  post.title,
                  textAlign: TextAlign.center,
                  style: Theme.of(context).textTheme.bodyLarge?.copyWith(
                    color: colorScheme.onSurfaceVariant,
                    fontWeight: FontWeight.w700,
                  ),
                ),
                const SizedBox(height: 18),
                FilledButton.icon(
                  onPressed: onViewEvent,
                  icon: const Icon(Icons.event_available_outlined),
                  label: Text(l10n.eventCheckInScanViewEvent),
                ),
                TextButton(
                  onPressed: onScanAgain,
                  child: Text(l10n.eventCheckInScanAgain),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

class _SignInRequiredView extends StatelessWidget {
  const _SignInRequiredView({required this.onSignIn});

  final VoidCallback onSignIn;

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    return Center(
      child: Padding(
        padding: const EdgeInsets.all(24),
        child: Card(
          child: Padding(
            padding: const EdgeInsets.all(22),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                const Icon(Icons.login, size: 44),
                const SizedBox(height: 12),
                Text(
                  l10n.eventCheckInScanSignInRequired,
                  textAlign: TextAlign.center,
                  style: Theme.of(context).textTheme.titleMedium
                      ?.copyWith(fontWeight: FontWeight.w800),
                ),
                const SizedBox(height: 16),
                FilledButton.icon(
                  onPressed: onSignIn,
                  icon: const Icon(Icons.login),
                  label: Text(l10n.memberSignInAction),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
