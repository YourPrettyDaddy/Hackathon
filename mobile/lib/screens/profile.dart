import 'package:flutter/material.dart';

import '../api.dart';
import '../e2e.dart';
import '../session.dart';
import '../theme.dart';
import '../sky.dart';
import '../widgets.dart';
import 'documents.dart';
import 'feed.dart';
import 'notifications.dart';

/// Profile tab: who I am, campus shortcuts (tiles) and privacy/settings.
class ProfileScreen extends StatefulWidget {
  const ProfileScreen({super.key, this.onGoTab});
  final void Function(int tab)? onGoTab;
  @override
  State<ProfileScreen> createState() => _ProfileScreenState();
}

class _ProfileScreenState extends State<ProfileScreen> {
  int? _classes, _friends, _docs;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    try {
      final c = await Api.I.get('/api/calendar');
      final f = await Api.I.get('/api/friends');
      final d = await Api.I.get('/api/docs');
      if (!mounted) return;
      setState(() {
        _classes = (c['classes'] as List).length + (c['events'] as List).length;
        _friends = (f['friends'] as List).length;
        _docs = (d['docs'] as List).length;
      });
    } catch (_) {}
  }

  void _push(Widget w) async {
    await Navigator.of(context).push(MaterialPageRoute(builder: (_) => w));
    _load();
  }

  @override
  Widget build(BuildContext context) {
    return ListenableBuilder(
      listenable: Session.I,
      builder: (context, _) {
        final u = Session.I.user ?? const {};
        final unlocked = E2E.I.hasIdentity(Session.I.userId);
        final sky = SkyClock.I.value;
        return SkyScaffold(
          appBar: skyAppBar(context, 'Профайл'),
          body: SafeArea(
            bottom: false,
            child: RefreshIndicator(
              onRefresh: _load,
              child: ListView(padding: const EdgeInsets.fromLTRB(12, 0, 12, 32), children: [
                const SizedBox(height: 18),
                // Identity straight on the sky.
                Center(
                  child: Container(
                    padding: const EdgeInsets.all(4),
                    decoration: BoxDecoration(shape: BoxShape.circle, color: Colors.white, boxShadow: SkyCard.shadow),
                    child: Avatar(name: u['username'] ?? '', image: u['avatar'], size: 96),
                  ),
                ),
                const SizedBox(height: 12),
                Text(u['username'] ?? '', textAlign: TextAlign.center, style: h1(26).copyWith(color: sky.on)),
                const SizedBox(height: 2),
                Text(
                  [u['student_code'], u['role'] == 'teacher' ? 'Багш' : 'Оюутан', u['email']].where((s) => '${s ?? ''}'.isNotEmpty).join(' · '),
                  textAlign: TextAlign.center,
                  style: TextStyle(color: sky.onSoft, fontSize: 14, fontWeight: FontWeight.w600),
                ),
                const SizedBox(height: 16),
                SkyCard(
                  padding: const EdgeInsets.symmetric(vertical: 14),
                  child: Row(children: [
                    _Stat(value: _classes, label: 'хуваарь'),
                    const SizedBox(height: 32, child: VerticalDivider(width: 1)),
                    _Stat(value: _friends, label: 'найз'),
                    const SizedBox(height: 32, child: VerticalDivider(width: 1)),
                    _Stat(value: _docs, label: 'баримт'),
                  ]),
                ),
                const SizedBox(height: 22),
                Padding(padding: const EdgeInsets.only(left: 4), child: Text('Кампус', style: h2(19).copyWith(color: sky.lowerOn))),
                const SizedBox(height: 12),
                GridView.count(
                  crossAxisCount: 3,
                  padding: EdgeInsets.zero,
                  shrinkWrap: true,
                  physics: const NeverScrollableScrollPhysics(),
                  mainAxisSpacing: 8,
                  crossAxisSpacing: 8,
                  childAspectRatio: 1.25,
                  children: [
                    _Tile(icon: Icons.description_outlined, label: 'Баримт бичиг', color: Hub.lav, onTap: () => _push(const DocumentsScreen())),
                    _Tile(icon: Icons.person_add_alt, label: 'Найзууд', color: Hub.sun, onTap: () => _push(const FriendsScreen())),
                    _Tile(icon: Icons.campaign_outlined, label: 'Сургуулийн мэдээ', color: Hub.pink, onTap: () => _push(const NewsListScreen())),
                    _Tile(icon: Icons.notifications_none, label: 'Мэдэгдэл', color: Hub.mint, onTap: () => _push(const NotificationsScreen())),
                    _Tile(icon: Icons.calendar_today_outlined, label: 'Хуваарь', color: Hub.lime, onTap: () => widget.onGoTab?.call(1)),
                    _Tile(icon: Icons.auto_awesome_outlined, label: 'AI туслах', color: Hub.lav, onTap: () => widget.onGoTab?.call(2)),
                  ],
                ),
                const SizedBox(height: 22),
                Padding(padding: const EdgeInsets.only(left: 4), child: Text('Нууцлал ба тохиргоо', style: h2(19).copyWith(color: sky.lowerOn))),
                const SizedBox(height: 12),
                SkyCard(
                  padding: EdgeInsets.zero,
                  child: Column(children: [
                    _SettingRow(
                      title: 'Төгсгөл хүртэл шифрлэлт',
                      sub: unlocked ? 'Мессежүүд энэ утсан дээр нээлттэй' : 'Түгжээтэй — Мессеж хэсэгт нууц үгээрээ нээнэ',
                      trailing: _Switch(on: unlocked),
                    ),
                    _SettingRow(title: 'Сервер', sub: Api.I.baseUrl, trailing: const Icon(Icons.dns_outlined, color: Hub.mute)),
                    const _SettingRow(title: 'Профайл засах', sub: 'Нэр, зураг, нууц үгээ вэб хувилбар дээр солино', trailing: Icon(Icons.open_in_new, color: Hub.mute), last: true),
                  ]),
                ),
                const SizedBox(height: 14),
                Material(
                  color: Colors.white,
                  borderRadius: BorderRadius.circular(25),
                  child: InkWell(
                    borderRadius: BorderRadius.circular(25),
                    onTap: () async {
                      final ok = await showDialog<bool>(
                        context: context,
                        builder: (c) => AlertDialog(
                          title: const Text('Гарах уу?'),
                          content: const Text('Энэ утсан дээрх чатын түлхүүр устна. Дахин нэвтрэхэд нууц үгээрээ нээнэ.'),
                          actions: [
                            TextButton(onPressed: () => Navigator.pop(c, false), child: const Text('Болих')),
                            TextButton(onPressed: () => Navigator.pop(c, true), child: const Text('Гарах', style: TextStyle(color: Hub.danger))),
                          ],
                        ),
                      );
                      if (ok == true) await Session.I.logout();
                    },
                    child: const SizedBox(
                      height: 52,
                      child: Row(mainAxisAlignment: MainAxisAlignment.center, children: [
                        Icon(Icons.logout, color: Hub.danger, size: 20),
                        SizedBox(width: 8),
                        Text('Гарах', style: TextStyle(color: Hub.danger, fontWeight: FontWeight.w700, fontSize: 15.5)),
                      ]),
                    ),
                  ),
                ),
              ]),
            ),
          ),
        );
      },
    );
  }
}

