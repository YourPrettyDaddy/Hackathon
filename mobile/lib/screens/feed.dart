import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:image_picker/image_picker.dart';
import 'package:intl/intl.dart';
import 'package:share_plus/share_plus.dart';

import '../api.dart';
import '../session.dart';
import '../theme.dart';
import '../day.dart';
import '../sky.dart';
import '../widgets.dart';
import 'messages.dart';
import 'notifications.dart';

const reactions = [
  ('like', '👍', 'Таалагдлаа'),
  ('love', '❤️', 'Хайртай'),
  ('laugh', '😂', 'Инээдтэй'),
  ('wow', '😮', 'Гайхалтай'),
  ('sad', '😢', 'Харамсалтай'),
  ('idea', '💡', 'Хэрэгтэй'),
];
String emojiOf(String? t) => reactions.firstWhere((r) => r.$1 == t, orElse: () => reactions.first).$2;

/// Home: wordmark, story row (school news + friends), composer, campus feed.
class FeedScreen extends StatefulWidget {
  const FeedScreen({super.key, this.onOpenMessages, this.onOpenCalendar});
  final VoidCallback? onOpenMessages, onOpenCalendar;
  @override
  State<FeedScreen> createState() => _FeedScreenState();
}

class _FeedScreenState extends State<FeedScreen> {
  List<Map<String, dynamic>> _posts = [], _friends = [];
  Schedule _schedule = Schedule.empty();
  int _unread = 0;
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
    try {
      final f = await Api.I.get('/api/friends');
      final n = await Api.I.get('/api/notifications');
      final c = await Api.I.get('/api/calendar');
      if (mounted) {
        setState(() {
          _schedule = Schedule.fromJson(c);
          _friends = (f['friends'] as List).cast<Map<String, dynamic>>();
          _unread = (n['unread'] as num).toInt();
        });
      }
    } catch (_) {}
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
          padding: const EdgeInsets.fromLTRB(12, 0, 12, 16),
          child: Wrap(
            alignment: WrapAlignment.spaceAround,
            spacing: 4,
            children: [
              for (final r in reactions)
                InkWell(
                  borderRadius: BorderRadius.circular(16),
                  onTap: () {
                    Navigator.pop(c);
                    _react(p, r.$1);
                  },
                  child: Padding(
                    padding: const EdgeInsets.all(8),
                    child: Column(mainAxisSize: MainAxisSize.min, children: [
                      Text(r.$2, style: const TextStyle(fontSize: 32, fontFamily: 'Apple Color Emoji')),
                      Text(r.$3, style: const TextStyle(fontSize: 11, color: Hub.mute)),
                    ]),
                  ),
                ),
            ],
          ),
        ),
      ),
    );
  }

  Future<void> _compose({bool photo = false}) async {
    final posted = await showModalBottomSheet<bool>(context: context, isScrollControlled: true, builder: (_) => _Composer(pickPhoto: photo));
    if (posted == true) _load();
  }

  @override
  Widget build(BuildContext context) {
    final u = Session.I.user ?? const {};
    final first = (u['username'] as String? ?? '').split(RegExp(r'[\s.]+')).where((s) => s.isNotEmpty).lastOrNull ?? '';
    return ValueListenableBuilder<Sky>(
      valueListenable: SkyClock.I,
      builder: (context, sky, _) => Scaffold(
        backgroundColor: Colors.transparent,
        body: SafeArea(
          bottom: false,
          child: RefreshIndicator(
            onRefresh: _load,
            child: CustomScrollView(slivers: [
              SliverToBoxAdapter(
                child: Padding(
                  padding: const EdgeInsets.fromLTRB(20, 10, 16, 4),
                  child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    Expanded(
                      child: GestureDetector(
                        // Demo control: a long-press steps through the day's skies.
                        onLongPress: () => toast(context, 'Тэнгэр: ${SkyClock.I.cycle()}'),
                        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                          Text(Sky.greeting(sky.phase), style: TextStyle(color: sky.onSoft, fontSize: 15, fontWeight: FontWeight.w600)),
                          Text(first.isEmpty ? 'UFE Hub' : first, style: h1(34).copyWith(color: sky.on, letterSpacing: -1.2, height: 1.1)),
                        ]),
                      ),
                    ),
                    SkyIconButton(
                      icon: Icons.notifications_none_rounded,
                      tooltip: 'Мэдэгдэл',
                      dot: _unread > 0,
                      sky: sky,
                      onTap: () async {
                        await Navigator.of(context).push(MaterialPageRoute(builder: (_) => const NotificationsScreen()));
                        _load();
                      },
                    ),
                  ]),
                ),
              ),
              SliverToBoxAdapter(
                child: Padding(
                  padding: const EdgeInsets.fromLTRB(16, 14, 16, 0),
                  child: _NextUp(schedule: _schedule, onTap: widget.onOpenCalendar),
                ),
              ),
              SliverToBoxAdapter(child: _stories(u, sky)),
              SliverToBoxAdapter(
                child: Padding(
                  padding: const EdgeInsets.fromLTRB(16, 4, 16, 14),
                  child: SkyCard(
                    padding: const EdgeInsets.fromLTRB(14, 12, 12, 12),
                    onTap: _compose,
                    child: Row(children: [
                      Avatar(name: u['username'] ?? '', image: u['avatar'], size: 38),
                      const SizedBox(width: 12),
                      Expanded(child: Text('Юу бодож байна${first.isEmpty ? '' : ', $first'}?', style: const TextStyle(color: Hub.mute, fontSize: 15))),
                      _MiniAction(icon: Icons.image_outlined, label: 'Зураг', onTap: () => _compose(photo: true)),
                    ]),
                  ),
                ),
              ),
              if (_loading || _error != null || _posts.isEmpty)
                SliverToBoxAdapter(
                  child: Padding(
                    padding: const EdgeInsets.symmetric(horizontal: 16),
                    child: SkyCard(child: Status(loading: _loading, error: _error, empty: 'Одоогоор нийтлэл алга. Анхныхыг нь та бичээрэй!', onRetry: _load)),
                  ),
                )
              else
                SliverPadding(
                  padding: const EdgeInsets.fromLTRB(16, 0, 16, 110),
                  sliver: SliverList.separated(
                    itemCount: _posts.length,
                    separatorBuilder: (_, _) => const SizedBox(height: 12),
                    itemBuilder: (_, i) => _Post(
                      post: _posts[i],
                      onReact: (t) => _react(_posts[i], t),
                      onPickReaction: () => _pickReaction(_posts[i]),
                      onComments: () async {
                        await Navigator.of(context).push(MaterialPageRoute(builder: (_) => _Comments(post: _posts[i])));
                        _load();
                      },
                      onDelete: () => _delete(_posts[i]),
                    ),
                  ),
                ),
            ]),
          ),
        ),
      ),
    );
  }

  /// "School news" first, then friends (tap → direct chat). Labels sit on the sky.
  Widget _stories(Map u, Sky sky) => SizedBox(
        height: 112,
        child: ListView(
          scrollDirection: Axis.horizontal,
          padding: const EdgeInsets.fromLTRB(12, 14, 12, 0),
          children: [
            _StoryItem(
              label: 'Сургууль',
              color: sky.on,
              onTap: () => Navigator.of(context).push(MaterialPageRoute(builder: (_) => const NewsListScreen())),
              child: Container(
                decoration: const BoxDecoration(shape: BoxShape.circle, gradient: LinearGradient(begin: Alignment.topLeft, end: Alignment.bottomRight, colors: [Hub.lav2, Hub.navy])),
                child: const Icon(Icons.campaign_rounded, color: Colors.white, size: 26),
              ),
            ),
            for (final f in _friends)
              _StoryItem(
                label: (f['username'] as String? ?? '').split(RegExp(r'[\s.]+')).where((s) => s.isNotEmpty).lastOrNull ?? '',
                color: sky.on,
                onTap: () => openDm(context, f),
                child: Avatar(name: f['username'] ?? '', image: f['avatar'], size: 56),
              ),
          ],
        ),
      );
}

