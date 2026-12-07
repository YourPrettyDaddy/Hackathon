import 'dart:async';
import 'dart:typed_data';

import 'package:flutter/material.dart';

import '../api.dart';
import '../e2e.dart';
import '../session.dart';
import '../theme.dart';
import '../sky.dart';
import '../widgets.dart';
import 'profile.dart';

String chatTitle(Map<String, dynamic> c, int me) {
  if (c['is_group'] == 1) return (c['name'] as String?)?.isNotEmpty == true ? c['name'] : 'Бүлэг';
  final other = (c['members'] as List).cast<Map<String, dynamic>>().where((m) => m['id'] != me);
  return other.isEmpty ? 'Чат' : other.first['username'] ?? 'Чат';
}

/// Create an encrypted chat with [friends] (one = direct, several = group). The chat key is made
/// here and wrapped for every member, so the server only ever holds wrapped keys. Returns the id.
Future<int> createChat(List<Map<String, dynamic>> friends, {String name = ''}) async {
  final me = await Api.I.get('/api/keys');
  final myId = (me['id'] as num).toInt();
  final missing = friends.where((m) => (m['pubkey'] as String?)?.isNotEmpty != true).map((m) => m['username']);
  if (missing.isNotEmpty) throw ApiException('${missing.join(', ')} чатаа нээгээгүй байна (нэг удаа нэвтэрсний дараа боломжтой).');
  final raw = E2E.I.newChatKey();
  final keys = <String, String>{'$myId': await E2E.I.wrapChatKey(raw, me['pubkey'] as String, myId)};
  for (final m in friends) {
    keys['${m['id']}'] = await E2E.I.wrapChatKey(raw, m['pubkey'] as String, myId);
  }
  final r = await Api.I.post('/api/chats', {
    'memberIds': friends.map((f) => f['id']).toList(),
    'isGroup': friends.length > 1,
    'name': name,
    'keys': keys,
  });
  return (r['id'] as num).toInt();
}

/// Open (or start) the direct chat with one friend.
Future<void> openDm(BuildContext context, Map<String, dynamic> friend) async {
  if (!E2E.I.hasIdentity(Session.I.userId)) {
    toast(context, 'Эхлээд Мессеж хэсэгт чатаа нууц үгээрээ нээнэ үү.');
    return;
  }
  try {
    var r = await Api.I.get('/api/chats');
    final me = (r['me'] as num).toInt();
    bool isDm(Map<String, dynamic> c) => c['is_group'] != 1 && (c['members'] as List).any((m) => m['id'] == friend['id']);
    var chats = (r['chats'] as List).cast<Map<String, dynamic>>();
    if (!chats.any(isDm)) {
      await createChat([friend]);
      r = await Api.I.get('/api/chats');
      chats = (r['chats'] as List).cast<Map<String, dynamic>>();
    }
    final c = chats.firstWhere(isDm);
    if (context.mounted) await Navigator.of(context).push(MaterialPageRoute(builder: (_) => ChatThread(chat: c, me: me)));
  } on ApiException catch (e) {
    if (context.mounted) toast(context, e.message, error: true);
  }
}

/// End-to-end encrypted direct and group chats (same keys and ciphertext as the web).
class MessagesScreen extends StatefulWidget {
  const MessagesScreen({super.key});
  @override
  State<MessagesScreen> createState() => _MessagesScreenState();
}

