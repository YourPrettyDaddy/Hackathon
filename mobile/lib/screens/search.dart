import 'dart:async';

import 'package:flutter/material.dart';

import '../api.dart';
import '../theme.dart';
import '../widgets.dart';
import 'messages.dart';

/// Top-bar search (same /api/search as the web): people by name or student code, and handbook titles.
class SearchScreen extends StatefulWidget {
  const SearchScreen({super.key});
  @override
  State<SearchScreen> createState() => _SearchScreenState();
}

class _SearchScreenState extends State<SearchScreen> {
  final _q = TextEditingController();
  Timer? _debounce;
  List<Map<String, dynamic>> _users = [], _docs = [];
  bool _loading = false;

  @override
  void dispose() {
    _debounce?.cancel();
    super.dispose();
  }

  void _changed(String v) {
    _debounce?.cancel();
    _debounce = Timer(const Duration(milliseconds: 250), () => _search(v));
  }

  Future<void> _search(String v) async {
    if (v.trim().length < 2) {
      setState(() {
        _users = [];
        _docs = [];
      });
      return;
    }
    setState(() => _loading = true);
    try {
      final r = await Api.I.get('/api/search', {'q': v.trim()});
      if (!mounted) return;
      setState(() {
        _users = (r['users'] as List).cast<Map<String, dynamic>>();
        _docs = (r['docs'] as List).cast<Map<String, dynamic>>();
      });
    } catch (_) {
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _addFriend(Map<String, dynamic> u) async {
    try {
      await Api.I.post('/api/friends', {'code': u['student_code']});
      if (mounted) toast(context, '${u['username']}-д найзын хүсэлт илгээлээ.');
    } on ApiException catch (e) {
      if (mounted) toast(context, e.message, error: true);
    }
  }

  @override
  Widget build(BuildContext context) {
    final q = _q.text.trim();
    return Scaffold(
      backgroundColor: Hub.bg,
      appBar: AppBar(
        titleSpacing: 0,
        title: Padding(
          padding: const EdgeInsets.only(right: 12),
          child: TextField(
            controller: _q,
            autofocus: true,
            onChanged: _changed,
            textInputAction: TextInputAction.search,
            decoration: const InputDecoration(hintText: 'Хүн, оюутны код, журам хайх', prefixIcon: Icon(Icons.search, color: Hub.mute), isDense: true),
          ),
        ),
      ),
      body: ListView(padding: const EdgeInsets.all(16), children: [
        if (_loading) const LinearProgressIndicator(minHeight: 2),
        if (q.length < 2)
          const Status(empty: 'Нэр эсвэл оюутны кодоор (жишээ нь B26FA1315) хайна уу.', icon: Icons.search)
        else if (!_loading && _users.isEmpty && _docs.isEmpty)
          const Status(empty: 'Илэрц олдсонгүй.', icon: Icons.search_off_rounded),
        if (_users.isNotEmpty) ...[
          const Padding(padding: EdgeInsets.only(bottom: 8), child: Text('ХҮМҮҮС', style: TextStyle(fontSize: 11.5, fontWeight: FontWeight.w700, letterSpacing: 0.8, color: Hub.mute))),
          Container(
            decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(16), border: Border.all(color: Hub.line)),
            child: Column(children: [
              for (final u in _users)
                ListTile(
                  leading: Avatar(name: u['username'] ?? '', image: u['avatar'], size: 40),
                  title: Text(u['username'] ?? '', style: const TextStyle(fontWeight: FontWeight.w600)),
                  subtitle: Text(u['student_code'] ?? (u['role'] == 'teacher' ? 'Багш' : '')),
                  trailing: u['friend'] == true
                      ? TextButton(onPressed: () => openDm(context, u), child: const Text('Чат бичих'))
                      : (u['student_code'] == null ? null : OutlinedButton(onPressed: () => _addFriend(u), child: const Text('Найз нэмэх'))),
                ),
            ]),
          ),
        ],
        if (_docs.isNotEmpty) ...[
          const Padding(padding: EdgeInsets.fromLTRB(0, 18, 0, 8), child: Text('ЖУРАМ, СТАНДАРТ', style: TextStyle(fontSize: 11.5, fontWeight: FontWeight.w700, letterSpacing: 0.8, color: Hub.mute))),
          Container(
            decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(16), border: Border.all(color: Hub.line)),
            child: Column(children: [
              for (final d in _docs)
                ListTile(
                  leading: const Icon(Icons.menu_book_outlined, color: Hub.accent),
                  title: Text(d['title'] ?? ''),
                  subtitle: const Text('Бүтэн эхийг вэб хувилбар дээр уншина. AI туслахаас асууж болно.'),
                ),
            ]),
          ),
        ],
      ]),
    );
  }
}