class _MiniAction extends StatelessWidget {
  const _MiniAction({required this.icon, required this.label, required this.onTap});
  final IconData icon;
  final String label;
  final VoidCallback onTap;
  @override
  Widget build(BuildContext context) => Material(
        color: Hub.lavS,
        borderRadius: BorderRadius.circular(18),
        child: InkWell(
          borderRadius: BorderRadius.circular(18),
          onTap: onTap,
          child: Padding(
            padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
            child: Row(mainAxisSize: MainAxisSize.min, children: [
              Icon(icon, size: 18, color: Hub.navy),
              const SizedBox(width: 6),
              Text(label, style: const TextStyle(color: Hub.navy, fontWeight: FontWeight.w700, fontSize: 13.5)),
            ]),
          ),
        ),
      );
}

/// The one next decision: the next class at gate-number scale, with the next exam's countdown.
class _NextUp extends StatelessWidget {
  const _NextUp({required this.schedule, this.onTap});
  final Schedule schedule;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    final now = DateTime.now();
    final next = schedule.next(now);
    final exams = schedule.upcomingExams(now);
    final exam = exams.isEmpty ? null : exams.first;
    if (next == null && exam == null) {
      return SkyCard(
        onTap: onTap,
        child: const Row(children: [
          Icon(Icons.wb_sunny_outlined, color: Hub.navy),
          SizedBox(width: 12),
          Expanded(child: Text('Ойрын 2 долоо хоногт хичээл алга. Хуваариа вэб дээр infosys-оос татаарай.', style: TextStyle(color: Hub.ink2, fontSize: 14))),
        ]),
      );
    }
    return SkyCard(
      onTap: onTap,
      padding: const EdgeInsets.fromLTRB(18, 16, 16, 14),
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        if (next != null) ...[
          Row(children: [
            Text(next.isExam ? 'Дараагийн шалгалт' : 'Дараагийн хичээл', style: const TextStyle(color: Hub.mute, fontSize: 13.5, fontWeight: FontWeight.w600)),
            const Spacer(),
            if (next.hasCode)
              RibbonChip(keyName: next.key)
            else
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                decoration: BoxDecoration(color: next.isExam ? Hub.sun : Hub.lavS, borderRadius: BorderRadius.circular(10)),
                child: Text(kindLabel[next.kind] ?? next.kind, style: TextStyle(color: next.isExam ? Hub.sunD : Hub.lavD, fontWeight: FontWeight.w800, fontSize: 12.5)),
              ),
          ]),
          const SizedBox(height: 4),
          Row(crossAxisAlignment: CrossAxisAlignment.end, children: [
            Text(next.start.isEmpty ? '—' : next.start, style: const TextStyle(fontSize: 46, fontWeight: FontWeight.w900, letterSpacing: -2, height: 1, color: Hub.ink)),
            const SizedBox(width: 10),
            Expanded(
              child: Padding(
                padding: const EdgeInsets.only(bottom: 4),
                child: Text(untilText(next, now), style: const TextStyle(color: Hub.navy, fontWeight: FontWeight.w800, fontSize: 15)),
              ),
            ),
          ]),
          const SizedBox(height: 8),
          Text(next.title, maxLines: 2, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w800, height: 1.25)),
          const SizedBox(height: 2),
          Text(
            [if (next.place.isNotEmpty) next.place, if (next.end.isNotEmpty) '${next.start}–${next.end}', if (next.teacher.isNotEmpty) next.teacher].join(' · '),
            style: const TextStyle(color: Hub.ink2, fontSize: 14),
          ),
        ],
        if (exam != null && !(next?.isExam == true && next?.title == exam.title)) ...[
          if (next != null) const Padding(padding: EdgeInsets.symmetric(vertical: 12), child: Divider(height: 1)),
          Row(children: [
            Container(
              padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
              decoration: BoxDecoration(color: Hub.sun, borderRadius: BorderRadius.circular(12)),
              child: Text(daysLeft(exam.date, now), style: const TextStyle(color: Hub.sunD, fontWeight: FontWeight.w800, fontSize: 13)),
            ),
            const SizedBox(width: 10),
            Expanded(child: Text(exam.title, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 14.5))),
            const Icon(Icons.chevron_right_rounded, color: Hub.mute),
          ]),
        ],
      ]),
    );
  }
}

