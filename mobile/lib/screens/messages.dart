import 'dart:async';
import 'dart:typed_data';

import 'package:flutter/material.dart';

import '../api.dart';
import '../e2e.dart';
import '../session.dart';
import '../theme.dart';
import '../widgets.dart';
import 'common.dart';

String chatTitle(Map<String, dynamic> c, int me) {
  if (c['is_group'] == 1) return (c['name'] as String?)?.isNotEmpty == true ? c['name'] : 'Бүлэг';
  final other = (c['members'] as List).cast<Map<String, dynamic>>().where((m) => m['id'] != me);
  return other.isEmpty ? 'Чат' : other.first['username'] ?? 'Чат';
}

/// End-to-end encrypted direct and group chats (same keys and ciphertext as the web).
class MessagesScreen extends StatefulWidget {
  const MessagesScreen({super.key});
  @override
  State<MessagesScreen> createState() => _MessagesScreenState();
}

class _MessagesScreenState extends State<MessagesScreen> {
  List<Map<String, dynamic>> _chats = [];
  int _me = 0;
  bool _loading = true;
  String? _error;
  Timer? _poll;

  bool get _locked => !E2E.I.hasIdentity(Session.I.userId);

  @override
  void initState() {
    super.initState();
    _load();
    _poll = Timer.periodic(const Duration(seconds: 10), (_) => _load(quiet: true));
  }

  @override
  void dispose() {
    _poll?.cancel();
    super.dispose();
  }

