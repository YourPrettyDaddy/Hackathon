import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:image_picker/image_picker.dart';
import 'package:intl/intl.dart';

import '../api.dart';
import '../theme.dart';
import '../widgets.dart';
import 'common.dart';

const reactions = [
  ('like', '👍', 'Таалагдлаа'),
  ('love', '❤️', 'Хайртай'),
  ('laugh', '😂', 'Инээдтэй'),
  ('wow', '😮', 'Гайхалтай'),
  ('sad', '😢', 'Харамсалтай'),
  ('idea', '💡', 'Хэрэгтэй'),
];
String emojiOf(String? t) => reactions.firstWhere((r) => r.$1 == t, orElse: () => reactions.first).$2;

class FeedScreen extends StatefulWidget {
  const FeedScreen({super.key});
  @override
  State<FeedScreen> createState() => _FeedScreenState();
}

class _FeedScreenState extends State<FeedScreen> {
  int _seg = 0; // 0 = campus posts, 1 = school news (infosys)

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: hubAppBar(
        context,
        'Мэдээ',
        bottom: PreferredSize(
          preferredSize: const Size.fromHeight(56),
          child: Padding(
            padding: const EdgeInsets.fromLTRB(16, 0, 16, 10),
            child: SegmentedButton<int>(
              segments: const [
                ButtonSegment(value: 0, label: Text('Хамт олон'), icon: Icon(Icons.forum_outlined)),
                ButtonSegment(value: 1, label: Text('Сургуулийн мэдээ'), icon: Icon(Icons.campaign_outlined)),
              ],
              selected: {_seg},
              showSelectedIcon: false,
              onSelectionChanged: (s) => setState(() => _seg = s.first),
            ),
          ),
        ),
      ),
      body: IndexedStack(index: _seg, children: const [_Posts(), _News()]),
    );
  }
}

class _Posts extends StatefulWidget {
  const _Posts();
  @override
  State<_Posts> createState() => _PostsState();
}