class _StoryItem extends StatelessWidget {
  const _StoryItem({required this.label, required this.child, required this.onTap, this.color = Hub.ink});
  final String label;
  final Color color;
  final Widget child;
  final VoidCallback onTap;
  @override
  Widget build(BuildContext context) => Semantics(
        button: true,
        label: label,
        child: GestureDetector(
          onTap: onTap,
          child: SizedBox(
            width: 78,
            child: Column(children: [
              StoryRing(child: SizedBox.expand(child: child)),
              const SizedBox(height: 6),
              Text(label, maxLines: 1, overflow: TextOverflow.ellipsis, style: TextStyle(fontSize: 12.5, color: color, fontWeight: FontWeight.w600)),
            ]),
          ),
        ),
      );
}

class _Post extends StatelessWidget {
  const _Post({required this.post, required this.onReact, required this.onPickReaction, required this.onComments, required this.onDelete});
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
    final teacher = a['role'] == 'teacher';
    return SkyCard(
      padding: const EdgeInsets.fromLTRB(16, 14, 14, 14),
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Row(children: [
          Avatar(name: a['username'] ?? '', image: a['avatar'], size: 42),
          const SizedBox(width: 10),
          Expanded(
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text(a['username'] ?? '', style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 15)),
              Text([teacher ? 'Багш' : (a['student_code'] ?? ''), ago(post['created_at'])].where((s) => '$s'.isNotEmpty).join(' · '),
                  style: const TextStyle(color: Hub.mute, fontSize: 13)),
            ]),
          ),
          if (cohort != null) Pill.mint(cohort['name'] ?? 'Анги') else if (teacher) const Pill.lav('Албан'),
          if (post['mine'] == true)
            PopupMenuButton<String>(
              tooltip: 'Цэс',
              icon: const Icon(Icons.more_horiz, color: Hub.mute),
              onSelected: (_) => onDelete(),
              itemBuilder: (_) => const [PopupMenuItem(value: 'del', child: Text('Устгах'))],
            ),
        ]),
        if ((post['content'] as String).isNotEmpty) ...[
          const SizedBox(height: 10),
          Text(post['content'], style: const TextStyle(fontSize: 15.5, height: 1.45)),
        ],
        if (img != null) ...[
          const SizedBox(height: 10),
          ClipRRect(borderRadius: BorderRadius.circular(18), child: Image.memory(img, width: double.infinity, height: 220, fit: BoxFit.cover)),
        ],
        const SizedBox(height: 10),
        Row(children: [
          SoftButton(
            label: total > 0 ? '$total' : '',
            icon: mine == null ? Icons.favorite_border : null,
            active: mine != null,
            onTap: () => onReact(mine ?? 'like'),
            onLongPress: onPickReaction,
          ).withEmoji(mine),
          const SizedBox(width: 6),
          SoftButton(label: comments > 0 ? '$comments' : '', icon: Icons.chat_bubble_outline_rounded, onTap: onComments),
          const SizedBox(width: 6),
          SoftButton(
            label: '',
            icon: Icons.send_outlined,
            onTap: () => SharePlus.instance.share(ShareParams(text: '${a['username']}: ${post['content']}')),
          ),
          const Spacer(),
          if (total > 0)
            Text(counts.keys.where((k) => (counts[k] as num) > 0).map(emojiOf).join(), style: const TextStyle(fontSize: 15, fontFamily: 'Apple Color Emoji')),
        ]),
      ]),
    );
  }
}

