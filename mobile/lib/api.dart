import 'dart:async';
import 'dart:convert';

import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:http/http.dart' as http;

class ApiException implements Exception {
  ApiException(this.message, [this.status = 400]);
  final String message;
  final int status;
  @override
  String toString() => message;
}

/// Talks to the UFE Hub Next.js API. The session JWT is sent as a Bearer token.
class Api {
  Api._();
  static final Api I = Api._();
  static const _store = FlutterSecureStorage();
  /// Override per build: flutter run --dart-define=HUB_URL=http://192.168.1.5:3010
  static const defaultBase = String.fromEnvironment('HUB_URL', defaultValue: 'http://localhost:3010');

  String baseUrl = defaultBase;
  String? token;

  /// Called when the server rejects the token (expired, or password changed elsewhere).
  void Function()? onUnauthorized;

  Future<void> load() async {
    baseUrl = await _store.read(key: 'base_url') ?? defaultBase;
    token = await _store.read(key: 'token');
  }

  Future<void> setBaseUrl(String url) async {
    baseUrl = url.trim().replaceAll(RegExp(r'/+$'), '');
    await _store.write(key: 'base_url', value: baseUrl);
  }

  Future<void> setToken(String? t) async {
    token = t;
    if (t == null) {
      await _store.delete(key: 'token');
    } else {
      await _store.write(key: 'token', value: t);
    }
  }

  Uri uri(String path, [Map<String, String>? query]) {
    final u = Uri.parse('$baseUrl$path');
    return query == null ? u : u.replace(queryParameters: query);
  }

  Map<String, String> get headers => {
        'content-type': 'application/json',
        if (token != null) 'authorization': 'Bearer $token',
      };

  static const _timeout = Duration(seconds: 30);

  Future<dynamic> get(String path, [Map<String, String>? query]) =>
      _run(() => http.get(uri(path, query), headers: headers));
  Future<dynamic> post(String path, [Object? body]) =>
      _run(() => http.post(uri(path), headers: headers, body: jsonEncode(body ?? {})));
  Future<dynamic> put(String path, [Object? body]) =>
      _run(() => http.put(uri(path), headers: headers, body: jsonEncode(body ?? {})));
  Future<dynamic> patch(String path, [Object? body]) =>
      _run(() => http.patch(uri(path), headers: headers, body: jsonEncode(body ?? {})));
  Future<dynamic> delete(String path, [Object? body]) =>
      _run(() => http.delete(uri(path), headers: headers, body: jsonEncode(body ?? {})));

  /// Raw response (for file downloads).
  Future<http.Response> raw(String path, [Map<String, String>? query]) async {
    final res = await _send(() => http.get(uri(path, query), headers: headers));
    if (res.statusCode >= 400) _fail(res);
    return res;
  }

  Future<http.Response> _send(Future<http.Response> Function() call) async {
    try {
      return await call().timeout(_timeout);
    } on TimeoutException {
      throw ApiException('Сервер хариу өгсөнгүй. Дахин оролдоно уу.', 0);
    } on http.ClientException {
      throw ApiException('Сервертэй холбогдож чадсангүй ($baseUrl).', 0);
    } catch (e) {
      if (e is ApiException) rethrow;
      throw ApiException('Сервертэй холбогдож чадсангүй ($baseUrl).', 0);
    }
  }

  Future<dynamic> _run(Future<http.Response> Function() call) async {
    final res = await _send(call);
    if (res.statusCode >= 400) _fail(res);
    final text = utf8.decode(res.bodyBytes);
    return text.isEmpty ? null : jsonDecode(text);
  }

  Never _fail(http.Response res) {
    String msg = 'Алдаа гарлаа (${res.statusCode}).';
    try {
      final j = jsonDecode(utf8.decode(res.bodyBytes));
      if (j is Map && j['error'] is String) msg = j['error'];
    } catch (_) {}
    if (res.statusCode == 401 && token != null) onUnauthorized?.call();
    throw ApiException(msg, res.statusCode);
  }
}