class _Tile extends StatelessWidget {
  const _Tile({required this.icon, required this.label, required this.color, required this.onTap});
  final IconData icon;
  final String label;
  final Color color;
  final VoidCallback onTap;
  @override
  Widget build(BuildContext context) => SkyCard(
        radius: 22,
        onTap: onTap,
        padding: const EdgeInsets.fromLTRB(12, 12, 10, 12),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, mainAxisAlignment: MainAxisAlignment.spaceBetween, children: [
          Container(
            width: 38,
            height: 38,
            decoration: BoxDecoration(color: color, borderRadius: BorderRadius.circular(12)),
            child: Icon(icon, size: 21, color: Hub.ink),
          ),
          Text(label, maxLines: 2, style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w700, height: 1.2)),
        ]),
      );
}

class _Stat extends StatelessWidget {
  const _Stat({required this.value, required this.label});
  final int? value;
  final String label;
  @override
  Widget build(BuildContext context) => Expanded(
        child: Column(children: [
          Text(value == null ? '–' : '$value', style: const TextStyle(fontSize: 22, fontWeight: FontWeight.w900, letterSpacing: -0.6)),
          Text(label, textAlign: TextAlign.center, style: const TextStyle(color: Hub.mute, fontSize: 12.5, fontWeight: FontWeight.w600)),
        ]),
      );
}

class _SettingRow extends StatelessWidget {
  const _SettingRow({required this.title, required this.sub, required this.trailing, this.last = false});
  final String title, sub;
  final Widget trailing;
  final bool last;
  @override
  Widget build(BuildContext context) => Container(
        padding: const EdgeInsets.fromLTRB(16, 14, 14, 14),
        decoration: BoxDecoration(border: last ? null : const Border(bottom: BorderSide(color: Hub.line))),
        child: Row(children: [
          Expanded(
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text(title, style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 15)),
              const SizedBox(height: 2),
              Text(sub, style: const TextStyle(color: Hub.mute, fontSize: 13.5)),
            ]),
          ),
          const SizedBox(width: 10),
          trailing,
        ]),
      );
}