class _PostsState extends State<_Posts> {
  List<Map<String, dynamic>> _posts = [];
  bool _loading = true;
  String? _error;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    try {
      final r = await Api.I.get('/api/feed');
      setState(() {
        _posts = (r['posts'] as List).cast<Map<String, dynamic>>();
        _error = null;
      });
    } on ApiException catch (e) {
      setState(() => _error = e.message);
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _react(Map<String, dynamic> p, String? type) async {
    final next = p['myReaction'] == type ? null : type;
    try {
      await Api.I.post('/api/feed/${p['id']}', {'reaction': next});
      await _load();
    } on ApiException catch (e) {
      if (mounted) toast(context, e.message, error: true);
    }
  }

  Future<void> _delete(Map<String, dynamic> p) async {
    final ok = await showDialog<bool>(
      context: context,
      builder: (c) => AlertDialog(
        title: const Text('Нийтлэл устгах уу?'),
        actions: [
          TextButton(onPressed: () => Navigator.pop(c, false), child: const Text('Болих')),
          TextButton(onPressed: () => Navigator.pop(c, true), child: const Text('Устгах', style: TextStyle(color: Hub.danger))),
        ],
      ),
    );
    if (ok != true) return;
    try {
      await Api.I.delete('/api/feed/${p['id']}');
      await _load();
    } on ApiException catch (e) {
      if (mounted) toast(context, e.message, error: true);
    }
  }

  void _pickReaction(Map<String, dynamic> p) {
    showModalBottomSheet(
      context: context,
      builder: (c) => SafeArea(
        child: Padding(
          padding: const EdgeInsets.all(16),
          child: Wrap(
            alignment: WrapAlignment.spaceAround,
            spacing: 8,
            children: [
              for (final r in reactions)
                InkWell(
                  borderRadius: BorderRadius.circular(12),
                  onTap: () {
                    Navigator.pop(c);
                    _react(p, r.$1);
                  },
                  child: Padding(
                    padding: const EdgeInsets.all(8),
                    child: Column(mainAxisSize: MainAxisSize.min, children: [
                      Text(r.$2, style: const TextStyle(fontSize: 30)),
                      Text(r.$3, style: const TextStyle(fontSize: 11, color: Hub.muted)),
                    ]),
                  ),
                ),
            ],
          ),
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final body = _loading || _error != null || _posts.isEmpty
        ? ListView(children: [Status(loading: _loading, error: _error, empty: 'Одоогоор нийтлэл алга.', onRetry: _load)])
        : ListView.separated(
            padding: const EdgeInsets.fromLTRB(12, 12, 12, 96),
            itemCount: _posts.length,
            separatorBuilder: (_, _) => const SizedBox(height: 12),
            itemBuilder: (_, i) => _PostCard(
              post: _posts[i],
              onReact: (t) => _react(_posts[i], t),
              onPickReaction: () => _pickReaction(_posts[i]),
              onComments: () async {
                await Navigator.of(context).push(MaterialPageRoute(builder: (_) => _Comments(post: _posts[i])));
                _load();
              },
              onDelete: () => _delete(_posts[i]),
            ),
          );
    return Scaffold(
      body: RefreshIndicator(onRefresh: _load, child: body),
      floatingActionButton: FloatingActionButton.extended(
        heroTag: 'compose',
        onPressed: () async {
          final posted = await showModalBottomSheet<bool>(context: context, isScrollControlled: true, builder: (_) => const _Composer());
          if (posted == true) _load();
        },
        icon: const Icon(Icons.edit_outlined),
        label: const Text('Нийтлэх'),
      ),
    );
  }
}

class _PostCard extends StatelessWidget {
  const _PostCard({required this.post, required this.onReact, required this.onPickReaction, required this.onComments, required this.onDelete});
  final Map<String, dynamic> post;
  final void Function(String) onReact;
  final VoidCallback onPickReaction, onComments, onDelete;

  @override
  Widget build(BuildContext context) {
    final a = post['author'] as Map<String, dynamic>;
    final counts = (post['reactions'] as Map).cast<String, dynamic>();
    final total = counts.values.fold<int>(0, (s, v) => s + (v as num).toInt());
    final mine = post['myReaction'] as String?;
    final comments = (post['comments'] as List).length;
    final img = dataUrlBytes(post['image'] as String?);
    final cohort = post['cohort'] as Map<String, dynamic>?;
    return Card(
      child: Padding(
        padding: const EdgeInsets.fromLTRB(14, 12, 6, 6),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Row(children: [
            Avatar(name: a['username'] ?? '', image: a['avatar']),
            const SizedBox(width: 10),
            Expanded(
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Row(children: [
                  Flexible(child: Text(a['username'] ?? '', style: const TextStyle(fontWeight: FontWeight.w600), overflow: TextOverflow.ellipsis)),
                  if (a['role'] == 'teacher') ...[const SizedBox(width: 6), const Badge2('Багш', fg: Hub.green, bg: Hub.mint)],
                ]),
                Text([if (a['student_code'] != null) a['student_code'], ago(post['created_at'])].join(' · '), style: Theme.of(context).textTheme.bodySmall),
              ]),
            ),
            if (post['mine'] == true)
              PopupMenuButton<String>(
                tooltip: 'Цэс',
                onSelected: (_) => onDelete(),
                itemBuilder: (_) => const [PopupMenuItem(value: 'del', child: Text('Устгах'))],
              ),
          ]),
          if (cohort != null) ...[const SizedBox(height: 8), Badge2('Анги: ${cohort['name']}', fg: Hub.amber, bg: Hub.peach)],
          if ((post['content'] as String).isNotEmpty) ...[
            const SizedBox(height: 10),
            Padding(padding: const EdgeInsets.only(right: 8), child: Text(post['content'])),
          ],
          if (img != null) ...[
            const SizedBox(height: 10),
            Padding(
              padding: const EdgeInsets.only(right: 8),
              child: ClipRRect(borderRadius: BorderRadius.circular(12), child: Image.memory(img, width: double.infinity, fit: BoxFit.cover)),
            ),
          ],
          if (total > 0 || comments > 0)
            Padding(
              padding: const EdgeInsets.only(top: 10, right: 8),
              child: Row(children: [
                if (total > 0) Text('${counts.keys.where((k) => (counts[k] as num) > 0).map(emojiOf).join()} $total', style: Theme.of(context).textTheme.bodySmall),
                const Spacer(),
                if (comments > 0) Text('$comments сэтгэгдэл', style: Theme.of(context).textTheme.bodySmall),
              ]),
            ),
          const Divider(height: 16),
          Row(children: [
            Expanded(
              child: TextButton(
                onPressed: () => onReact(mine ?? 'like'),
                onLongPress: onPickReaction,
                style: TextButton.styleFrom(foregroundColor: mine != null ? Hub.accent : Hub.ink2),
                child: Text(mine != null ? '${emojiOf(mine)} ${reactions.firstWhere((r) => r.$1 == mine).$3}' : '👍 Таалагдлаа'),
              ),
            ),
            Expanded(
              child: TextButton.icon(
                onPressed: onComments,
                style: TextButton.styleFrom(foregroundColor: Hub.ink2),
                icon: const Icon(Icons.mode_comment_outlined, size: 18),
                label: const Text('Сэтгэгдэл'),
              ),
            ),
          ]),
        ]),
      ),
    );
  }
}

class _Comments extends StatefulWidget {
  const _Comments({required this.post});
  final Map<String, dynamic> post;
  @override
  State<_Comments> createState() => _CommentsState();
}

