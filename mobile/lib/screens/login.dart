import 'package:flutter/material.dart';

import '../api.dart';
import '../session.dart';
import '../theme.dart';
import '../sky.dart';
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
    return SkyScaffold(
      body: ValueListenableBuilder<Sky>(
        valueListenable: SkyClock.I,
        builder: (context, sky, _) => SafeArea(
          child: Center(
            child: SingleChildScrollView(
              padding: const EdgeInsets.fromLTRB(20, 24, 20, 24),
              child: ConstrainedBox(
                constraints: const BoxConstraints(maxWidth: 420),
                child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
                  Center(
                    child: StoryRing(
                      size: 96,
                      child: Container(
                        decoration: const BoxDecoration(shape: BoxShape.circle, gradient: LinearGradient(begin: Alignment.topLeft, end: Alignment.bottomRight, colors: [Hub.pink, Hub.lav2, Hub.navy])),
                        alignment: Alignment.center,
                        child: const Icon(Icons.school_rounded, color: Colors.white, size: 36),
                      ),
                    ),
                  ),
                  const SizedBox(height: 18),
                  Center(
                    child: Text.rich(TextSpan(children: [
                      TextSpan(text: 'UFE', style: h1(40).copyWith(fontWeight: FontWeight.w900, letterSpacing: -1.8, color: sky.on)),
                      TextSpan(text: 'Hub', style: h1(40).copyWith(fontWeight: FontWeight.w900, letterSpacing: -1.8, color: sky.dark ? Hub.sun : Hub.navy)),
                    ])),
                  ),
                  const SizedBox(height: 6),
                  Text('Мэдээ, хуваарь, чат, AI туслах — нэг дор.', textAlign: TextAlign.center, style: TextStyle(color: sky.onSoft, fontSize: 15, fontWeight: FontWeight.w600)),
                  const SizedBox(height: 28),
                  SkyCard(
                    radius: 28,
                    padding: const EdgeInsets.fromLTRB(18, 22, 18, 18),
                    child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
                      Text('Нэвтрэх', style: h2(22)),
                      const SizedBox(height: 14),
                      TextField(
                        controller: _login,
                        keyboardType: TextInputType.emailAddress,
                        autocorrect: false,
                        textInputAction: TextInputAction.next,
                        decoration: const InputDecoration(hintText: 'Имэйл эсвэл оюутны код', prefixIcon: Icon(Icons.alternate_email_rounded, color: Hub.mute)),
                      ),
                      const SizedBox(height: 10),
                      TextField(
                        controller: _password,
                        obscureText: _obscure,
                        onSubmitted: (_) => _submit(),
                        decoration: InputDecoration(
                          hintText: 'Нууц үг',
                          prefixIcon: const Icon(Icons.lock_outline_rounded, color: Hub.mute),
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
                          child: Row(children: [
                            const Icon(Icons.error_outline_rounded, color: Hub.danger, size: 20),
                            const SizedBox(width: 8),
                            Expanded(child: Text(_error!, style: const TextStyle(color: Hub.danger, fontWeight: FontWeight.w600))),
                          ]),
                        ),
                      ],
                      const SizedBox(height: 16),
                      FilledButton(
                        onPressed: _busy ? null : _submit,
                        child: _busy ? const SizedBox(width: 20, height: 20, child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white)) : const Text('Нэвтрэх'),
                      ),
                      if (_showServer) ...[
                        const SizedBox(height: 12),
                        TextField(
                          controller: _server,
                          keyboardType: TextInputType.url,
                          autocorrect: false,
                          decoration: const InputDecoration(hintText: 'Сервер', helperText: 'Утсаар туршихад компьютерийн LAN IP: http://192.168.x.x:3010'),
                        ),
                      ],
                    ]),
                  ),
                  const SizedBox(height: 16),
                  Text('Бүртгэлгүй бол вэб хувилбар дээр бүртгүүлээд энд нэвтэрнэ үү.', textAlign: TextAlign.center, style: TextStyle(color: sky.onSoft, fontSize: 13)),
                  const SizedBox(height: 4),
                  TextButton.icon(
                    style: TextButton.styleFrom(foregroundColor: sky.on),
                    onPressed: () => setState(() => _showServer = !_showServer),
                    icon: const Icon(Icons.dns_outlined, size: 18),
                    label: const Text('Серверийн хаяг'),
                  ),
                ]),
              ),
            ),
          ),
        ),
      ),
    );
  }
}
