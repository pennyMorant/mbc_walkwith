import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

/// The App configuration. `main.dart` resolves it before anything else starts
/// and overrides this provider; the default only serves tests.
final appConfigProvider = Provider<AppConfig>((ref) {
  return AppConfig.fromEnvironment();
});

class AppConfig {
  const AppConfig({
    required this.apiBaseUrl,
    required this.useMockRemoteData,
    this.debugMemberAuthBypass = false,
    this.debugMemberAccessToken = _defaultDebugMemberAccessToken,
  });

  /// Reads the `--dart-define` values of this build and resolves them with
  /// [AppConfig.resolve]. Throws [AppConfigException] when a release or
  /// profile build is missing required configuration or asks for mock data.
  factory AppConfig.fromEnvironment() {
    return AppConfig.resolve(
      isDebugBuild: kDebugMode,
      apiBaseUrl: const String.fromEnvironment('API_BASE_URL'),
      useMockRemoteData: const bool.fromEnvironment('USE_MOCK_REMOTE_DATA'),
      debugMemberAuthBypass: const bool.fromEnvironment(
        'DEBUG_MEMBER_AUTH_BYPASS',
      ),
      debugMemberAccessToken: const String.fromEnvironment(
        'DEBUG_MEMBER_ACCESS_TOKEN',
      ),
    );
  }

  /// Resolves raw define values into a configuration.
  ///
  /// - Debug builds fall back to a local http API when [apiBaseUrl] is empty.
  /// - Release and profile builds require an https [apiBaseUrl].
  /// - Mock remote data is for debug builds only; release and profile builds
  ///   that set [useMockRemoteData] fail instead of showing invented content.
  /// - The member auth bypass is opt-in and only honored in debug builds.
  factory AppConfig.resolve({
    required bool isDebugBuild,
    required String apiBaseUrl,
    required bool useMockRemoteData,
    required bool debugMemberAuthBypass,
    required String debugMemberAccessToken,
  }) {
    if (useMockRemoteData && !isDebugBuild) {
      throw const AppConfigException(
        'USE_MOCK_REMOTE_DATA is only allowed in debug builds. '
        'Build release and profile builds without it.',
      );
    }
    return AppConfig(
      apiBaseUrl: _resolveApiBaseUrl(apiBaseUrl.trim(), isDebugBuild),
      useMockRemoteData: useMockRemoteData,
      debugMemberAuthBypass: isDebugBuild && debugMemberAuthBypass,
      debugMemberAccessToken: debugMemberAccessToken.isEmpty
          ? _defaultDebugMemberAccessToken
          : debugMemberAccessToken,
    );
  }

  final String apiBaseUrl;
  final bool useMockRemoteData;
  final bool debugMemberAuthBypass;
  final String debugMemberAccessToken;
}

/// A build is missing or misusing a required `--dart-define` value.
class AppConfigException implements Exception {
  const AppConfigException(this.message);

  final String message;

  @override
  String toString() => 'AppConfigException: $message';
}

String _resolveApiBaseUrl(String value, bool isDebugBuild) {
  if (value.isEmpty) {
    if (isDebugBuild) {
      return _debugFallbackApiBaseUrl;
    }
    throw const AppConfigException(
      'API_BASE_URL is required for release and profile builds. '
      'Build with --dart-define=API_BASE_URL=https://<api-host>/v1.',
    );
  }
  final uri = Uri.tryParse(value);
  if (uri == null ||
      (uri.scheme != 'http' && uri.scheme != 'https') ||
      uri.host.isEmpty) {
    throw AppConfigException(
      'API_BASE_URL must be an absolute http(s) URL, got "$value".',
    );
  }
  if (!isDebugBuild && uri.scheme != 'https') {
    throw AppConfigException(
      'API_BASE_URL must use https in release and profile builds, '
      'got "$value".',
    );
  }
  return value;
}

const _defaultDebugMemberAccessToken = 'mbc-debug-member-access';
const _debugFallbackApiBaseUrl = 'http://localhost:3020/v1';
