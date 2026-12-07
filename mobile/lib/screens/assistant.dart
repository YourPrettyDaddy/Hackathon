import 'dart:async';
import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter_markdown_plus/flutter_markdown_plus.dart';
import 'package:http/http.dart' as http;

import '../api.dart';
import '../theme.dart';
import '../widgets.dart';
import 'common.dart';

class _Msg {
  _Msg(this.role, this.content, {this.pending = false});
  final String role;
  String content;
  bool pending;
  String? error;
}

/// The AI assistant (same /api/chat thread as the web, answers stream in as they are written).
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

  static const _suggestions = [
    'Энэ долоо хоногт ямар шалгалт байгаа вэ?',
    'Бие даалтын ажлын ЭША форматыг тайлбарла',
    'Сургалтын чөлөө яаж авах вэ?',
  ];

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
    return Scaffold(
      appBar: hubAppBar(context, 'AI туслах', actions: [
        IconButton(tooltip: 'Шинэ яриа', onPressed: _busy ? null : _newThread, icon: const Icon(Icons.add_comment_outlined)),
      ]),
      body: Column(children: [
        Expanded(
          child: _loading || _error != null
              ? Status(loading: _loading, error: _error, onRetry: _load)
              : _msgs.isEmpty
                  ? ListView(padding: const EdgeInsets.all(20), children: [
                      const SizedBox(height: 24),
                      const Icon(Icons.auto_awesome, size: 40, color: Hub.accent),
                      const SizedBox(height: 12),
                      const Text('Сайн уу! Хуваарь, шалгалт, журам, ЭША форматын талаар асуугаарай.', textAlign: TextAlign.center, style: TextStyle(fontSize: 16)),
                      const SizedBox(height: 20),
                      for (final s in _suggestions)
                        Padding(
                          padding: const EdgeInsets.only(bottom: 8),
                          child: OutlinedButton(
                            onPressed: () => _send(s),
                            style: OutlinedButton.styleFrom(alignment: Alignment.centerLeft, padding: const EdgeInsets.all(14), shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12))),
                            child: Text(s, style: const TextStyle(color: Hub.ink)),
                          ),
                        ),
                    ])
                  : ListView.builder(
                      controller: _scroll,
                      padding: const EdgeInsets.all(12),
                      itemCount: _msgs.length,
                      itemBuilder: (_, i) => _Bubble(msg: _msgs[i]),
                    ),
        ),
        SafeArea(
          top: false,
          child: Container(
            decoration: const BoxDecoration(color: Hub.surface, border: Border(top: BorderSide(color: Hub.border))),
            padding: const EdgeInsets.fromLTRB(12, 8, 8, 8),
            child: Row(children: [
              Expanded(
                child: TextField(
                  controller: _input,
                  minLines: 1,
                  maxLines: 5,
                  maxLength: 4000,
                  buildCounter: (_, {required currentLength, required isFocused, maxLength}) => null,
                  decoration: const InputDecoration(hintText: 'Асуултаа бичнэ үү…'),
                ),
              ),
              const SizedBox(width: 4),
              IconButton.filled(onPressed: _busy ? null : () => _send(), icon: const Icon(Icons.arrow_upward), tooltip: 'Илгээх'),
            ]),
          ),
        ),
      ]),
    );
  }
}

class _Bubble extends StatelessWidget {
  const _Bubble({required this.msg});
  final _Msg msg;

  @override
  Widget build(BuildContext context) {
    final me = msg.role == 'user';
    return Align(
      alignment: me ? Alignment.centerRight : Alignment.centerLeft,
      child: Container(
        margin: const EdgeInsets.symmetric(vertical: 5),
        constraints: BoxConstraints(maxWidth: MediaQuery.of(context).size.width * (me ? 0.8 : 0.92)),
        padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
        decoration: BoxDecoration(
          color: me ? Hub.accent : Hub.surface,
          border: me ? null : Border.all(color: Hub.border),
          borderRadius: BorderRadius.circular(16),
        ),
        child: me
            ? Text(msg.content, style: const TextStyle(color: Colors.white))
            : Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                if (msg.pending)
                  const Padding(padding: EdgeInsets.all(4), child: SizedBox(width: 18, height: 18, child: CircularProgressIndicator(strokeWidth: 2)))
                else if (msg.content.isNotEmpty)
                  MarkdownBody(
                    data: msg.content,
                    selectable: true,
                    styleSheet: MarkdownStyleSheet.fromTheme(Theme.of(context)).copyWith(
                      p: const TextStyle(fontSize: 15, height: 1.5, color: Hub.ink),
                      blockquoteDecoration: BoxDecoration(color: Hub.successSoft, borderRadius: BorderRadius.circular(8)),
                    ),
                  ),
                if (msg.error != null) Padding(padding: const EdgeInsets.only(top: 6), child: Text(msg.error!, style: const TextStyle(color: Hub.danger))),
              ]),
      ),
    );
  }
}