class _MessagesScreenState extends State<MessagesScreen> {
  List<Map<String, dynamic>> _chats = [], _requests = [];
  int _me = 0;
  int _seg = 0;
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
      final f = await Api.I.get('/api/friends');
      if (!mounted) return;
      setState(() {
        _me = (r['me'] as num).toInt();
        _chats = (r['chats'] as List).cast<Map<String, dynamic>>();
        _requests = (f['incoming'] as List).cast<Map<String, dynamic>>();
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

  Future<void> _answer(Map<String, dynamic> req, bool accept) async {
    try {
      if (accept) {
        await Api.I.patch('/api/friends', {'id': req['friendship_id']});
      } else {
        await Api.I.delete('/api/friends', {'id': req['friendship_id']});
      }
      if (mounted) toast(context, accept ? '${req['username']} одоо таны найз.' : 'Хүсэлтийг устгалаа.');
      _load(quiet: true);
    } on ApiException catch (e) {
      if (mounted) toast(context, e.message, error: true);
    }
  }

  @override
  Widget build(BuildContext context) {
    final sky = SkyClock.I.value;
    final head = SkyHeader(
      title: 'Мессеж',
      subtitle: 'Төгсгөл хүртэл шифрлэгдсэн',
      actions: [
        if (!_locked) SkyIconButton(icon: Icons.edit_square, tooltip: 'Шинэ чат', sky: sky, onTap: _newChat),
        SkyIconButton(
          icon: Icons.people_outline_rounded,
          tooltip: 'Найзууд',
          sky: sky,
          onTap: () async {
            await Navigator.of(context).push(MaterialPageRoute(builder: (_) => const FriendsScreen()));
            _load(quiet: true);
          },
        ),
      ],
    );
    return Scaffold(
      backgroundColor: Colors.transparent,
      body: SafeArea(
        bottom: false,
        child: Column(children: [
          head,
          // White sheet rising from the sky; the list lives on it.
          Expanded(
            child: Container(
              decoration: BoxDecoration(color: Colors.white, borderRadius: const BorderRadius.vertical(top: Radius.circular(30)), boxShadow: SkyCard.shadow),
              child: Column(children: [
                Padding(
                  padding: const EdgeInsets.fromLTRB(16, 16, 16, 6),
                  child: Seg(labels: ['Чатууд', _requests.isEmpty ? 'Хүсэлт' : 'Хүсэлт · ${_requests.length}'], index: _seg, onChanged: (i) => setState(() => _seg = i)),
                ),
                Expanded(child: _seg == 1 ? _requestList() : (_locked ? _Unlock(onUnlocked: () => setState(() {})) : _chatList())),
              ]),
            ),
          ),
        ]),
      ),
    );
  }

  Widget _chatList() => RefreshIndicator(
        onRefresh: _load,
        child: _loading || _error != null || _chats.isEmpty
            ? ListView(children: [Status(loading: _loading, error: _error, empty: 'Чат алга. Найзтайгаа шифрлэгдсэн чат эхлүүлээрэй.', onRetry: _load, icon: Icons.lock_outline, actionLabel: 'Чат эхлүүлэх', onAction: _newChat)])
            : ListView.builder(
                padding: const EdgeInsets.fromLTRB(20, 4, 20, 110),
                itemCount: _chats.length,
                itemBuilder: (_, i) {
                  final c = _chats[i];
                  final unread = (c['unread'] as num?)?.toInt() ?? 0;
                  final group = c['is_group'] == 1;
                  final members = (c['members'] as List).cast<Map<String, dynamic>>();
                  final other = members.firstWhere((m) => m['id'] != _me, orElse: () => members.first);
                  return InkWell(
                    onTap: () => _open(c),
                    borderRadius: BorderRadius.circular(16),
                    child: Padding(
                      padding: const EdgeInsets.symmetric(vertical: 9),
                      child: Row(children: [
                        group ? Avatar(name: c['name'] ?? 'Бүлэг', size: 54, icon: Icons.people_outline) : Avatar(name: other['username'] ?? '', image: other['avatar'], size: 54),
                        const SizedBox(width: 12),
                        Expanded(
                          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                            Text(chatTitle(c, _me), maxLines: 1, overflow: TextOverflow.ellipsis, style: TextStyle(fontSize: 15.5, fontWeight: unread > 0 ? FontWeight.w800 : FontWeight.w700)),
                            const SizedBox(height: 2),
                            Text(
                              unread > 0 ? '$unread шинэ мессеж' : (group ? '${members.length} гишүүн · шифрлэгдсэн' : 'Төгсгөл хүртэл шифрлэгдсэн'),
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              style: TextStyle(color: unread > 0 ? Hub.ink : Hub.mute, fontSize: 14, fontWeight: unread > 0 ? FontWeight.w600 : FontWeight.w400),
                            ),
                          ]),
                        ),
                        Column(crossAxisAlignment: CrossAxisAlignment.end, children: [
                          Text(ago(c['last_at']), style: const TextStyle(color: Hub.mute, fontSize: 12.5)),
                          if (unread > 0) ...[
                            const SizedBox(height: 6),
                            Container(width: 10, height: 10, decoration: const BoxDecoration(color: Hub.navy, shape: BoxShape.circle)),
                          ],
                        ]),
                      ]),
                    ),
                  );
                },
              ),
      );

