import 'package:flutter/material.dart';

import '../api.dart';
import '../session.dart';
import '../theme.dart';
import '../widgets.dart';

class LoginScreen extends StatefulWidget {
  const LoginScreen({super.key});
  @override
  State<LoginScreen> createState() => _LoginScreenState();
}

class _LoginScreenState extends State<LoginScreen> {
  final _login = TextEditingController();
  final _password = TextEditingController();
  final _server = TextEditingController(text: Api.I.baseUrl);
  bool _busy = false;
  bool _showServer = false;
  bool _obscure = true;
  String? _error = Session.I.startupError;

  Future<void> _submit() async {
    if (_login.text.trim().isEmpty || _password.text.isEmpty) {
      setState(() => _error = 'Имэйл (эсвэл оюутны код) болон нууц үгээ оруулна уу.');
      return;
    }
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      if (_server.text.trim() != Api.I.baseUrl) await Api.I.setBaseUrl(_server.text);
      await Session.I.login(_login.text.trim(), _password.text);
    } on ApiException catch (e) {
      if (mounted) setState(() => _error = e.message);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      body: SafeArea(
        child: Center(
          child: SingleChildScrollView(
            padding: const EdgeInsets.all(24),
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 420),
              child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
                Center(
                  child: StoryRing(
                    size: 92,
                    child: Container(
                      decoration: const BoxDecoration(shape: BoxShape.circle, gradient: LinearGradient(begin: Alignment.topLeft, end: Alignment.bottomRight, colors: [Hub.lav2, Hub.navy])),
                      alignment: Alignment.center,
                      child: const Icon(Icons.school_outlined, color: Colors.white, size: 34),
                    ),
                  ),
                ),
                const SizedBox(height: 18),
                Center(
                  child: Text.rich(TextSpan(children: [
                    TextSpan(text: 'UFE', style: h1(36).copyWith(fontWeight: FontWeight.w900, letterSpacing: -1.6)),
                    TextSpan(text: 'Hub', style: h1(36).copyWith(fontWeight: FontWeight.w900, letterSpacing: -1.6, color: Hub.navy)),
                  ])),
                ),
                const SizedBox(height: 6),
                const Text('Мэдээ, хуваарь, чат, AI туслах — нэг дор.', textAlign: TextAlign.center, style: TextStyle(color: Hub.mute, fontSize: 15)),
                const SizedBox(height: 32),
                TextField(
                  controller: _login,
                  keyboardType: TextInputType.emailAddress,
                  autocorrect: false,
                  textInputAction: TextInputAction.next,
                  decoration: const InputDecoration(hintText: 'Имэйл эсвэл оюутны код'),
                ),
                const SizedBox(height: 12),
                TextField(
                  controller: _password,
                  obscureText: _obscure,
                  onSubmitted: (_) => _submit(),
                  decoration: InputDecoration(
                    hintText: 'Нууц үг',
                    suffixIcon: IconButton(
                      icon: Icon(_obscure ? Icons.visibility_outlined : Icons.visibility_off_outlined),
                      onPressed: () => setState(() => _obscure = !_obscure),
                      tooltip: _obscure ? 'Нууц үг харах' : 'Нууц үг нуух',
                    ),
                  ),
                ),
                if (_error != null) ...[
                  const SizedBox(height: 12),
                  Container(
                    padding: const EdgeInsets.all(12),
                    decoration: BoxDecoration(color: Hub.pinkS, borderRadius: BorderRadius.circular(16)),
                    child: Text(_error!, style: const TextStyle(color: Hub.danger)),
                  ),
                ],
                const SizedBox(height: 20),
                FilledButton(
                  onPressed: _busy ? null : _submit,
                  child: _busy ? const SizedBox(width: 20, height: 20, child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white)) : const Text('Нэвтрэх'),
                ),
                const SizedBox(height: 16),
                const Text('Бүртгэлгүй бол вэб хувилбар дээр бүртгүүлээд энд нэвтэрнэ үү.', textAlign: TextAlign.center, style: TextStyle(color: Hub.muted, fontSize: 13)),
                const SizedBox(height: 8),
                TextButton.icon(
                  onPressed: () => setState(() => _showServer = !_showServer),
                  icon: const Icon(Icons.dns_outlined, size: 18),
                  label: const Text('Серверийн хаяг'),
                ),
                if (_showServer)
                  TextField(
                    controller: _server,
                    keyboardType: TextInputType.url,
                    autocorrect: false,
                    decoration: const InputDecoration(hintText: 'Сервер', helperText: 'Утсаар туршихад компьютерийн LAN IP: http://192.168.x.x:3010'),
                  ),
              ]),
            ),
          ),
        ),
      ),
    );
  }
}