extension on SoftButton {
  /// Show the chosen reaction's emoji in place of the heart.
  Widget withEmoji(String? mine) {
    if (mine == null) return this;
    return Material(
      color: Hub.pinkS,
      borderRadius: BorderRadius.circular(18),
      child: InkWell(
        borderRadius: BorderRadius.circular(18),
        onTap: onTap,
        onLongPress: onLongPress,
        child: Container(
          height: 38,
          padding: const EdgeInsets.symmetric(horizontal: 12),
          child: Row(mainAxisSize: MainAxisSize.min, children: [
            Text(emojiOf(mine), style: const TextStyle(fontSize: 16, fontFamily: 'Apple Color Emoji')),
            if (label.isNotEmpty) ...[const SizedBox(width: 6), Text(label, style: const TextStyle(fontSize: 13.5, fontWeight: FontWeight.w600, color: Hub.pinkD))],
          ]),
        ),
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
    return SkyScaffold(
      sheet: true,
      appBar: skyAppBar(context, 'Сэтгэгдэл'),
      body: Column(children: [
        Expanded(
          child: _comments.isEmpty
              ? const Status(empty: 'Анхны сэтгэгдлийг бичээрэй.', icon: Icons.chat_bubble_outline_rounded)
              : ListView.separated(
                  padding: const EdgeInsets.all(16),
                  itemCount: _comments.length,
                  separatorBuilder: (_, _) => const SizedBox(height: 10),
                  itemBuilder: (_, i) {
                    final c = _comments[i];
                    return Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
                      Avatar(name: c['username'] ?? '', image: c['avatar'], size: 36),
                      const SizedBox(width: 8),
                      Flexible(
                        child: Container(
                          padding: const EdgeInsets.fromLTRB(14, 10, 14, 10),
                          decoration: BoxDecoration(color: Hub.soft, borderRadius: BorderRadius.circular(20)),
                          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                            Text('${c['username']} · ${ago(c['created_at'])}', style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 12.5)),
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
            padding: const EdgeInsets.fromLTRB(16, 6, 12, 10),
            child: Row(children: [
              Expanded(child: TextField(controller: _input, minLines: 1, maxLines: 4, decoration: const InputDecoration(hintText: 'Сэтгэгдэл бичих…'))),
              const SizedBox(width: 8),
              IconButton.filled(
                style: IconButton.styleFrom(backgroundColor: Hub.navy, fixedSize: const Size(48, 48)),
                onPressed: _busy ? null : _send,
                icon: const Icon(Icons.arrow_upward_rounded),
                tooltip: 'Илгээх',
              ),
            ]),
          ),
        ),
      ]),
    );
  }
}

class _Composer extends StatefulWidget {
  const _Composer({this.pickPhoto = false});
  final bool pickPhoto;
  @override
  State<_Composer> createState() => _ComposerState();
}

class _ComposerState extends State<_Composer> {
  final _text = TextEditingController();
  String? _image; // data URL
  bool _busy = false;
  String? _error;

  @override
  void initState() {
    super.initState();
    if (widget.pickPhoto) WidgetsBinding.instance.addPostFrameCallback((_) => _pick());
  }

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
    final u = Session.I.user ?? const {};
    return Padding(
      padding: EdgeInsets.only(bottom: MediaQuery.of(context).viewInsets.bottom),
      child: SafeArea(
        child: Padding(
          padding: const EdgeInsets.fromLTRB(20, 0, 20, 16),
          child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
            Text('Шинэ нийтлэл', style: h2(20)),
            const SizedBox(height: 14),
            Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Avatar(name: u['username'] ?? '', image: u['avatar'], size: 40),
              const SizedBox(width: 10),
              Expanded(
                child: TextField(
                  controller: _text,
                  autofocus: !widget.pickPhoto,
                  minLines: 3,
                  maxLines: 8,
                  maxLength: 3000,
                  decoration: const InputDecoration(hintText: 'Юу болж байна?', filled: false, border: InputBorder.none, enabledBorder: InputBorder.none, focusedBorder: InputBorder.none, contentPadding: EdgeInsets.only(top: 10)),
                ),
              ),
            ]),
            if (img != null)
              Stack(children: [
                ClipRRect(borderRadius: BorderRadius.circular(18), child: Image.memory(img, height: 180, width: double.infinity, fit: BoxFit.cover)),
                Positioned(
                  right: 8,
                  top: 8,
                  child: IconButton.filledTonal(onPressed: () => setState(() => _image = null), icon: const Icon(Icons.close), tooltip: 'Зураг хасах'),
                ),
              ]),
            if (_error != null) Padding(padding: const EdgeInsets.only(top: 8), child: Text(_error!, style: const TextStyle(color: Hub.danger))),
            const SizedBox(height: 14),
            Row(children: [
              SoftButton(label: 'Зураг', icon: Icons.image_outlined, onTap: _pick),
              const Spacer(),
              SizedBox(width: 130, child: FilledButton(onPressed: _busy ? null : _post, child: Text(_busy ? '…' : 'Нийтлэх'))),
            ]),
          ]),
        ),
      ),
    );
  }
}

