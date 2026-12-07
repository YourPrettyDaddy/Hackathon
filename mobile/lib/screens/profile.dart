import 'package:flutter/material.dart';

import '../api.dart';
import '../session.dart';
import '../theme.dart';
import '../widgets.dart';

class ProfileScreen extends StatelessWidget {
  const ProfileScreen({super.key});

  @override
  Widget build(BuildContext context) {
    return ListenableBuilder(
      listenable: Session.I,
      builder: (context, _) {
        final u = Session.I.user ?? const {};
        return Scaffold(
          appBar: AppBar(title: const Text('Профайл')),
          body: ListView(padding: const EdgeInsets.all(16), children: [
            Card(
              child: Padding(
                padding: const EdgeInsets.all(20),
                child: Column(children: [
                  Avatar(name: u['username'] ?? '', image: u['avatar'], size: 76),
                  const SizedBox(height: 12),
                  Text(u['username'] ?? '', style: const TextStyle(fontSize: 20, fontWeight: FontWeight.w600)),
                  const SizedBox(height: 4),
                  Text([u['student_code'], u['role'] == 'teacher' ? 'Багш' : 'Оюутан'].where((s) => '${s ?? ''}'.isNotEmpty).join(' · '), style: const TextStyle(color: Hub.muted)),
                ]),
              ),
            ),
            const SizedBox(height: 12),
            Card(
              child: Column(children: [
                ListTile(leading: const Icon(Icons.mail_outline), title: const Text('Имэйл'), subtitle: Text(u['email'] ?? '')),
                if ('${u['phone'] ?? ''}'.isNotEmpty) ListTile(leading: const Icon(Icons.phone_outlined), title: const Text('Утас'), subtitle: Text(u['phone'])),
              ]),
            ),
            const SizedBox(height: 12),
            Card(
              clipBehavior: Clip.antiAlias,
              child: Column(children: [
                ListTile(
                  leading: const Icon(Icons.people_outline),
                  title: const Text('Найзууд'),
                  trailing: const Icon(Icons.chevron_right),
                  onTap: () => Navigator.of(context).push(MaterialPageRoute(builder: (_) => const FriendsScreen())),
                ),
                const Divider(indent: 56),
                ListTile(leading: const Icon(Icons.dns_outlined), title: const Text('Сервер'), subtitle: Text(Api.I.baseUrl)),
              ]),
            ),
            const SizedBox(height: 12),
            const Text('Профайл засах, нууц үг солих, баримт засварлахыг вэб хувилбар дээр хийнэ.', textAlign: TextAlign.center, style: TextStyle(color: Hub.muted, fontSize: 13)),
            const SizedBox(height: 16),
            OutlinedButton.icon(
              style: OutlinedButton.styleFrom(foregroundColor: Hub.danger, minimumSize: const Size(0, 46), side: const BorderSide(color: Hub.border)),
              onPressed: () async {
                Navigator.of(context).popUntil((r) => r.isFirst);
                await Session.I.logout();
              },
              icon: const Icon(Icons.logout),
              label: const Text('Гарах'),
            ),
          ]),
        );
      },
    );
  }
}

class FriendsScreen extends StatefulWidget {
  const FriendsScreen({super.key});
  @override
  State<FriendsScreen> createState() => _FriendsScreenState();
}

class _FriendsScreenState extends State<FriendsScreen> {
  List<Map<String, dynamic>> _friends = [], _incoming = [], _outgoing = [];
  final _code = TextEditingController();
  bool _loading = true;
  String? _error;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    try {
      final r = await Api.I.get('/api/friends');
      setState(() {
        _friends = (r['friends'] as List).cast<Map<String, dynamic>>();
        _incoming = (r['incoming'] as List).cast<Map<String, dynamic>>();
        _outgoing = (r['outgoing'] as List).cast<Map<String, dynamic>>();
        _error = null;
      });
    } on ApiException catch (e) {
      setState(() => _error = e.message);
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _do(Future<dynamic> Function() call, [String? ok]) async {
    try {
      await call();
      if (ok != null && mounted) toast(context, ok);
      await _load();
    } on ApiException catch (e) {
      if (mounted) toast(context, e.message, error: true);
    }
  }

  Widget _row(Map<String, dynamic> f, {List<Widget> actions = const []}) => ListTile(
        tileColor: Hub.surface,
        leading: Avatar(name: f['username'] ?? '', image: f['avatar']),
        title: Text(f['username'] ?? ''),
        subtitle: Text(f['student_code'] ?? ''),
        trailing: Row(mainAxisSize: MainAxisSize.min, children: actions),
      );

  Widget _head(String t) => Padding(padding: const EdgeInsets.fromLTRB(16, 20, 16, 8), child: Text(t, style: const TextStyle(fontWeight: FontWeight.w600, color: Hub.ink2)));

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Найзууд')),
      body: _loading || _error != null
          ? Status(loading: _loading, error: _error, onRetry: _load)
          : RefreshIndicator(
              onRefresh: _load,
              child: ListView(children: [
                Padding(
                  padding: const EdgeInsets.all(16),
                  child: Row(children: [
                    Expanded(
                      child: TextField(
                        controller: _code,
                        textCapitalization: TextCapitalization.characters,
                        decoration: const InputDecoration(labelText: 'Оюутны код', hintText: 'B26FA1315'),
                      ),
                    ),
                    const SizedBox(width: 8),
                    FilledButton(
                      onPressed: () => _do(() async {
                        final r = await Api.I.post('/api/friends', {'code': _code.text.trim()});
                        _code.clear();
                        return r;
                      }, 'Хүсэлт илгээлээ.'),
                      child: const Text('Нэмэх'),
                    ),
                  ]),
                ),
                if (_incoming.isNotEmpty) ...[
                  _head('Ирсэн хүсэлт'),
                  for (final f in _incoming)
                    _row(f, actions: [
                      IconButton(tooltip: 'Зөвшөөрөх', icon: const Icon(Icons.check_circle, color: Hub.success), onPressed: () => _do(() => Api.I.patch('/api/friends', {'id': f['friendship_id']}))),
                      IconButton(tooltip: 'Татгалзах', icon: const Icon(Icons.cancel_outlined, color: Hub.muted), onPressed: () => _do(() => Api.I.delete('/api/friends', {'id': f['friendship_id']}))),
                    ]),
                ],
                _head('Найзууд (${_friends.length})'),
                if (_friends.isEmpty) const Padding(padding: EdgeInsets.symmetric(horizontal: 16), child: Text('Одоогоор найз алга.', style: TextStyle(color: Hub.muted))),
                for (final f in _friends) _row(f),
                if (_outgoing.isNotEmpty) ...[
                  _head('Илгээсэн хүсэлт'),
                  for (final f in _outgoing)
                    _row(f, actions: [TextButton(onPressed: () => _do(() => Api.I.delete('/api/friends', {'id': f['friendship_id']})), child: const Text('Цуцлах'))]),
                ],
                const SizedBox(height: 24),
              ]),
            ),
    );
  }
}