  Widget _requestList() => RefreshIndicator(
        onRefresh: _load,
        child: _requests.isEmpty
            ? ListView(children: const [Status(empty: 'Найзын хүсэлт алга.', icon: Icons.person_add_alt)])
            : ListView(padding: const EdgeInsets.fromLTRB(20, 4, 20, 110), children: [
                for (final r in _requests)
                  Padding(
                    padding: const EdgeInsets.symmetric(vertical: 9),
                    child: Row(children: [
                      Avatar(name: r['username'] ?? '', image: r['avatar'], size: 54),
                      const SizedBox(width: 12),
                      Expanded(
                        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                          Text(r['username'] ?? '', style: const TextStyle(fontSize: 15.5, fontWeight: FontWeight.w700)),
                          Text(r['student_code'] ?? '', style: const TextStyle(color: Hub.mute, fontSize: 13.5)),
                        ]),
                      ),
                      _SmallBtn(label: 'Зөвшөөрөх', bg: Hub.sun, fg: Hub.sunD, onTap: () => _answer(r, true)),
                      const SizedBox(width: 6),
                      _SmallBtn(label: 'Устгах', bg: Hub.soft, fg: Hub.ink, onTap: () => _answer(r, false)),
                    ]),
                  ),
              ]),
      );
}

class _SmallBtn extends StatelessWidget {
  const _SmallBtn({required this.label, required this.bg, required this.fg, required this.onTap});
  final String label;
  final Color bg, fg;
  final VoidCallback onTap;
  @override
  Widget build(BuildContext context) => Material(
        color: bg,
        borderRadius: BorderRadius.circular(16),
        child: InkWell(
          borderRadius: BorderRadius.circular(16),
          onTap: onTap,
          child: Container(
            height: 34,
            padding: const EdgeInsets.symmetric(horizontal: 12),
            alignment: Alignment.center,
            child: Text(label, style: TextStyle(color: fg, fontSize: 13, fontWeight: FontWeight.w700)),
          ),
        ),
      );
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
      const SizedBox(height: 16),
      Center(
        child: Container(
          width: 72,
          height: 72,
          decoration: const BoxDecoration(shape: BoxShape.circle, color: Hub.navy),
          child: const Icon(Icons.lock_outline, color: Colors.white, size: 32),
        ),
      ),
      const SizedBox(height: 16),
      Text('Чат түгжээтэй', textAlign: TextAlign.center, style: h2(20)),
      const SizedBox(height: 6),
      const Text('Мессежүүд таны төхөөрөмж дээр түгжигдсэн. Энэ утсан дээр нээхийн тулд нууц үгээ оруулна уу.', textAlign: TextAlign.center, style: TextStyle(color: Hub.mute)),
      const SizedBox(height: 20),
      TextField(controller: _pw, obscureText: true, onSubmitted: (_) => _go(), decoration: const InputDecoration(hintText: 'Нууц үг')),
      if (_error != null) Padding(padding: const EdgeInsets.only(top: 8), child: Text(_error!, style: const TextStyle(color: Hub.danger))),
      const SizedBox(height: 14),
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
    final other = _members.firstWhere((m) => m['id'] != widget.me, orElse: () => _members.first);
    final sky = SkyClock.I.value;
    return SkyScaffold(
      appBar: skyAppBar(
        context,
        '',
        titleWidget: Row(children: [
          group ? Avatar(name: widget.chat['name'] ?? 'Бүлэг', size: 38, icon: Icons.people_outline) : Avatar(name: other['username'] ?? '', image: other['avatar'], size: 38),
          const SizedBox(width: 10),
          Expanded(
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text(chatTitle(widget.chat, widget.me), style: h2(17).copyWith(color: sky.on)),
              Row(children: [
                Icon(Icons.lock_rounded, size: 12, color: sky.onSoft),
                const SizedBox(width: 4),
                Text('Төгсгөл хүртэл шифрлэгдсэн', style: TextStyle(fontSize: 12, color: sky.onSoft, fontWeight: FontWeight.w600)),
              ]),
            ]),
          ),
        ]),
      ),
      body: Column(children: [
        Expanded(
          child: _error != null
              ? Center(child: Padding(padding: const EdgeInsets.all(16), child: SkyCard(child: Status(error: _error))))
              : _key == null
                  ? const Status(loading: true)
                  : _msgs.isEmpty
                      ? Center(child: Padding(padding: const EdgeInsets.all(16), child: SkyCard(child: const Status(empty: 'Анхны мессежээ бичээрэй.', icon: Icons.lock_outline))))
                      : ListView.builder(
                          controller: _scroll,
                          padding: const EdgeInsets.fromLTRB(16, 12, 16, 12),
                          itemCount: _msgs.length,
                          itemBuilder: (_, i) {
                            final m = _msgs[i];
                            final mine = m['sender_id'] == widget.me;
                            final text = _plain[(m['id'] as num).toInt()];
                            return Align(
                              alignment: mine ? Alignment.centerRight : Alignment.centerLeft,
                              child: Container(
                                margin: const EdgeInsets.symmetric(vertical: 4),
                                constraints: BoxConstraints(maxWidth: MediaQuery.of(context).size.width * 0.8),
                                padding: const EdgeInsets.fromLTRB(14, 10, 14, 8),
                                decoration: BoxDecoration(
                                  color: mine ? Hub.navy : Colors.white,
                                  borderRadius: BorderRadius.only(
                                    topLeft: const Radius.circular(20),
                                    topRight: const Radius.circular(20),
                                    bottomLeft: Radius.circular(mine ? 20 : 6),
                                    bottomRight: Radius.circular(mine ? 6 : 20),
                                  ),
                                  boxShadow: SkyCard.shadow,
                                ),
                                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                                  if (group && !mine)
                                    Text(_nameOf((m['sender_id'] as num).toInt()), style: const TextStyle(fontSize: 11.5, fontWeight: FontWeight.w700, color: Hub.navy)),
                                  Text(text ?? 'Тайлж чадсангүй', style: TextStyle(color: mine ? Colors.white : (text == null ? Hub.mute : Hub.ink), fontStyle: text == null ? FontStyle.italic : null)),
                                  const SizedBox(height: 2),
                                  Text(hm(m['created_at']), style: TextStyle(fontSize: 11, color: mine ? const Color(0xFFC9D0FF) : Hub.mute)),
                                ]),
                              ),
                            );
                          },
                        ),
        ),
        _Composer(controller: _input, hint: 'Мессеж…', busy: _sending || _key == null, onSend: _send),
      ]),
    );
  }
}