String _date(dynamic s) {
  final t = DateTime.tryParse('${s ?? ''}');
  return t == null ? '${s ?? ''}' : DateFormat('yyyy.MM.dd').format(t);
}

/// infosys school news (opened from the first story bubble).
class NewsListScreen extends StatefulWidget {
  const NewsListScreen({super.key});
  @override
  State<NewsListScreen> createState() => _NewsListScreenState();
}

class _NewsListScreenState extends State<NewsListScreen> {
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

  static const _tints = [(Hub.lavS, Hub.lavD), (Hub.pinkS, Hub.pinkD), (Hub.limeS, Hub.limeD), (Hub.mintS, Hub.mintD)];

  @override
  Widget build(BuildContext context) {
    return SkyScaffold(
      sheet: true,
      appBar: skyAppBar(context, 'Сургуулийн мэдээ'),
      body: RefreshIndicator(
        onRefresh: _load,
        child: _loading || _error != null || _items.isEmpty
            ? ListView(children: [Status(loading: _loading, error: _error, empty: 'Мэдээ алга. Вэб дээр infosys холбосны дараа гарна.', onRetry: _load, icon: Icons.campaign_outlined)])
            : ListView.separated(
                padding: const EdgeInsets.fromLTRB(20, 4, 20, 24),
                itemCount: _items.length,
                separatorBuilder: (_, _) => const Divider(height: 1),
                itemBuilder: (_, i) {
                  final n = _items[i];
                  final (bg, fg) = _tints[i % _tints.length];
                  return InkWell(
                    onTap: () => Navigator.of(context).push(MaterialPageRoute(builder: (_) => NewsDetail(id: n['id'] as int))),
                    child: Padding(
                      padding: const EdgeInsets.symmetric(vertical: 14),
                      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                        Row(children: [
                          if ('${n['category'] ?? ''}'.isNotEmpty) Pill(n['category'], fg: fg, bg: bg),
                          const Spacer(),
                          Text(_date(n['published_at']), style: const TextStyle(color: Hub.mute, fontSize: 12.5)),
                        ]),
                        const SizedBox(height: 8),
                        Text(n['title'] ?? '', style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 15.5, height: 1.3)),
                        if ('${n['abstract'] ?? ''}'.isNotEmpty) ...[
                          const SizedBox(height: 4),
                          Text(n['abstract'], maxLines: 2, overflow: TextOverflow.ellipsis, style: const TextStyle(color: Hub.ink2, fontSize: 14)),
                        ],
                      ]),
                    ),
                  );
                },
              ),
      ),
    );
  }
}

class NewsDetail extends StatefulWidget {
  const NewsDetail({super.key, required this.id});
  final int id;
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
    return SkyScaffold(
      sheet: true,
      appBar: skyAppBar(context, 'Мэдээ'),
      body: n == null
          ? Status(loading: _error == null, error: _error)
          : SelectionArea(
              child: ListView(padding: const EdgeInsets.fromLTRB(20, 0, 20, 32), children: [
                Wrap(spacing: 6, runSpacing: 6, children: [
                  if ('${n['category'] ?? ''}'.isNotEmpty) Pill.lav(n['category']),
                  if ('${n['department'] ?? ''}'.isNotEmpty) Pill.mint(n['department']),
                ]),
                const SizedBox(height: 12),
                Text(n['title'] ?? '', style: h1(23)),
                const SizedBox(height: 6),
                Text(_date(n['published_at']), style: const TextStyle(color: Hub.mute)),
                const SizedBox(height: 18),
                Text(((n['body'] ?? '') as String).isNotEmpty ? n['body'] : (n['abstract'] ?? ''), style: const TextStyle(fontSize: 15.5, height: 1.6)),
              ]),
            ),
    );
  }
}
