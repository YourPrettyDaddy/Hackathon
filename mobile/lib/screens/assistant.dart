import 'dart:async';
import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter_markdown_plus/flutter_markdown_plus.dart';
import 'package:http/http.dart' as http;

import '../api.dart';
import '../theme.dart';
import '../sky.dart';
import '../widgets.dart';

class _Msg {
  _Msg(this.role, this.content, {this.pending = false});
  final String role;
  String content;
  bool pending;
  String? error;
}

/// AI туслах — same /api/chat thread as the web; answers stream in as they are written.
class AssistantScreen extends StatefulWidget {
  const AssistantScreen({super.key});
  @override
  State<AssistantScreen> createState() => _AssistantScreenState();
}

class _AssistantScreenState extends State<AssistantScreen> {
  final _msgs = <_Msg>[];
  final _input = TextEditingController();
  final _scroll = ScrollController();
  bool _loading = true;
  bool _busy = false;
  String? _error;
  http.Client? _client;

  static const _suggestions = ['Миний шалгалт хэзээ вэ?', 'Өнөөдөр завтай юу?', 'Шалгалтандаа бэлдэх төлөвлөгөө гарга', 'Сургалтын чөлөө яаж авах вэ?'];

  @override
  void initState() {
    super.initState();
    _load();
  }

  @override
  void dispose() {
    _client?.close();
    super.dispose();
  }

  Future<void> _load() async {
    try {
      final r = await Api.I.get('/api/chat');
      setState(() {
        _msgs
          ..clear()
          ..addAll((r['messages'] as List).map((m) => _Msg(m['role'], m['content'] ?? '')));
        _error = null;
      });
      _toBottom();
    } on ApiException catch (e) {
      setState(() => _error = e.message);
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  void _toBottom() {
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (_scroll.hasClients) _scroll.animateTo(_scroll.position.maxScrollExtent, duration: const Duration(milliseconds: 200), curve: Curves.easeOut);
    });
  }

  Future<void> _newThread() async {
    try {
      await Api.I.post('/api/chat/new');
      setState(() => _msgs.clear());
    } on ApiException catch (e) {
      if (mounted) toast(context, e.message, error: true);
    }
  }

