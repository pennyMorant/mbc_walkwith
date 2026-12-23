import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';

final sessionStoreProvider = Provider<SessionStore>((ref) {
  return const SecureSessionStore(secureStorage: FlutterSecureStorage());
});

abstract interface class SessionStore {
  Future<String?> readAccessToken();

  Future<void> writeAccessToken(String accessToken);

  Future<void> clearAccessToken();

  Future<String?> readMemberProfileJson();

  Future<void> writeMemberProfileJson(String profileJson);

  Future<void> clearMemberProfileJson();

  Future<void> clearSession();
}

class SecureSessionStore implements SessionStore {
  const SecureSessionStore({required this.secureStorage});

  static const accessTokenKey = 'member_access_token';
  static const memberProfileKey = 'member_profile';

  final FlutterSecureStorage secureStorage;

  @override
  Future<String?> readAccessToken() {
    return secureStorage.read(key: accessTokenKey);
  }

  @override
  Future<void> writeAccessToken(String accessToken) {
    return secureStorage.write(key: accessTokenKey, value: accessToken);
  }

  @override
  Future<void> clearAccessToken() {
    return secureStorage.delete(key: accessTokenKey);
  }

  @override
  Future<String?> readMemberProfileJson() {
    return secureStorage.read(key: memberProfileKey);
  }

  @override
  Future<void> writeMemberProfileJson(String profileJson) {
    return secureStorage.write(key: memberProfileKey, value: profileJson);
  }

  @override
  Future<void> clearMemberProfileJson() {
    return secureStorage.delete(key: memberProfileKey);
  }

  @override
  Future<void> clearSession() async {
    await clearAccessToken();
    await clearMemberProfileJson();
  }
}