  Future<void> _load({bool quiet = false}) async {
    try {
      final r = await Api.I.get('/api/chats');
      if (!mounted) return;
      setState(() {
        _me = (r['me'] as num).toInt();
        _chats = (r['chats'] as List).cast<Map<String, dynamic>>();
        _error = null;
      });
    } on ApiException catch (e) {
      if (!quiet && mounted) setState(() => _error = e.message);
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _open(Map<String, dynamic> c) async {
    await Navigator.of(context).push(MaterialPageRoute(builder: (_) => ChatThread(chat: c, me: _me)));
    _load(quiet: true);
  }

  Future<void> _newChat() async {
    final id = await Navigator.of(context).push<int>(MaterialPageRoute(builder: (_) => const NewChatScreen()));
    if (id == null) return;
    await _load(quiet: true);
    final c = _chats.where((c) => c['id'] == id);
    if (c.isNotEmpty && mounted) _open(c.first);
  }

  @override
  Widget build(BuildContext context) {
    if (_locked) {
      return Scaffold(appBar: hubAppBar(context, 'Чат'), body: _Unlock(onUnlocked: () => setState(() {})));
    }
    return Scaffold(
      appBar: hubAppBar(context, 'Чат'),
      floatingActionButton: FloatingActionButton(heroTag: 'newchat', tooltip: 'Шинэ чат', onPressed: _newChat, child: const Icon(Icons.edit_square)),
      body: RefreshIndicator(
        onRefresh: _load,
        child: _loading || _error != null || _chats.isEmpty
            ? ListView(children: [Status(loading: _loading, error: _error, empty: 'Чат алга. Найзаа сонгоод шифрлэгдсэн чат эхлүүлээрэй.', onRetry: _load, icon: Icons.lock_outline)])
            : ListView.separated(
                itemCount: _chats.length,
                separatorBuilder: (_, _) => const Divider(indent: 72),
                itemBuilder: (_, i) {
                  final c = _chats[i];
                  final unread = (c['unread'] as num?)?.toInt() ?? 0;
                  final group = c['is_group'] == 1;
                  final members = (c['members'] as List).cast<Map<String, dynamic>>();
                  final other = members.firstWhere((m) => m['id'] != _me, orElse: () => members.first);
                  return ListTile(
                    tileColor: Hub.surface,
                    onTap: () => _open(c),
                    leading: group
                        ? const CircleAvatar(radius: 22, backgroundColor: Hub.mint, child: Icon(Icons.group, color: Hub.green))
                        : Avatar(name: other['username'] ?? '', image: other['avatar'], size: 44),
                    title: Text(chatTitle(c, _me), style: TextStyle(fontWeight: unread > 0 ? FontWeight.w700 : FontWeight.w500)),
                    subtitle: Text(group ? '${members.length} гишүүн · 🔒 шифрлэгдсэн' : '🔒 Төгсгөл хүртэл шифрлэгдсэн', style: const TextStyle(fontSize: 12.5)),
                    trailing: Column(mainAxisAlignment: MainAxisAlignment.center, crossAxisAlignment: CrossAxisAlignment.end, children: [
                      Text(ago(c['last_at']), style: Theme.of(context).textTheme.bodySmall),
                      if (unread > 0) ...[const SizedBox(height: 4), Badge(label: Text('$unread'), backgroundColor: Hub.accent)],
                    ]),
                  );
                },
              ),
      ),
    );
  }
}

/// The private chat key is unlocked with the account password (it is never sent to the server).
class _Unlock extends StatefulWidget {
  const _Unlock({required this.onUnlocked});
  final VoidCallback onUnlocked;
  @override
  State<_Unlock> createState() => _UnlockState();
}

class _UnlockState extends State<_Unlock> {
  final _pw = TextEditingController();
  bool _busy = false;
  String? _error;

  Future<void> _go() async {
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      await E2E.I.unlock(_pw.text);
      widget.onUnlocked();
    } on ApiException catch (e) {
      setState(() => _error = e.message);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return ListView(padding: const EdgeInsets.all(24), children: [
      const SizedBox(height: 24),
      const Icon(Icons.lock_outline, size: 44, color: Hub.accent),
      const SizedBox(height: 12),
      const Text('Чат түгжээтэй', textAlign: TextAlign.center, style: TextStyle(fontSize: 20, fontWeight: FontWeight.w600)),
      const SizedBox(height: 6),
      const Text('Мессежүүд төгсгөл хүртэл шифрлэгдсэн. Энэ утсан дээр нээхийн тулд нууц үгээ оруулна уу.', textAlign: TextAlign.center, style: TextStyle(color: Hub.muted)),
      const SizedBox(height: 20),
      TextField(controller: _pw, obscureText: true, onSubmitted: (_) => _go(), decoration: const InputDecoration(labelText: 'Нууц үг')),
      if (_error != null) Padding(padding: const EdgeInsets.only(top: 8), child: Text(_error!, style: const TextStyle(color: Hub.danger))),
      const SizedBox(height: 16),
      FilledButton(onPressed: _busy ? null : _go, child: Text(_busy ? 'Нээж байна…' : 'Нээх')),
    ]);
  }
}

class ChatThread extends StatefulWidget {
  const ChatThread({super.key, required this.chat, required this.me});
  final Map<String, dynamic> chat;
  final int me;
  @override
  State<ChatThread> createState() => _ChatThreadState();
}

class _ChatThreadState extends State<ChatThread> {
  Uint8List? _key;
  final _msgs = <Map<String, dynamic>>[];
  final _plain = <int, String?>{};
  final _input = TextEditingController();
  final _scroll = ScrollController();
  String? _error;
  bool _sending = false;
  Timer? _poll;

  late final _members = (widget.chat['members'] as List).cast<Map<String, dynamic>>();
  String _nameOf(int id) => _members.firstWhere((m) => m['id'] == id, orElse: () => {'username': '?'})['username'] ?? '?';

  @override
  void initState() {
    super.initState();
    _init();
  }

  @override
  void dispose() {
    _poll?.cancel();
    super.dispose();
  }

  Future<void> _init() async {
    try {
      _key = await E2E.I.openChatKey(widget.chat['enc_key'] as String, (id) {
        final m = _members.where((m) => m['id'] == id);
        return m.isEmpty ? null : m.first['pubkey'] as String?;
      });
      await _load();
      _poll = Timer.periodic(const Duration(seconds: 3), (_) => _load());
    } catch (e) {
      setState(() => _error = 'Чатын түлхүүрийг нээж чадсангүй.');
    }
  }

  Future<void> _load() async {
    try {
      final r = await Api.I.get('/api/chats/${widget.chat['id']}');
      final list = (r['messages'] as List).cast<Map<String, dynamic>>();
      final grew = list.length != _msgs.length || (list.isNotEmpty && _msgs.isNotEmpty && list.last['id'] != _msgs.last['id']);
      for (final m in list) {
        final id = (m['id'] as num).toInt();
        if (_plain.containsKey(id)) continue;
        try {
          _plain[id] = E2E.I.decryptText(_key!, m['iv'], m['ct']);
        } catch (_) {
          _plain[id] = null;
        }
      }
      if (!mounted) return;
      setState(() {
        _msgs
          ..clear()
          ..addAll(list);
      });
      if (grew) _toBottom();
    } on ApiException catch (e) {
      if (mounted && _msgs.isEmpty) setState(() => _error = e.message);
    }
  }

  void _toBottom() {
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (_scroll.hasClients) _scroll.jumpTo(_scroll.position.maxScrollExtent);
    });
  }