  Future<void> _send([String? preset]) async {
    final q = (preset ?? _input.text).trim();
    if (q.isEmpty || _busy) return;
    _input.clear();
    final answer = _Msg('assistant', '', pending: true);
    setState(() {
      _busy = true;
      _msgs.add(_Msg('user', q));
      _msgs.add(answer);
    });
    _toBottom();

    _client = http.Client();
    try {
      final req = http.Request('POST', Api.I.uri('/api/chat'))
        ..headers.addAll(Api.I.headers)
        ..body = jsonEncode({'message': q});
      final res = await _client!.send(req);
      if (res.statusCode >= 400) {
        final body = await res.stream.bytesToString();
        String msg = 'Алдаа гарлаа (${res.statusCode}).';
        try {
          msg = jsonDecode(body)['error'] ?? msg;
        } catch (_) {}
        throw ApiException(msg, res.statusCode);
      }
      var acc = '';
      await for (final chunk in res.stream.transform(utf8.decoder)) {
        acc += chunk;
        // Same protocol as the web: "[[error]]" ends with a message; "[[final]]" carries the answer
        // with the agent's calendar actions resolved; until then hide raw ```action blocks.
        final errParts = acc.split('\n\n[[error]]');
        final parts = errParts.first.split('\n\n[[final]]');
        final content = parts.length > 1 ? parts[1] : parts.first.replaceAll(RegExp(r'```action[\s\S]*?(```|$)'), '').trimRight();
        setState(() {
          answer.content = content;
          answer.pending = content.isEmpty && errParts.length == 1;
          answer.error = errParts.length > 1 ? errParts[1] : null;
        });
        _toBottom();
      }
    } on ApiException catch (e) {
      setState(() => answer.error = e.message);
    } catch (_) {
      setState(() => answer.error = 'Сервертэй холбогдож чадсангүй.');
    } finally {
      _client?.close();
      _client = null;
      if (mounted) {
        setState(() {
          answer.pending = false;
          _busy = false;
        });
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final sky = SkyClock.I.value;
    final keyboard = MediaQuery.of(context).viewInsets.bottom > 0;
    return Scaffold(
      backgroundColor: Colors.transparent,
      body: SafeArea(
        top: false,
        bottom: false,
        child: Column(children: [
          SkyHeader(
            leading: Container(
              width: 48,
              height: 48,
              decoration: BoxDecoration(color: Hub.accentSoft, borderRadius: BorderRadius.circular(14)),
              child: const Icon(Icons.auto_awesome, color: Hub.accent, size: 22),
            ),
            title: 'AI туслах',
            subtitle: 'Хуваарь, журмыг тань мэднэ',
            actions: [SkyIconButton(icon: Icons.add_comment_outlined, tooltip: 'Шинэ яриа', sky: sky, onTap: _busy ? null : _newThread)],
          ),
          Expanded(
            child: _loading || _error != null
                ? Padding(padding: const EdgeInsets.all(16), child: SkyCard(child: Status(loading: _loading, error: _error, onRetry: _load)))
                : ListView(
                    controller: _scroll,
                    padding: const EdgeInsets.fromLTRB(16, 4, 16, 12),
                    children: [
                      if (_msgs.isEmpty)
                        _bubble(
                          ai: true,
                          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                            const Text('Сайн уу! Би таны хичээлийн хуваарь, шалгалт, сургуулийн журам, ЭША форматыг мэднэ. Нэгийг нь туршаад үзээрэй:', style: TextStyle(fontSize: 15, height: 1.45)),
                            const SizedBox(height: 10),
                            Wrap(spacing: 6, runSpacing: 6, children: [
                              for (final s in _suggestions)
                                Material(
                                  color: Hub.surface2,
                                  shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12), side: const BorderSide(color: Hub.line)),
                                  child: InkWell(
                                    borderRadius: BorderRadius.circular(18),
                                    onTap: () => _send(s),
                                    child: Padding(padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 9), child: Text(s, style: const TextStyle(fontSize: 13.5, fontWeight: FontWeight.w600))),
                                  ),
                                ),
                            ]),
                          ]),
                        ),
                      for (final m in _msgs) _message(m),
                    ],
                  ),
          ),
          // Web input: white box with the indigo outline, round soft send button, and the disclaimer.
          Container(
            color: Hub.bg,
            padding: EdgeInsets.fromLTRB(12, 6, 12, keyboard ? 8 : 10),
            child: Column(children: [
              Container(
                decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(14), border: Border.all(color: Hub.accent, width: 1.5)),
                padding: const EdgeInsets.fromLTRB(4, 4, 6, 4),
                child: Row(children: [
                  Expanded(
                    child: TextField(
                      controller: _input,
                      minLines: 1,
                      maxLines: 5,
                      maxLength: 4000,
                      buildCounter: (_, {required currentLength, required isFocused, maxLength}) => null,
                      decoration: const InputDecoration(
                        hintText: 'Асуух эсвэл хуваариа бичээд оруулах…',
                        fillColor: Colors.transparent,
                        border: InputBorder.none,
                        enabledBorder: InputBorder.none,
                        focusedBorder: InputBorder.none,
                      ),
                    ),
                  ),
                  IconButton.filled(
                    style: IconButton.styleFrom(backgroundColor: Hub.accent, disabledBackgroundColor: const Color(0xFFB9B4F0), fixedSize: const Size(40, 40)),
                    onPressed: _busy ? null : () => _send(),
                    icon: const Icon(Icons.arrow_upward_rounded, size: 20),
                    tooltip: 'Илгээх',
                  ),
                ]),
              ),
              const Padding(
                padding: EdgeInsets.only(top: 6),
                child: Text('AI алдаа гаргаж болно. Чухал шийдвэрийн өмнө «Журам» эсвэл сургалтын албанаас шалгаарай.',
                    textAlign: TextAlign.center, style: TextStyle(fontSize: 11.5, color: Hub.mute)),
              ),
            ]),
          ),
        ]),
      ),
    );
  }

  Widget _bubble({required bool ai, required Widget child, bool me = false}) => Align(
        alignment: me ? Alignment.centerRight : Alignment.centerLeft,
        child: Container(
          margin: const EdgeInsets.symmetric(vertical: 5),
          constraints: BoxConstraints(maxWidth: MediaQuery.of(context).size.width * (me ? 0.8 : 0.9)),
          padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
          decoration: BoxDecoration(
            color: me ? Hub.accent : Colors.white,
            borderRadius: BorderRadius.circular(16),
            border: me ? null : Border.all(color: Hub.line),
          ),
          child: child,
        ),
      );

  Widget _message(_Msg m) {
    if (m.role == 'user') return _bubble(ai: false, me: true, child: Text(m.content, style: const TextStyle(color: Colors.white, fontSize: 15)));
    return _bubble(
      ai: true,
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        if (m.pending)
          const _Typing()
        else if (m.content.isNotEmpty)
          MarkdownBody(
            data: m.content,
            selectable: true,
            styleSheet: MarkdownStyleSheet.fromTheme(Theme.of(context)).copyWith(
              p: const TextStyle(fontSize: 15, height: 1.5, color: Hub.ink),
              blockquoteDecoration: BoxDecoration(color: Hub.mintS, borderRadius: BorderRadius.circular(10)),
              code: const TextStyle(backgroundColor: Colors.white, fontSize: 13.5),
            ),
          ),
        if (m.error != null) Padding(padding: const EdgeInsets.only(top: 6), child: Text(m.error!, style: const TextStyle(color: Hub.danger))),
      ]),
    );
  }
}

/// Three bouncing dots while the first words arrive.
class _Typing extends StatefulWidget {
  const _Typing();
  @override
  State<_Typing> createState() => _TypingState();
}

class _TypingState extends State<_Typing> with SingleTickerProviderStateMixin {
  late final _c = AnimationController(vsync: this, duration: const Duration(milliseconds: 900))..repeat();
  @override
  void dispose() {
    _c.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => SizedBox(
        height: 20,
        child: AnimatedBuilder(
          animation: _c,
          builder: (_, _) => Row(mainAxisSize: MainAxisSize.min, children: [
            for (var i = 0; i < 3; i++)
              Padding(
                padding: const EdgeInsets.symmetric(horizontal: 2.5),
                child: Opacity(
                  opacity: 0.35 + 0.65 * (((_c.value * 3 - i) % 3) < 1 ? 1 : 0),
                  child: Container(width: 8, height: 8, decoration: const BoxDecoration(color: Hub.navy, shape: BoxShape.circle)),
                ),
              ),
          ]),
        ),
      );
}