class _CommentsState extends State<_Comments> {
  late List<Map<String, dynamic>> _comments = (widget.post['comments'] as List).cast<Map<String, dynamic>>();
  final _input = TextEditingController();
  bool _busy = false;

  Future<void> _send() async {
    final t = _input.text.trim();
    if (t.isEmpty) return;
    setState(() => _busy = true);
    try {
      await Api.I.post('/api/feed/${widget.post['id']}', {'comment': t});
      _input.clear();
      final r = await Api.I.get('/api/feed');
      final p = (r['posts'] as List).cast<Map<String, dynamic>>().firstWhere((p) => p['id'] == widget.post['id'], orElse: () => widget.post);
      setState(() => _comments = (p['comments'] as List).cast<Map<String, dynamic>>());
    } on ApiException catch (e) {
      if (mounted) toast(context, e.message, error: true);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Сэтгэгдэл')),
      body: Column(children: [
        Expanded(
          child: _comments.isEmpty
              ? const Status(empty: 'Анхны сэтгэгдлийг бичээрэй.', icon: Icons.mode_comment_outlined)
              : ListView.separated(
                  padding: const EdgeInsets.all(12),
                  itemCount: _comments.length,
                  separatorBuilder: (_, _) => const SizedBox(height: 10),
                  itemBuilder: (_, i) {
                    final c = _comments[i];
                    return Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
                      Avatar(name: c['username'] ?? '', image: c['avatar'], size: 34),
                      const SizedBox(width: 8),
                      Expanded(
                        child: Container(
                          padding: const EdgeInsets.all(10),
                          decoration: BoxDecoration(color: Hub.surface, border: Border.all(color: Hub.border), borderRadius: BorderRadius.circular(14)),
                          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                            Text('${c['username']} · ${ago(c['created_at'])}', style: const TextStyle(fontWeight: FontWeight.w600, fontSize: 13)),
                            const SizedBox(height: 2),
                            Text(c['content'] ?? ''),
                          ]),
                        ),
                      ),
                    ]);
                  },
                ),
        ),
        SafeArea(
          top: false,
          child: Padding(
            padding: const EdgeInsets.fromLTRB(12, 8, 8, 8),
            child: Row(children: [
              Expanded(child: TextField(controller: _input, minLines: 1, maxLines: 4, decoration: const InputDecoration(hintText: 'Сэтгэгдэл бичих…'))),
              IconButton.filled(onPressed: _busy ? null : _send, icon: const Icon(Icons.send), tooltip: 'Илгээх'),
            ]),
          ),
        ),
      ]),
    );
  }
}

class _Composer extends StatefulWidget {
  const _Composer();
  @override
  State<_Composer> createState() => _ComposerState();
}

class _ComposerState extends State<_Composer> {
  final _text = TextEditingController();
  String? _image; // data URL
  bool _busy = false;
  String? _error;

  Future<void> _pick() async {
    final f = await ImagePicker().pickImage(source: ImageSource.gallery, maxWidth: 1080, maxHeight: 1080, imageQuality: 65);
    if (f == null) return;
    final bytes = await f.readAsBytes();
    final url = 'data:image/jpeg;base64,${base64Encode(bytes)}';
    setState(() {
      if (url.length > 400000) {
        _error = 'Зураг хэт том байна. Өөр зураг сонгоно уу.';
      } else {
        _image = url;
        _error = null;
      }
    });
  }

  Future<void> _post() async {
    if (_text.text.trim().isEmpty && _image == null) {
      setState(() => _error = 'Нийтлэлээ бичнэ үү.');
      return;
    }
    setState(() => _busy = true);
    try {
      await Api.I.post('/api/feed', {'content': _text.text.trim(), 'image': _image ?? ''});
      if (mounted) Navigator.pop(context, true);
    } on ApiException catch (e) {
      setState(() => _error = e.message);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final img = dataUrlBytes(_image);
    return Padding(
      padding: EdgeInsets.only(bottom: MediaQuery.of(context).viewInsets.bottom),
      child: SafeArea(
        child: Padding(
          padding: const EdgeInsets.all(16),
          child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
            const Text('Шинэ нийтлэл', style: TextStyle(fontSize: 18, fontWeight: FontWeight.w600)),
            const SizedBox(height: 12),
            TextField(controller: _text, autofocus: true, minLines: 3, maxLines: 8, maxLength: 3000, decoration: const InputDecoration(hintText: 'Юу болж байна?')),
            if (img != null)
              Stack(children: [
                ClipRRect(borderRadius: BorderRadius.circular(12), child: Image.memory(img, height: 160, width: double.infinity, fit: BoxFit.cover)),
                Positioned(
                  right: 6,
                  top: 6,
                  child: IconButton.filledTonal(onPressed: () => setState(() => _image = null), icon: const Icon(Icons.close), tooltip: 'Зураг хасах'),
                ),
              ]),
            if (_error != null) Padding(padding: const EdgeInsets.only(top: 8), child: Text(_error!, style: const TextStyle(color: Hub.danger))),
            const SizedBox(height: 12),
            Row(children: [
              OutlinedButton.icon(onPressed: _pick, icon: const Icon(Icons.image_outlined), label: const Text('Зураг')),
              const Spacer(),
              FilledButton(onPressed: _busy ? null : _post, child: Text(_busy ? 'Нийтэлж байна…' : 'Нийтлэх')),
            ]),
          ]),
        ),
      ),
    );
  }
}

