// End-to-end encryption for the messenger — a byte-compatible port of the web's lib/e2e.ts.
//
// - Every user has an ECDH P-256 key pair (JWK). The private key is uploaded wrapped with
//   AES-GCM under a PBKDF2-SHA256 (150 000 rounds) key derived from the password, so the
//   server can't read it. The unwrapped copy lives only in this phone's secure storage.
// - Every chat has a random AES-256-GCM key, wrapped for each member with the pairwise ECDH
//   secret (the shared x-coordinate is the AES key, exactly like WebCrypto's deriveKey).
import 'dart:convert';
import 'dart:math';
import 'dart:typed_data';

import 'package:flutter/foundation.dart' show compute;
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:pointycastle/export.dart';

import 'api.dart';

final _random = Random.secure();
Uint8List _rand(int n) => Uint8List.fromList(List.generate(n, (_) => _random.nextInt(256)));
String b64(List<int> b) => base64Encode(b);
Uint8List unb64(String s) => base64Decode(s);
String _b64url(Uint8List b) => base64Url.encode(b).replaceAll('=', '');
Uint8List _unb64url(String s) => base64Url.decode(base64Url.normalize(s));

BigInt _big(Uint8List b) => b.fold(BigInt.zero, (a, x) => (a << 8) | BigInt.from(x));
Uint8List _bytes(BigInt v, int len) {
  final out = Uint8List(len);
  var x = v;
  for (var i = len - 1; i >= 0; i--) {
    out[i] = (x & BigInt.from(0xff)).toInt();
    x = x >> 8;
  }
  return out;
}

/// PBKDF2-SHA256, 150k rounds → 32-byte AES key. Top level so it can run in an isolate.
Uint8List _pbkdf2(Map<String, Object> a) {
  final d = PBKDF2KeyDerivator(HMac(SHA256Digest(), 64))
    ..init(Pbkdf2Parameters(a['salt'] as Uint8List, 150000, 32));
  return d.process(Uint8List.fromList(utf8.encode(a['password'] as String)));
}

Future<Uint8List> _passwordKey(String password, Uint8List salt) =>
    compute(_pbkdf2, <String, Object>{'password': password, 'salt': salt});

/// AES-256-GCM; ciphertext carries the 16-byte tag at the end (same layout as WebCrypto).
Uint8List _gcm(bool encrypt, Uint8List key, Uint8List iv, Uint8List data) {
  final c = GCMBlockCipher(AESEngine())..init(encrypt, AEADParameters(KeyParameter(key), 128, iv, Uint8List(0)));
  return c.process(data);
}

final _curve = ECDomainParameters('secp256r1');

class E2E {
  E2E._();
  static final E2E I = E2E._();
  static const _store = FlutterSecureStorage();
  static const _key = 'e2e_identity';

  int? _id;
  String? _priv; // private JWK (JSON string)
  final _pairCache = <String, Future<Uint8List>>{};
  final _chatCache = <String, Future<Uint8List>>{};

  Future<void> load() async {
    try {
      final s = await _store.read(key: _key);
      if (s == null) return;
      final j = jsonDecode(s) as Map<String, dynamic>;
      _id = j['id'] as int;
      _priv = j['priv'] as String;
    } catch (_) {}
  }

  bool hasIdentity(int userId) => _id == userId && _priv != null;

  Future<void> forget() async {
    _id = null;
    _priv = null;
    _pairCache.clear();
    _chatCache.clear();
    await _store.delete(key: _key);
  }

  Future<void> _save(int id, String priv) async {
    useIdentity(id, priv);
    await _store.write(key: _key, value: jsonEncode({'id': id, 'priv': priv}));
  }

  /// In-memory only (tests, and the tail of _save).
  void useIdentity(int id, String priv) {
    _id = id;
    _priv = priv;
    _pairCache.clear();
    _chatCache.clear();
  }

  /// `enc_privkey` JSON → private JWK string. Throws on a wrong password.
  static Future<String> unwrapPrivate(String encPriv, String password) async {
    final w = jsonDecode(encPriv) as Map<String, dynamic>;
    final key = await _passwordKey(password, unb64(w['salt']));
    try {
      return utf8.decode(_gcm(false, key, unb64(w['iv']), unb64(w['ct'])));
    } catch (_) {
      throw ApiException('Нууц үг буруу байна.');
    }
  }