/// Grey pill input with a round navy send button.
class _Composer extends StatelessWidget {
  const _Composer({required this.controller, required this.hint, required this.busy, required this.onSend});
  final TextEditingController controller;
  final String hint;
  final bool busy;
  final VoidCallback onSend;
  @override
  Widget build(BuildContext context) => SafeArea(
        top: false,
        minimum: const EdgeInsets.only(bottom: 8),
        child: Padding(
          padding: const EdgeInsets.fromLTRB(16, 6, 16, 4),
          child: DecoratedBox(
            decoration: BoxDecoration(borderRadius: BorderRadius.circular(28), boxShadow: SkyCard.shadow),
            child: Frosted(
              radius: 28,
              opacity: 0.9,
              child: Padding(
                padding: const EdgeInsets.all(6),
                child: Row(children: [
                  Expanded(
                    child: TextField(
                      controller: controller,
                      minLines: 1,
                      maxLines: 5,
                      decoration: InputDecoration(hintText: hint, fillColor: Colors.transparent, focusedBorder: InputBorder.none),
                    ),
                  ),
                  IconButton.filled(
                    style: IconButton.styleFrom(backgroundColor: Hub.navy, fixedSize: const Size(46, 46)),
                    onPressed: busy ? null : onSend,
                    icon: const Icon(Icons.arrow_upward_rounded),
                    tooltip: 'Илгээх',
                  ),
                ]),
              ),
            ),
          ),
        ),
      );
}

/// Pick friends → one friend = direct chat, several = group.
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
      final id = await createChat(_friends.where((f) => _picked.contains(f['id'])).toList(), name: _name.text.trim());
      if (mounted) Navigator.pop(context, id);
    } on ApiException catch (e) {
      setState(() => _error = e.message);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return SkyScaffold(
      sheet: true,
      appBar: skyAppBar(context, 'Шинэ чат'),
      body: _loading
          ? const Status(loading: true)
          : _friends.isEmpty
              ? const Status(empty: 'Найз алга. Найзууд хэсгээс оюутны кодоор нэмээрэй.', icon: Icons.person_add_alt)
              : Column(children: [
                  if (_picked.length > 1)
                    Padding(padding: const EdgeInsets.fromLTRB(16, 4, 16, 8), child: TextField(controller: _name, decoration: const InputDecoration(hintText: 'Бүлгийн нэр'))),
                  Expanded(
                    child: ListView(padding: const EdgeInsets.symmetric(horizontal: 8), children: [
                      for (final f in _friends)
                        CheckboxListTile(
                          value: _picked.contains(f['id']),
                          onChanged: (v) => setState(() => v == true ? _picked.add(f['id']) : _picked.remove(f['id'])),
                          secondary: Avatar(name: f['username'] ?? '', image: f['avatar'], size: 46),
                          title: Text(f['username'] ?? '', style: const TextStyle(fontWeight: FontWeight.w700)),
                          subtitle: Text(f['student_code'] ?? ''),
                          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
                        ),
                    ]),
                  ),
                  if (_error != null) Padding(padding: const EdgeInsets.symmetric(horizontal: 16), child: Text(_error!, style: const TextStyle(color: Hub.danger))),
                  SafeArea(
                    top: false,
                    child: Padding(
                      padding: const EdgeInsets.all(16),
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