  Future<void> _send() async {
    final t = _input.text.trim();
    if (t.isEmpty || _key == null) return;
    setState(() => _sending = true);
    try {
      await Api.I.post('/api/chats/${widget.chat['id']}', E2E.I.encryptText(_key!, t));
      _input.clear();
      await _load();
    } on ApiException catch (e) {
      if (mounted) toast(context, e.message, error: true);
    } finally {
      if (mounted) setState(() => _sending = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final group = widget.chat['is_group'] == 1;
    return Scaffold(
      appBar: AppBar(
        title: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Text(chatTitle(widget.chat, widget.me)),
          const Text('🔒 Төгсгөл хүртэл шифрлэгдсэн', style: TextStyle(fontSize: 12, color: Hub.muted, fontWeight: FontWeight.w400)),
        ]),
      ),
      body: Column(children: [
        Expanded(
          child: _error != null
              ? Status(error: _error)
              : _key == null
                  ? const Status(loading: true)
                  : _msgs.isEmpty
                      ? const Status(empty: 'Анхны мессежээ бичээрэй.', icon: Icons.lock_outline)
                      : ListView.builder(
                          controller: _scroll,
                          padding: const EdgeInsets.all(12),
                          itemCount: _msgs.length,
                          itemBuilder: (_, i) {
                            final m = _msgs[i];
                            final mine = m['sender_id'] == widget.me;
                            final text = _plain[(m['id'] as num).toInt()];
                            return Align(
                              alignment: mine ? Alignment.centerRight : Alignment.centerLeft,
                              child: Container(
                                margin: const EdgeInsets.symmetric(vertical: 3),
                                constraints: BoxConstraints(maxWidth: MediaQuery.of(context).size.width * 0.78),
                                padding: const EdgeInsets.fromLTRB(12, 8, 12, 6),
                                decoration: BoxDecoration(
                                  color: mine ? Hub.accent : Hub.surface,
                                  border: mine ? null : Border.all(color: Hub.border),
                                  borderRadius: BorderRadius.circular(16),
                                ),
                                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                                  if (group && !mine) Text(_nameOf((m['sender_id'] as num).toInt()), style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: Hub.accent)),
                                  Text(text ?? '🔒 Тайлж чадсангүй', style: TextStyle(color: mine ? Colors.white : (text == null ? Hub.muted : Hub.ink), fontStyle: text == null ? FontStyle.italic : null)),
                                  const SizedBox(height: 2),
                                  Text(hm(m['created_at']), style: TextStyle(fontSize: 11, color: mine ? Colors.white70 : Hub.muted)),
                                ]),
                              ),
                            );
                          },
                        ),
        ),
        SafeArea(
          top: false,
          child: Container(
            decoration: const BoxDecoration(color: Hub.surface, border: Border(top: BorderSide(color: Hub.border))),
            padding: const EdgeInsets.fromLTRB(12, 8, 8, 8),
            child: Row(children: [
              Expanded(child: TextField(controller: _input, minLines: 1, maxLines: 5, decoration: const InputDecoration(hintText: 'Мессеж…'))),
              const SizedBox(width: 4),
              IconButton.filled(onPressed: _sending || _key == null ? null : _send, icon: const Icon(Icons.send), tooltip: 'Илгээх'),
            ]),
          ),
        ),
      ]),
    );
  }
}