  static Future<String> wrapPrivate(String privJwk, String password) async {
    final salt = _rand(16), iv = _rand(12);
    final ct = _gcm(true, await _passwordKey(password, salt), iv, Uint8List.fromList(utf8.encode(privJwk)));
    return jsonEncode({'salt': b64(salt), 'iv': b64(iv), 'ct': b64(ct)});
  }

  /// A fresh P-256 pair as (private JWK, public JWK), the shape WebCrypto exports.
  static (String, String) generatePair() {
    final rnd = FortunaRandom()..seed(KeyParameter(_rand(32)));
    final gen = ECKeyGenerator()..init(ParametersWithRandom(ECKeyGeneratorParameters(_curve), rnd));
    final pair = gen.generateKeyPair();
    final priv = pair.privateKey;
    final pub = pair.publicKey;
    final x = _b64url(_bytes(pub.Q!.x!.toBigInteger()!, 32));
    final y = _b64url(_bytes(pub.Q!.y!.toBigInteger()!, 32));
    return (
      jsonEncode({'crv': 'P-256', 'd': _b64url(_bytes(priv.d!, 32)), 'ext': true, 'key_ops': ['deriveKey'], 'kty': 'EC', 'x': x, 'y': y}),
      jsonEncode({'crv': 'P-256', 'ext': true, 'key_ops': <String>[], 'kty': 'EC', 'x': x, 'y': y}),
    );
  }

  /// While the password is at hand (login / unlock prompt): unwrap the stored private key,
  /// or create the key pair if this account has none yet.
  Future<void> unlock(String password) async {
    final k = await Api.I.get('/api/keys') as Map<String, dynamic>;
    final id = k['id'] as int;
    final pubkey = k['pubkey'] as String?;
    final encPriv = k['enc_privkey'] as String?;
    if (pubkey != null && pubkey.isNotEmpty && encPriv != null && encPriv.isNotEmpty) {
      await _save(id, await unwrapPrivate(encPriv, password));
      return;
    }
    // First time anywhere: generate the pair and upload it wrapped.
    final (privJwk, pubJwk) = generatePair();
    await Api.I.put('/api/keys', {'pubkey': pubJwk, 'enc_privkey': await wrapPrivate(privJwk, password)});
    await _save(id, privJwk);
  }

  /// AES key shared between me and the owner of [peerPub] (ECDH x-coordinate).
  Future<Uint8List> _pairKey(String peerPub) => _pairCache.putIfAbsent(peerPub, () async {
        final me = _priv;
        if (me == null) throw ApiException('Чат түгжээтэй байна.');
        final pj = jsonDecode(me) as Map<String, dynamic>;
        final qj = jsonDecode(peerPub) as Map<String, dynamic>;
        final d = _big(_unb64url(pj['d']));
        final q = _curve.curve.createPoint(_big(_unb64url(qj['x'])), _big(_unb64url(qj['y'])));
        final shared = (q * d)!.x!.toBigInteger()!;
        return _bytes(shared, 32);
      });

  String newChatKey() => b64(_rand(32));

  /// Wrap a raw chat key for one member. [by] is my user id (tells them whose public key to use).
  Future<String> wrapChatKey(String rawKey, String memberPub, int by) async {
    final iv = _rand(12);
    final ct = _gcm(true, await _pairKey(memberPub), iv, unb64(rawKey));
    return jsonEncode({'by': by, 'iv': b64(iv), 'ct': b64(ct)});
  }

  /// Unwrap my copy of a chat key. [pubOf] returns the public key of the member who wrapped it.
  Future<Uint8List> openChatKey(String encKey, String? Function(int userId) pubOf) {
    final f = _chatCache.putIfAbsent(encKey, () async {
      final w = jsonDecode(encKey) as Map<String, dynamic>;
      // `pub` is set when the wrapper later reset their password (web lib/e2e.ts does the same).
      final pub = (w['pub'] as String?) ?? pubOf((w['by'] as num).toInt());
      if (pub == null) throw ApiException('Түлхүүр олдсонгүй.');
      return _gcm(false, await _pairKey(pub), unb64(w['iv']), unb64(w['ct']));
    });
    f.catchError((_) {
      _chatCache.remove(encKey);
      return Uint8List(0);
    });
    return f;
  }

  Map<String, String> encryptText(Uint8List key, String text) {
    final iv = _rand(12);
    return {'iv': b64(iv), 'ct': b64(_gcm(true, key, iv, Uint8List.fromList(utf8.encode(text))))};
  }

  String decryptText(Uint8List key, String iv, String ct) => utf8.decode(_gcm(false, key, unb64(iv), unb64(ct)));
}
