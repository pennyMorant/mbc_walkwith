import 'package:flutter/material.dart';
import 'package:mobile_scanner/mobile_scanner.dart';

import '../../../../l10n/app_localizations.dart';
import 'event_check_in_camera_error_view.dart';

/// The camera preview for onsite check-in with the scan frame, the prompt,
/// progress while a code is sent, and the last check-in failure with a
/// button to scan again. A camera
/// that cannot start shows [EventCheckInCameraErrorView] instead.
class EventCheckInScannerView extends StatelessWidget {
  const EventCheckInScannerView({
    super.key,
    required this.controller,
    required this.isSubmitting,
    required this.errorMessage,
    required this.onDetect,
    required this.onScanAgain,
    required this.onDetectError,
    required this.onRetryCamera,
    required this.onOpenSettings,
  });

  final MobileScannerController controller;
  final bool isSubmitting;
  final String? errorMessage;
  final ValueChanged<BarcodeCapture> onDetect;
  final VoidCallback onScanAgain;
  final void Function(Object error, StackTrace stackTrace) onDetectError;
  final VoidCallback onRetryCamera;
  final VoidCallback onOpenSettings;

  @override
  Widget build(BuildContext context) {
    return Stack(
      fit: StackFit.expand,
      children: [
        MobileScanner(
          controller: controller,
          onDetect: onDetect,
          onDetectError: onDetectError,
          errorBuilder: (context, error) => EventCheckInCameraErrorView(
            permissionDenied:
                error.errorCode == MobileScannerErrorCode.permissionDenied,
            onRetry: onRetryCamera,
            onOpenSettings: onOpenSettings,
          ),
        ),
        // The scan frame and prompt only make sense over a working camera;
        // over the error view they would hide its buttons.
        ValueListenableBuilder<MobileScannerState>(
          valueListenable: controller,
          builder: (context, state, overlay) =>
              state.error == null ? overlay! : const SizedBox.shrink(),
          child: _ScanOverlay(
            isSubmitting: isSubmitting,
            errorMessage: errorMessage,
            onScanAgain: onScanAgain,
          ),
        ),
      ],
    );
  }
}

class _ScanOverlay extends StatelessWidget {
  const _ScanOverlay({
    required this.isSubmitting,
    required this.errorMessage,
    required this.onScanAgain,
  });

  final bool isSubmitting;
  final String? errorMessage;
  final VoidCallback onScanAgain;

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    final colorScheme = Theme.of(context).colorScheme;
    return Stack(
      fit: StackFit.expand,
      children: [
        Container(color: Colors.black.withValues(alpha: 0.28)),
        SafeArea(
          child: Padding(
            padding: const EdgeInsets.all(24),
            child: Column(
              children: [
                const Spacer(),
                Container(
                  width: 260,
                  height: 260,
                  decoration: BoxDecoration(
                    borderRadius: BorderRadius.circular(32),
                    border: Border.all(color: Colors.white, width: 3),
                  ),
                ),
                const SizedBox(height: 24),
                Card(
                  child: Padding(
                    padding: const EdgeInsets.all(18),
                    child: Column(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        Text(
                          l10n.eventCheckInScanPrompt,
                          textAlign: TextAlign.center,
                          style: Theme.of(context).textTheme.titleMedium
                              ?.copyWith(fontWeight: FontWeight.w800),
                        ),
                        if (isSubmitting) ...[
                          const SizedBox(height: 14),
                          const LinearProgressIndicator(),
                        ],
                        if (errorMessage != null) ...[
                          const SizedBox(height: 12),
                          Text(
                            errorMessage!,
                            textAlign: TextAlign.center,
                            style: Theme.of(context).textTheme.bodyMedium
                                ?.copyWith(color: colorScheme.error),
                          ),
                          const SizedBox(height: 12),
                          FilledButton(
                            onPressed: onScanAgain,
                            child: Text(l10n.retryAction),
                          ),
                        ],
                      ],
                    ),
                  ),
                ),
                const Spacer(),
              ],
            ),
          ),
        ),
      ],
    );
  }
}
