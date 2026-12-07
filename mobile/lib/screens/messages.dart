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
  final raw = E2E.I.newChatKey();
  final keys = <String, String>{'$myId': await E2E.I.wrapChatKey(raw, me['pubkey'] as String, myId)};
  for (final m in friends) {
    // A friend with no key pair yet gets "" (pending); a member who holds the key delivers it later.
    final pub = m['pubkey'] as String?;
    keys['${m['id']}'] = pub == null || pub.isEmpty ? '' : await E2E.I.wrapChatKey(raw, pub, myId);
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
  List<Map<String, dynamic>> _chats = [], _requests = [], _friends = [];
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
        _friends = (f['friends'] as List).cast<Map<String, dynamic>>();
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
    // Web /messages: one card — Чатууд / Найзууд switch, «Бүлэг үүсгэх», then the list.
    return Padding(
      padding: const EdgeInsets.fromLTRB(12, 12, 12, 12),
      child: Container(
        decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(16), border: Border.all(color: Hub.line)),
        child: Column(children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(12, 12, 12, 4),
            child: _Switch(index: _seg, badge: _requests.length, onChanged: (i) => setState(() => _seg = i)),
          ),
          Align(
            alignment: Alignment.centerRight,
            child: Padding(
              padding: const EdgeInsets.only(right: 6),
              child: _seg == 0
                  ? TextButton.icon(
                      onPressed: _locked ? null : _newChat,
                      style: TextButton.styleFrom(foregroundColor: Hub.ink2),
                      icon: const Icon(Icons.group_add_outlined, size: 18),
                      label: const Text('Бүлэг үүсгэх', style: TextStyle(fontSize: 13, fontWeight: FontWeight.w500)),
                    )
                  : TextButton.icon(
                      onPressed: () async {
                        await Navigator.of(context).push(MaterialPageRoute(builder: (_) => const FriendsScreen()));
                        _load(quiet: true);
                      },
                      style: TextButton.styleFrom(foregroundColor: Hub.ink2),
                      icon: const Icon(Icons.person_add_alt, size: 18),
                      label: const Text('Найз нэмэх', style: TextStyle(fontSize: 13, fontWeight: FontWeight.w500)),
                    ),
            ),
          ),
          Expanded(child: _seg == 1 ? _friendList() : (_locked ? _Unlock(onUnlocked: () => setState(() {})) : _chatList())),
        ]),
      ),
    );
  }

  Widget _chatList() => RefreshIndicator(
        onRefresh: _load,
        child: _loading || _error != null || _chats.isEmpty
            ? ListView(children: [Status(loading: _loading, error: _error, empty: 'Чат алга. Найзтайгаа шифрлэгдсэн чат эхлүүлээрэй.', onRetry: _load, icon: Icons.lock_outline, actionLabel: 'Чат эхлүүлэх', onAction: _newChat)])
            : ListView.builder(
                padding: const EdgeInsets.fromLTRB(8, 0, 8, 12),
                itemCount: _chats.length,
                itemBuilder: (_, i) {
                  final c = _chats[i];
                  final unread = (c['unread'] as num?)?.toInt() ?? 0;
                  final group = c['is_group'] == 1;
                  final members = (c['members'] as List).cast<Map<String, dynamic>>();
                  final other = members.firstWhere((m) => m['id'] != _me, orElse: () => members.first);
                  return ListTile(
                    onTap: () => _open(c),
                    shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
                    contentPadding: const EdgeInsets.symmetric(horizontal: 8),
                    leading: group ? Avatar(name: c['name'] ?? 'Бүлэг', size: 44, icon: Icons.people_outline) : Avatar(name: other['username'] ?? '', image: other['avatar'], size: 44),
                    title: Text(chatTitle(c, _me), maxLines: 1, overflow: TextOverflow.ellipsis, style: TextStyle(fontSize: 15, fontWeight: unread > 0 ? FontWeight.w700 : FontWeight.w600)),
                    subtitle: Text(
                      unread > 0 ? '$unread шинэ мессеж' : (group ? '${members.length} гишүүн' : (other['student_code'] ?? '')),
                      style: TextStyle(fontSize: 12.5, color: unread > 0 ? Hub.accent : Hub.mute, fontWeight: unread > 0 ? FontWeight.w600 : FontWeight.w400),
                    ),
                    trailing: Column(mainAxisAlignment: MainAxisAlignment.center, crossAxisAlignment: CrossAxisAlignment.end, children: [
                      Text(ago(c['last_at']), style: const TextStyle(color: Hub.mute, fontSize: 12)),
                      if (unread > 0) ...[
                        const SizedBox(height: 4),
                        Container(
                          padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 1),
                          decoration: BoxDecoration(color: Hub.accent, borderRadius: BorderRadius.circular(9)),
                          child: Text('$unread', style: const TextStyle(color: Colors.white, fontSize: 11, fontWeight: FontWeight.w700)),
                        ),
                      ],
                    ]),
                  );
                },
              ),
      );

  Widget _friendList() => RefreshIndicator(
        onRefresh: _load,
        child: _requests.isEmpty && _friends.isEmpty
            ? ListView(children: const [Status(empty: 'Найз алга. Оюутны кодоор найз нэмээрэй.', icon: Icons.person_add_alt)])
            : ListView(padding: const EdgeInsets.fromLTRB(8, 0, 8, 12), children: [
                if (_requests.isNotEmpty) const Padding(padding: EdgeInsets.fromLTRB(8, 4, 8, 6), child: Text('ИРСЭН ХҮСЭЛТ', style: TextStyle(fontSize: 11.5, fontWeight: FontWeight.w700, letterSpacing: 0.8, color: Hub.mute))),
                for (final r in _requests)
                  ListTile(
                    contentPadding: const EdgeInsets.symmetric(horizontal: 8),
                    leading: Avatar(name: r['username'] ?? '', image: r['avatar'], size: 44),
                    title: Text(r['username'] ?? '', style: const TextStyle(fontWeight: FontWeight.w600)),
                    subtitle: Text(r['student_code'] ?? ''),
                    trailing: Row(mainAxisSize: MainAxisSize.min, children: [
                      _SmallBtn(label: 'Зөвшөөрөх', bg: Hub.accent, fg: Colors.white, onTap: () => _answer(r, true)),
                      const SizedBox(width: 6),
                      _SmallBtn(label: 'Татгалзах', bg: Hub.surface2, fg: Hub.ink2, onTap: () => _answer(r, false)),
                    ]),
                  ),
                if (_friends.isNotEmpty) const Padding(padding: EdgeInsets.fromLTRB(8, 10, 8, 6), child: Text('НАЙЗУУД', style: TextStyle(fontSize: 11.5, fontWeight: FontWeight.w700, letterSpacing: 0.8, color: Hub.mute))),
                for (final f in _friends)
                  ListTile(
                    onTap: () async {
                      await openDm(context, f);
                      _load(quiet: true);
                    },
                    shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
                    contentPadding: const EdgeInsets.symmetric(horizontal: 8),
                    leading: Avatar(name: f['username'] ?? '', image: f['avatar'], size: 44),
                    title: Text(f['username'] ?? '', style: const TextStyle(fontWeight: FontWeight.w600)),
                    subtitle: Text(f['student_code'] ?? ''),
                    trailing: const Icon(Icons.chat_bubble_outline_rounded, size: 19, color: Hub.mute),
                  ),
              ]),
      );
}