/// Pick friends → one friend = direct chat, several = group. The chat key is made here and
/// wrapped for every member, so the server only ever holds wrapped keys.
class NewChatScreen extends StatefulWidget {
  const NewChatScreen({super.key});
  @override
  State<NewChatScreen> createState() => _NewChatScreenState();
}

class _NewChatScreenState extends State<NewChatScreen> {
  List<Map<String, dynamic>> _friends = [];
  final _picked = <int>{};
  final _name = TextEditingController();
  bool _loading = true, _busy = false;
  String? _error;

  @override
  void initState() {
    super.initState();
    Api.I.get('/api/friends').then((r) {
      setState(() {
        _friends = (r['friends'] as List).cast<Map<String, dynamic>>();
        _loading = false;
      });
    }, onError: (e) => setState(() {
          _error = '$e';
          _loading = false;
        }));
  }

  Future<void> _create() async {
    final group = _picked.length > 1;
    if (group && _name.text.trim().isEmpty) {
      setState(() => _error = 'Бүлгийн нэр оруулна уу.');
      return;
    }
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      final me = await Api.I.get('/api/keys');
      final myId = (me['id'] as num).toInt();
      final members = _friends.where((f) => _picked.contains(f['id'])).toList();
      final missing = members.where((m) => (m['pubkey'] as String?)?.isNotEmpty != true).map((m) => m['username']);
      if (missing.isNotEmpty) throw ApiException('${missing.join(', ')} чат нээгээгүй байна (нэг удаа нэвтэрсний дараа боломжтой).');
      final raw = E2E.I.newChatKey();
      final keys = <String, String>{'$myId': await E2E.I.wrapChatKey(raw, me['pubkey'] as String, myId)};
      for (final m in members) {
        keys['${m['id']}'] = await E2E.I.wrapChatKey(raw, m['pubkey'] as String, myId);
      }
      final r = await Api.I.post('/api/chats', {'memberIds': _picked.toList(), 'isGroup': group, 'name': _name.text.trim(), 'keys': keys});
      if (mounted) Navigator.pop(context, (r['id'] as num).toInt());
    } on ApiException catch (e) {
      setState(() => _error = e.message);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Шинэ чат')),
      body: _loading
          ? const Status(loading: true)
          : _friends.isEmpty
              ? const Status(empty: 'Найз алга. Профайл → Найзууд хэсгээс оюутны кодоор нэмээрэй.', icon: Icons.group_add_outlined)
              : Column(children: [
                  if (_picked.length > 1)
                    Padding(padding: const EdgeInsets.all(12), child: TextField(controller: _name, decoration: const InputDecoration(labelText: 'Бүлгийн нэр'))),
                  Expanded(
                    child: ListView(children: [
                      for (final f in _friends)
                        CheckboxListTile(
                          value: _picked.contains(f['id']),
                          onChanged: (v) => setState(() => v == true ? _picked.add(f['id']) : _picked.remove(f['id'])),
                          secondary: Avatar(name: f['username'] ?? '', image: f['avatar']),
                          title: Text(f['username'] ?? ''),
                          subtitle: Text(f['student_code'] ?? ''),
                        ),
                    ]),
                  ),
                  if (_error != null) Padding(padding: const EdgeInsets.symmetric(horizontal: 16), child: Text(_error!, style: const TextStyle(color: Hub.danger))),
                  SafeArea(
                    top: false,
                    child: Padding(
                      padding: const EdgeInsets.all(12),
                      child: SizedBox(
                        width: double.infinity,
                        child: FilledButton(
                          onPressed: _picked.isEmpty || _busy ? null : _create,
                          child: Text(_busy ? 'Үүсгэж байна…' : (_picked.length > 1 ? 'Бүлэг үүсгэх (${_picked.length})' : 'Чат эхлүүлэх')),
                        ),
                      ),
                    ),
                  ),
                ]),
    );
  }
}
