import 'package:flutter/foundation.dart';

import 'api.dart';
import 'e2e.dart';

/// Who is signed in. The token lives in secure storage, so the app stays logged in.
class Session extends ChangeNotifier {
  Session._();
  static final Session I = Session._();

  Map<String, dynamic>? user;
  bool ready = false;
  String? startupError;

  int get userId => (user?['id'] as num?)?.toInt() ?? 0;
  String get username => user?['username'] as String? ?? '';
  bool get isTeacher => user?['role'] == 'teacher';

  Future<void> init() async {
    await Api.I.load();
    await E2E.I.load();
    Api.I.onUnauthorized = () => logout();
    if (Api.I.token != null) {
      try {
        user = (await Api.I.get('/api/me'))['user'] as Map<String, dynamic>;
      } on ApiException catch (e) {
        if (e.status == 401) {
          await Api.I.setToken(null);
        } else {
          startupError = e.message;
        }
      }
    }
    // Screenshot builds only: --dart-define=DEMO_LOGIN=<email>:<password> signs in a seeded demo account.
    const demo = String.fromEnvironment('DEMO_LOGIN');
    if (user == null && demo.contains(':')) {
      try {
        final i = demo.indexOf(':');
        await login(demo.substring(0, i), demo.substring(i + 1));
      } catch (_) {}
    }
    ready = true;
    notifyListeners();
  }

  Future<void> login(String login, String password) async {
    final r = await Api.I.post('/api/auth/token', {'email': login, 'password': password}) as Map<String, dynamic>;
    await Api.I.setToken(r['token'] as String);
    user = r['user'] as Map<String, dynamic>;
    startupError = null;
    // Unlock (or create) the chat key while we still have the password. Chat can retry later.
    try {
      if (!E2E.I.hasIdentity(userId)) await E2E.I.unlock(password);
    } catch (_) {}
    notifyListeners();
  }

  Future<void> refreshUser() async {
    user = (await Api.I.get('/api/me'))['user'] as Map<String, dynamic>;
    notifyListeners();
  }

  Future<void> logout() async {
    if (user == null && Api.I.token == null) return;
    await Api.I.setToken(null);
    await E2E.I.forget();
    user = null;
    notifyListeners();
  }
}