class _News extends StatefulWidget {
  const _News();
  @override
  State<_News> createState() => _NewsState();
}

class _NewsState extends State<_News> {
  List<Map<String, dynamic>> _items = [];
  bool _loading = true;
  String? _error;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    try {
      final r = await Api.I.get('/api/news');
      setState(() {
        _items = (r['items'] as List).cast<Map<String, dynamic>>();
        _error = null;
      });
    } on ApiException catch (e) {
      setState(() => _error = e.message);
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return RefreshIndicator(
      onRefresh: _load,
      child: _loading || _error != null || _items.isEmpty
          ? ListView(children: [Status(loading: _loading, error: _error, empty: 'Мэдээ алга. Вэб дээр infosys холбосны дараа гарна.', onRetry: _load)])
          : ListView.separated(
              padding: const EdgeInsets.all(12),
              itemCount: _items.length,
              separatorBuilder: (_, _) => const SizedBox(height: 10),
              itemBuilder: (_, i) {
                final n = _items[i];
                return Card(
                  clipBehavior: Clip.antiAlias,
                  child: InkWell(
                    onTap: () => Navigator.of(context).push(MaterialPageRoute(builder: (_) => NewsDetail(id: n['id'] as int, title: n['title'] ?? ''))),
                    child: Padding(
                      padding: const EdgeInsets.all(14),
                      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                        Row(children: [
                          if ((n['category'] ?? '').toString().isNotEmpty) ...[Badge2(n['category'], fg: Hub.blue, bg: Hub.sky), const SizedBox(width: 8)],
                          Expanded(child: Text(_date(n['published_at']), style: Theme.of(context).textTheme.bodySmall, textAlign: TextAlign.right)),
                        ]),
                        const SizedBox(height: 8),
                        Text(n['title'] ?? '', style: const TextStyle(fontWeight: FontWeight.w600, fontSize: 15.5)),
                        if ((n['abstract'] ?? '').toString().isNotEmpty) ...[
                          const SizedBox(height: 4),
                          Text(n['abstract'], maxLines: 3, overflow: TextOverflow.ellipsis, style: const TextStyle(color: Hub.ink2, fontSize: 14)),
                        ],
                      ]),
                    ),
                  ),
                );
              },
            ),
    );
  }
}

String _date(dynamic s) {
  final t = DateTime.tryParse('${s ?? ''}');
  return t == null ? '${s ?? ''}' : DateFormat('yyyy.MM.dd').format(t);
}

class NewsDetail extends StatefulWidget {
  const NewsDetail({super.key, required this.id, required this.title});
  final int id;
  final String title;
  @override
  State<NewsDetail> createState() => _NewsDetailState();
}

class _NewsDetailState extends State<NewsDetail> {
  Map<String, dynamic>? _item;
  String? _error;

  @override
  void initState() {
    super.initState();
    Api.I.get('/api/news', {'id': '${widget.id}'}).then((r) => setState(() => _item = r['item']), onError: (e) => setState(() => _error = '$e'));
  }

  @override
  Widget build(BuildContext context) {
    final n = _item;
    return Scaffold(
      appBar: AppBar(title: const Text('Мэдээ')),
      body: n == null
          ? Status(loading: _error == null, error: _error)
          : SelectionArea(
              child: ListView(padding: const EdgeInsets.all(18), children: [
                Text(n['title'] ?? '', style: const TextStyle(fontSize: 21, fontWeight: FontWeight.w600, height: 1.3)),
                const SizedBox(height: 8),
                Text([_date(n['published_at']), n['department'], n['category']].where((s) => '${s ?? ''}'.isNotEmpty).join(' · '), style: Theme.of(context).textTheme.bodySmall),
                const Divider(height: 28),
                Text(((n['body'] ?? '') as String).isNotEmpty ? n['body'] : (n['abstract'] ?? ''), style: const TextStyle(fontSize: 15.5, height: 1.55)),
              ]),
            ),
    );
  }
}