/// Read-only status switch (navy when on).
class _Switch extends StatelessWidget {
  const _Switch({required this.on});
  final bool on;
  @override
  Widget build(BuildContext context) => Container(
        width: 50,
        height: 30,
        padding: const EdgeInsets.all(3),
        alignment: on ? Alignment.centerRight : Alignment.centerLeft,
        decoration: BoxDecoration(color: on ? Hub.navy : Hub.line, borderRadius: BorderRadius.circular(15)),
        child: Container(width: 24, height: 24, decoration: const BoxDecoration(color: Colors.white, shape: BoxShape.circle)),
      );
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

  Widget _row(Map<String, dynamic> f, {List<Widget> actions = const []}) => Padding(
        padding: const EdgeInsets.symmetric(vertical: 8),
        child: Row(children: [
          Avatar(name: f['username'] ?? '', image: f['avatar'], size: 50),
          const SizedBox(width: 12),
          Expanded(
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text(f['username'] ?? '', style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 15.5)),
              Text(f['student_code'] ?? '', style: const TextStyle(color: Hub.mute, fontSize: 13.5)),
            ]),
          ),
          ...actions,
        ]),
      );

  Widget _head(String t) => Padding(padding: const EdgeInsets.only(top: 18, bottom: 4), child: Text(t, style: h2(16.5)));

  Widget _btn(String label, Color bg, Color fg, VoidCallback onTap) => Padding(
        padding: const EdgeInsets.only(left: 6),
        child: Material(
          color: bg,
          borderRadius: BorderRadius.circular(16),
          child: InkWell(
            borderRadius: BorderRadius.circular(16),
            onTap: onTap,
            child: Container(height: 34, padding: const EdgeInsets.symmetric(horizontal: 12), alignment: Alignment.center, child: Text(label, style: TextStyle(color: fg, fontSize: 13, fontWeight: FontWeight.w700))),
          ),
        ),
      );

  @override
  Widget build(BuildContext context) {
    return SkyScaffold(
      sheet: true,
      appBar: skyAppBar(context, 'Найзууд'),
      body: _loading || _error != null
          ? Status(loading: _loading, error: _error, onRetry: _load)
          : RefreshIndicator(
              onRefresh: _load,
              child: ListView(padding: const EdgeInsets.fromLTRB(20, 4, 20, 32), children: [
                Container(
                  padding: const EdgeInsets.all(14),
                  decoration: BoxDecoration(color: Hub.sunS, borderRadius: BorderRadius.circular(22)),
                  child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    Text('Найз нэмэх', style: h2(16)),
                    const SizedBox(height: 4),
                    const Text('Оюутны кодоор нь хүсэлт илгээнэ (жишээ нь B26FA1315).', style: TextStyle(color: Hub.ink2, fontSize: 13.5)),
                    const SizedBox(height: 10),
                    Row(children: [
                      Expanded(
                        child: TextField(
                          controller: _code,
                          textCapitalization: TextCapitalization.characters,
                          decoration: const InputDecoration(hintText: 'Оюутны код', fillColor: Colors.white),
                        ),
                      ),
                      const SizedBox(width: 8),
                      SizedBox(
                        width: 96,
                        child: FilledButton(
                          onPressed: () => _do(() async {
                            final r = await Api.I.post('/api/friends', {'code': _code.text.trim()});
                            _code.clear();
                            return r;
                          }, 'Хүсэлт илгээлээ.'),
                          child: const Text('Илгээх'),
                        ),
                      ),
                    ]),
                  ]),
                ),
                if (_incoming.isNotEmpty) ...[
                  _head('Ирсэн хүсэлт'),
                  for (final f in _incoming)
                    _row(f, actions: [
                      _btn('Зөвшөөрөх', Hub.sun, Hub.sunD, () => _do(() => Api.I.patch('/api/friends', {'id': f['friendship_id']}))),
                      _btn('Устгах', Hub.soft, Hub.ink, () => _do(() => Api.I.delete('/api/friends', {'id': f['friendship_id']}))),
                    ]),
                ],
                _head('Найзууд · ${_friends.length}'),
                if (_friends.isEmpty) const Padding(padding: EdgeInsets.symmetric(vertical: 8), child: Text('Одоогоор найз алга.', style: TextStyle(color: Hub.mute))),
                for (final f in _friends) _row(f),
                if (_outgoing.isNotEmpty) ...[
                  _head('Илгээсэн хүсэлт'),
                  for (final f in _outgoing) _row(f, actions: [_btn('Цуцлах', Hub.soft, Hub.ink, () => _do(() => Api.I.delete('/api/friends', {'id': f['friendship_id']})))]),
                ],
              ]),
            ),
    );
  }
}
