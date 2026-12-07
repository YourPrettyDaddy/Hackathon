// Checks the Dart port against a fixture made with WebCrypto (the web's lib/e2e.ts logic).
// Run: E2E_FIXTURE=/path/fixture.json flutter test test/e2e_interop_test.dart
// The test appends Dart's own output under "dart" so the Node side can verify the reverse direction.
import 'dart:convert';
import 'dart:io';

import 'package:flutter_test/flutter_test.dart';
import 'package:ufe_hub/e2e.dart';

void main() {
  final path = Platform.environment['E2E_FIXTURE'];
  test('web ⇄ app end-to-end encryption interop', () async {
    final f = jsonDecode(File(path!).readAsStringSync()) as Map<String, dynamic>;
    final a = f['A'] as Map<String, dynamic>, b = f['B'] as Map<String, dynamic>;

    // 1. Unwrap a private key the web wrapped with the password.
    expect(await E2E.unwrapPrivate(a['enc'], 'pw-A-12345'), a['priv']);
    await expectLater(E2E.unwrapPrivate(a['enc'], 'wrong-pass'), throwsA(anything));

    // 2. As user B, open the chat key user A wrapped, then read A's message.
    E2E.I.useIdentity(2, b['priv']);
    final raw = await E2E.I.openChatKey(f['wrappedForB'], (id) => id == 1 ? a['pub'] as String : null);
    expect(b64(raw), f['raw']);
    final msg = f['msg'] as Map<String, dynamic>;
    expect(E2E.I.decryptText(raw, msg['iv'], msg['ct']), 'Сайн уу 👋 web-ээс');

    // 3. A new app user C wraps the chat key for A and writes a message (verified in Node).
    final (cPriv, cPub) = E2E.generatePair();
    E2E.I.useIdentity(3, cPriv);
    f['dart'] = {
      'priv': cPriv,
      'pub': cPub,
      'enc': await E2E.wrapPrivate(cPriv, 'pw-C-12345'),
      'wrappedForA': await E2E.I.wrapChatKey(f['raw'], a['pub'], 3),
      'msg': E2E.I.encryptText(raw, 'Сайн уу 🙌 app-аас'),
    };
    File(path).writeAsStringSync(jsonEncode(f));
  }, skip: path == null ? 'set E2E_FIXTURE' : false, timeout: const Timeout(Duration(minutes: 2)));
}
