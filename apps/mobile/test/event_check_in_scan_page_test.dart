import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/misc.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/core/diagnostics/app_error_reporter.dart';
import 'package:mbc_walkwith/features/life/data/life_repository.dart';
import 'package:mbc_walkwith/features/life/presentation/event_check_in_scan_page.dart';
import 'package:mobile_scanner/mobile_scanner.dart';

import 'life_test_fakes.dart';
import 'member_session_test_support.dart';

void main() {
  late MobileScannerPlatform originalScanner;
  late _FakeScannerPlatform scanner;
  late LocalAppErrorReporter reporter;

  setUp(() {
    originalScanner = MobileScannerPlatform.instance;
    scanner = _FakeScannerPlatform();
    MobileScannerPlatform.instance = scanner;
    reporter = LocalAppErrorReporter(logToConsole: false);
  });

  tearDown(() async {
    MobileScannerPlatform.instance = originalScanner;
    await scanner.barcodes.close();
  });

  Future<void> pumpScanPage(
    WidgetTester tester, {
    required List<Override> overrides,
  }) {
    return tester.pumpWidget(
      lifeTestApp(
        overrides: [
          appErrorReporterProvider.overrideWithValue(reporter),
          ...overrides,
        ],
        home: const EventCheckInScanPage(),
      ),
    );
  }

  testWidgets('an unexpected check-in failure is shown and reported', (
    tester,
  ) async {
    await pumpScanPage(
      tester,
      overrides: [
        memberSessionOverride(lifeTestMember),
        lifeRepositoryProvider.overrideWithValue(FakeLifeRepository()),
      ],
    );
    await tester.pumpAndSettle();

    scanner.scan('CHECK-IN-CODE');
    await tester.pumpAndSettle();

    expect(find.text('This event is no longer available.'), findsOneWidget);
    expect(
      [for (final report in reporter.recentReports) report.context],
      ['checking in to an event with a code'],
    );
  });
}

/// A camera that reports the codes a test scans.
class _FakeScannerPlatform extends MobileScannerPlatform {
  final barcodes = StreamController<BarcodeCapture?>.broadcast();

  /// When set, stopping the camera waits for it.
  Completer<void>? pendingStop;

  void scan(String code) {
    barcodes.add(BarcodeCapture(barcodes: [Barcode(rawValue: code)]));
  }

  @override
  Stream<BarcodeCapture?> get barcodesStream => barcodes.stream;

  @override
  Stream<TorchState> get torchStateStream => const Stream.empty();

  @override
  Stream<double> get zoomScaleStateStream => const Stream.empty();

  @override
  Widget buildCameraView() => const SizedBox.expand();

  @override
  Future<MobileScannerViewAttributes> start(StartOptions startOptions) async {
    return const MobileScannerViewAttributes(
      cameraDirection: CameraFacing.back,
      currentTorchMode: TorchState.unavailable,
      size: Size(640, 480),
    );
  }

  @override
  Future<void> stop() => pendingStop?.future ?? Future.value();

  @override
  Future<void> pause() async {}

  @override
  Future<void> resetZoomScale() async {}

  @override
  Future<void> updateScanWindow(Rect? window) async {}

  @override
  Future<void> dispose() async {}
}