/// The web's two-way switch: soft indigo fill on the active side, count badge on Найзууд.
class _Switch extends StatelessWidget {
  const _Switch({required this.index, required this.badge, required this.onChanged});
  final int index, badge;
  final ValueChanged<int> onChanged;
  @override
  Widget build(BuildContext context) => Row(children: [
        for (final (i, label) in const [(0, 'Чатууд'), (1, 'Найзууд')])
          Expanded(
            child: Material(
              color: index == i ? Hub.accentSoft : Colors.transparent,
              borderRadius: BorderRadius.circular(10),
              child: InkWell(
                borderRadius: BorderRadius.circular(10),
                onTap: () => onChanged(i),
                child: SizedBox(
                  height: 38,
                  child: Row(mainAxisAlignment: MainAxisAlignment.center, children: [
                    Text(label, style: TextStyle(fontSize: 14, fontWeight: index == i ? FontWeight.w600 : FontWeight.w500, color: index == i ? Hub.accent : Hub.ink2)),
                    if (i == 1 && badge > 0) ...[
                      const SizedBox(width: 6),
                      Container(
                        width: 18,
                        height: 18,
                        alignment: Alignment.center,
                        decoration: const BoxDecoration(color: Hub.accent, shape: BoxShape.circle),
                        child: Text('$badge', style: const TextStyle(color: Colors.white, fontSize: 11, fontWeight: FontWeight.w700)),
                      ),
                    ],
                  ]),
                ),
              ),
            ),
          ),
      ]);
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
    final enc = widget.chat['enc_key'] as String? ?? '';
    if (enc.isEmpty) {
      // Added before I had a key pair: a member who holds the key delivers my copy (web does the same).
      setState(() => _error = 'Чатын түлхүүр тань ирэхийг хүлээж байна. Найз тань чатаа нээмэгц мессежүүд харагдана.');
      return;
    }
    try {
      final raw = await E2E.I.openChatKey(enc, (id) {
        final m = _members.where((m) => m['id'] == id);
        if (m.isNotEmpty) return m.first['pubkey'] as String?;
        // The wrapper has since left the chat: the server sends their key along (same as the web).
        final w = widget.chat['wrapper'] as Map<String, dynamic>?;
        return w != null && w['id'] == id ? w['pubkey'] as String? : null;
      });
      _key = raw;
      _deliverPending(raw);
      await _load();
      _poll = Timer.periodic(const Duration(seconds: 3), (_) => _load());
    } catch (e) {
      setState(() => _error = 'Чатын түлхүүрийг нээж чадсангүй.');
    }
  }

  /// Wrap the chat key for members whose copy is still pending but who now have a key pair.
  Future<void> _deliverPending(Uint8List raw) async {
    for (final m in _members) {
      final pending = m['pending'] == 1 || m['pending'] == true;
      final pub = m['pubkey'] as String?;
      if (!pending || pub == null || pub.isEmpty || m['id'] == widget.me) continue;
      try {
        final encKey = await E2E.I.wrapChatKey(b64(raw), pub, widget.me);
        await Api.I.put('/api/chats/${widget.chat['id']}', {'userId': m['id'], 'encKey': encKey});
      } catch (_) {}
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
