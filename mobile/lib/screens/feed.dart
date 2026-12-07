import 'dart:async';
import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart' show SystemUiOverlayStyle;
import 'package:image_picker/image_picker.dart';
import 'package:intl/intl.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:share_plus/share_plus.dart';

import '../api.dart';
import '../day.dart';
import '../session.dart';
import '../sky.dart';
import '../theme.dart';
import '../ui.dart';
import '../widgets.dart';

const reactions = [
  ('like', '👍', 'Таалагдлаа'),
  ('love', '❤️', 'Хайртай'),
  ('laugh', '😂', 'Инээдтэй'),
  ('wow', '😮', 'Гайхалтай'),
  ('sad', '😢', 'Харамсалтай'),
  ('idea', '💡', 'Хэрэгтэй'),
];
String emojiOf(String? t) => reactions.firstWhere((r) => r.$1 == t, orElse: () => reactions.first).$2;
const _emojiFont = TextStyle(fontFamily: 'Apple Color Emoji');

/// Same rule as the web's kindOf(): class announcements and teachers' posts are «official».
(String, Color, Color, bool) kindOf(Map<String, dynamic> p) {
  if (p['cohort'] != null) return ('Ангийн зарлал', Hub.blue, Hub.sky, true);
  if ((p['author'] as Map)['role'] == 'teacher') return ('Багш', Hub.green, Hub.mint2, true);
  return ('Оюутан', Hub.accent, Hub.accentSoft, false);
}

const _storyBgs = {
  'violet': [Color(0xFF5B4BF5), Color(0xFF9A5CF0)],
  'blue': [Color(0xFF1F6FE5), Color(0xFF35B5E8)],
  'green': [Color(0xFF0F9D6B), Color(0xFF6CC76E)],
  'orange': [Color(0xFFF2702A), Color(0xFFF7B742)],
  'pink': [Color(0xFFE0458F), Color(0xFFF58BB5)],
  'dark': [Color(0xFF141A33), Color(0xFF3A4266)],
};
LinearGradient storyBg(String? k) => LinearGradient(begin: Alignment.topLeft, end: Alignment.bottomRight, colors: _storyBgs[k] ?? _storyBgs['violet']!);

/// Мэдээ — the web's feed page: stories, greeting card, composer, filter tabs, posts.
class FeedScreen extends StatefulWidget {
  const FeedScreen({
    super.key,
    this.onOpenMessages,
    this.onOpenCalendar,
    this.onOpenAi,
    this.onGoTab,
    this.onSearch,
    this.onBell,
    this.onProfile,
    this.onFriends,
    this.onNews,
    this.unread = 0,
    this.unreadChats = 0,
    this.requests = 0,
  });
  final VoidCallback? onOpenMessages, onOpenCalendar, onOpenAi, onSearch, onBell, onProfile, onFriends, onNews;
  final ValueChanged<int>? onGoTab;
  final int unread, unreadChats, requests;
  @override
  State<FeedScreen> createState() => _FeedScreenState();
}

class _FeedScreenState extends State<FeedScreen> {
  List<Map<String, dynamic>> _posts = [], _stories = [];
  Schedule _schedule = Schedule.empty();
  String _tab = 'all';
  DateTime _day = dayOnly(DateTime.now());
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
      final s = await Api.I.get('/api/stories');
      final c = await Api.I.get('/api/calendar');
      if (mounted) {
        setState(() {
          _stories = (s['groups'] as List).cast<Map<String, dynamic>>();
          _schedule = Schedule.fromJson(c);
        });
      }
    } catch (_) {}
  }

  Future<void> _postAction(Map<String, dynamic> p, Map<String, dynamic> body) async {
    try {
      await Api.I.post('/api/feed/${p['id']}', body);
      await _load();
    } on ApiException catch (e) {
      if (mounted) toast(context, e.message, error: true);
    }
  }

  void _react(Map<String, dynamic> p, String? type) => _postAction(p, {'reaction': p['myReaction'] == type ? null : type});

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
          child: Wrap(alignment: WrapAlignment.spaceAround, spacing: 4, children: [
            for (final r in reactions)
              InkWell(
                borderRadius: BorderRadius.circular(14),
                onTap: () {
                  Navigator.pop(c);
                  _react(p, r.$1);
                },
                child: Padding(
                  padding: const EdgeInsets.all(8),
                  child: Column(mainAxisSize: MainAxisSize.min, children: [
                    Text(r.$2, style: _emojiFont.copyWith(fontSize: 30)),
                    Text(r.$3, style: const TextStyle(fontSize: 11, color: Hub.mute)),
                  ]),
                ),
              ),
          ]),
        ),
      ),
    );
  }

  Future<void> _compose({bool photo = false}) async {
    final posted = await showModalBottomSheet<bool>(context: context, isScrollControlled: true, builder: (_) => _Composer(pickPhoto: photo));
    if (posted == true) _load();
  }

  String _summary() {
    final now = DateTime.now();
    final classes = _schedule.on(now).where((i) => !i.isExam && i.kind != 'event' && i.kind != 'deadline').length;
    final first = classes > 0 ? 'Өнөөдөр $classes хичээлтэй.' : 'Өнөөдөр хичээлгүй өдөр.';
    final exams = _schedule.upcomingExams(now);
    if (exams.isEmpty) return first;
    final left = dayOnly(exams.first.date).difference(dayOnly(now)).inDays;
    return '$first Дараагийн шалгалт ${left == 0 ? 'өнөөдөр' : '$left хоногийн дараа'}: ${exams.first.title}.';
  }

  List<Map<String, dynamic>> get _filtered => _posts.where((p) {
        final official = kindOf(p).$4;
        return switch (_tab) {
          'official' => official,
          'students' => !official,
          'saved' => p['saved'] == true,
          _ => true,
        };
      }).toList();

  int _count(String t) => t == 'official' ? _posts.where((p) => kindOf(p).$4).length : _posts.where((p) => p['saved'] == true).length;

  @override
  Widget build(BuildContext context) {
    final u = Session.I.user ?? const {};
    final first = (u['username'] as String? ?? '').split(RegExp(r'[\s.]+')).where((s) => s.isNotEmpty).lastOrNull ?? '';
    final posts = _filtered;
    final groups = <String, List<Map<String, dynamic>>>{};
    for (final p in posts) {
      final t = parseUtc(p['created_at']);
      final d = t == null ? 999 : dayOnly(DateTime.now()).difference(dayOnly(t)).inDays;
      final label = d == 0 ? 'Өнөөдөр' : d == 1 ? 'Өчигдөр' : (t == null ? 'Өмнө' : DateFormat('yyyy.MM.dd').format(t));
      groups.putIfAbsent(label, () => []).add(p);
    }

    return LayoutBuilder(builder: (context, box) {
      final top = MediaQuery.of(context).padding.top;
      const headerBody = 56.0 + 12 + 76 + 12 + 92 + 18; // bar + gap + week strip + gap + class cards + bottom
      final initial = (1 - (top + headerBody) / box.maxHeight).clamp(0.35, 0.9);
      return Stack(children: [
        // Indigo header: who I am, this week, the chosen day's classes.
        _HomeHeader(
          user: u,
          first: first,
          schedule: _schedule,
          selected: _day,
          unread: widget.unread,
          onSelect: (d) => setState(() => _day = d),
          onSearch: widget.onSearch,
          onBell: widget.onBell,
          onProfile: widget.onProfile,
        ),
        // The sheet over it (drag up for the full feed).
        DraggableScrollableSheet(
          initialChildSize: initial,
          minChildSize: initial,
          maxChildSize: 1,
          snap: true,
          builder: (context, scroll) => Container(
            decoration: const BoxDecoration(
              color: Color(0xFFF6F7F9),
              borderRadius: BorderRadius.vertical(top: Radius.circular(20)),
              boxShadow: [BoxShadow(color: Color(0x1A78849E), blurRadius: 12, offset: Offset(0, -2))],
            ),
            child: RefreshIndicator(
              onRefresh: _load,
              child: ListView(controller: scroll, padding: const EdgeInsets.fromLTRB(12, 8, 12, 24), children: [
                Center(
                  child: Container(width: 40, height: 4, margin: const EdgeInsets.only(bottom: 12), decoration: BoxDecoration(color: const Color(0xFFD9DCE3), borderRadius: BorderRadius.circular(2))),
                ),
                _InfoBox(text: _summary(), onAi: widget.onOpenAi),
                const SizedBox(height: 16),
                Padding(padding: const EdgeInsets.fromLTRB(4, 0, 4, 10), child: Text('Цэс', style: h2(16))),
                _MenuGrid(
                  unreadChats: widget.unreadChats,
                  requests: widget.requests,
                  onGoTab: widget.onGoTab,
                  onFriends: widget.onFriends,
                  onNews: widget.onNews,
                ),
                const SizedBox(height: 22),
                Padding(padding: const EdgeInsets.fromLTRB(4, 0, 4, 10), child: Text('Мэдээ', style: h2(16))),
                _StoriesBar(groups: _stories, me: u, onChanged: _load),
                const SizedBox(height: 10),
                SkyCard(
                  padding: const EdgeInsets.fromLTRB(14, 12, 14, 8),
                  child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    Row(children: [
                      Avatar(name: u['username'] ?? '', image: u['avatar'], size: 38),
                      const SizedBox(width: 10),
                      Expanded(
                        child: PressScale(
                          onTap: _compose,
                          child: Container(
                            padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 11),
                            decoration: BoxDecoration(color: Hub.surface2, borderRadius: BorderRadius.circular(22)),
                            child: const Text('Ангийнхантайгаа юм хуваалцаарай…', maxLines: 1, overflow: TextOverflow.ellipsis, style: TextStyle(color: Hub.mute, fontSize: 14)),
                          ),
                        ),
                      ),
                    ]),
                    TextButton.icon(
                      onPressed: () => _compose(photo: true),
                      style: TextButton.styleFrom(foregroundColor: Hub.ink2),
                      icon: Icon(LucideIcons.imagePlus, color: Hub.success, size: 20),
                      label: const Text('Зураг', style: TextStyle(fontWeight: FontWeight.w500)),
                    ),
                  ]),
                ),
                const SizedBox(height: 6),
                _FeedTabs(tab: _tab, count: _count, onChanged: (t) => setState(() => _tab = t)),
                if (_loading) ...[
                  const SizedBox(height: 12),
                  Skeleton.card(),
                  Skeleton.card(),
                ] else if (_error != null || posts.isEmpty)
                  Padding(
                    padding: const EdgeInsets.only(top: 12),
                    child: SkyCard(
                      child: Status(
                        error: _error,
                        onRetry: _load,
                        icon: _tab == 'saved' ? Icons.bookmark_border_rounded : Icons.search_off_rounded,
                        empty: _tab == 'saved' ? 'Хадгалсан нийтлэл алга. Дараа унших нийтлэлээ хавчуургаар хадгалаарай.' : 'Энд нийтлэл алга.',
                      ),
                    ),
                  )
                else
                  for (final g in groups.entries) ...[
                    Padding(padding: const EdgeInsets.fromLTRB(4, 16, 4, 10), child: Text(g.key, style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w600, color: Hub.mute))),
                    for (final p in g.value)
                      Padding(
                        padding: const EdgeInsets.only(bottom: 12),
                        child: _PostCard(
                          post: p,
                          onReact: (t) {
                            Haptic.light();
                            _react(p, t);
                          },
                          onPickReaction: () => _pickReaction(p),
                          onSave: () {
                            Haptic.tap();
                            _postAction(p, {'save': p['saved'] != true});
                          },
                          onComments: () async {
                            await Navigator.of(context).push(MaterialPageRoute(builder: (_) => _Comments(post: p)));
                            _load();
                          },
                          onDelete: () => _delete(p),
                        ),
                      ),
                  ],
              ]),
            ),
          ),
        ),
      ]);
    });
  }
}

/// Indigo header: avatar + greeting, search and bell; this week's days; the chosen day's classes.
class _HomeHeader extends StatelessWidget {
  const _HomeHeader({required this.user, required this.first, required this.schedule, required this.selected, required this.unread, required this.onSelect, this.onSearch, this.onBell, this.onProfile});
  final Map user;
  final String first;
  final Schedule schedule;
  final DateTime selected;
  final int unread;
  final ValueChanged<DateTime> onSelect;
  final VoidCallback? onSearch, onBell, onProfile;

  String get _greeting {
    final h = DateTime.now().hour;
    if (h < 12) return 'Өглөөний мэнд';
    if (h < 18) return 'Өдрийн мэнд';
    return 'Оройн мэнд';
  }

  @override
  Widget build(BuildContext context) {
    final today = dayOnly(DateTime.now());
    final monday = today.subtract(Duration(days: today.weekday - 1));
    final week = List.generate(7, (i) => DateTime(monday.year, monday.month, monday.day + i));
    final items = schedule.on(selected);
    // Light status-bar glyphs on the indigo header.
    return AnnotatedRegion<SystemUiOverlayStyle>(
      value: SystemUiOverlayStyle.light,
      child: Container(
      decoration: const BoxDecoration(
        gradient: LinearGradient(begin: Alignment.topLeft, end: Alignment.bottomRight, colors: [Color(0xFF5146CF), Color(0xFF3E35B4)]),
      ),
      child: SafeArea(
        bottom: false,
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          SizedBox(
            height: 56,
            child: Padding(
              padding: const EdgeInsets.fromLTRB(16, 0, 8, 0),
              child: Row(children: [
                PressScale(
                  onTap: onProfile,
                  child: Container(
                    padding: const EdgeInsets.all(2),
                    decoration: const BoxDecoration(color: Colors.white, shape: BoxShape.circle),
                    child: Avatar(name: user['username'] ?? '', image: user['avatar'], size: 38),
                  ),
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: Column(crossAxisAlignment: CrossAxisAlignment.start, mainAxisAlignment: MainAxisAlignment.center, children: [
                    Text(_greeting, style: const TextStyle(color: Color(0xCCFFFFFF), fontSize: 12.5)),
                    Text(user['username'] ?? first, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(color: Colors.white, fontSize: 16.5, fontWeight: FontWeight.w600)),
                  ]),
                ),
                IconButton(tooltip: 'Хайх', onPressed: onSearch, icon: Icon(LucideIcons.search, color: Colors.white)),
                IconButton(
                  tooltip: 'Мэдэгдэл',
                  onPressed: onBell,
                  icon: Stack(clipBehavior: Clip.none, children: [
                    Icon(LucideIcons.bell, color: Colors.white),
                    if (unread > 0)
                      Positioned(
                        right: -8,
                        top: -7,
                        child: Container(
                          constraints: const BoxConstraints(minWidth: 20),
                          height: 20,
                          padding: const EdgeInsets.symmetric(horizontal: 5),
                          alignment: Alignment.center,
                          decoration: BoxDecoration(color: const Color(0xFFDC362E), borderRadius: BorderRadius.circular(10), border: Border.all(color: const Color(0xFF5146CF), width: 2)),
                          child: Text(unread > 9 ? '9+' : '$unread', style: const TextStyle(color: Colors.white, fontSize: 10.5, fontWeight: FontWeight.w700)),
                        ),
                      ),
                  ]),
                ),
              ]),
            ),
          ),
          const SizedBox(height: 12),
          // Week strip: white = chosen day.
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: 12),
            child: Row(children: [
              for (final d in week)
                Expanded(
                  child: Padding(
                    padding: const EdgeInsets.symmetric(horizontal: 3),
                    child: PressScale(
                      onTap: () => onSelect(d),
                      child: AnimatedContainer(
                        duration: const Duration(milliseconds: 200),
                        height: 76,
                        decoration: BoxDecoration(color: d == selected ? Colors.white : Colors.white.withValues(alpha: 0.13), borderRadius: BorderRadius.circular(12)),
                        child: Column(mainAxisAlignment: MainAxisAlignment.center, children: [
                          Text(weekdayShort[d.weekday - 1], style: TextStyle(fontSize: 12, color: d == selected ? Hub.mute : const Color(0xCCFFFFFF))),
                          const SizedBox(height: 4),
                          Text('${d.day}', style: TextStyle(fontSize: 18, fontWeight: FontWeight.w700, color: d == selected ? Hub.accent : Colors.white)),
                          const SizedBox(height: 4),
                          Container(
                            width: 5,
                            height: 5,
                            decoration: BoxDecoration(
                              shape: BoxShape.circle,
                              color: schedule.on(d).any((i) => i.isExam)
                                  ? const Color(0xFFFF8A80)
                                  : schedule.on(d).isNotEmpty
                                      ? (d == selected ? Hub.accent : Colors.white)
                                      : Colors.transparent,
                            ),
                          ),
                        ]),
                      ),
                    ),
                  ),
                ),
            ]),
          ),
          const SizedBox(height: 12),
          // The chosen day's classes as small white cards (tap → detail island).
          SizedBox(
            height: 92,
            child: items.isEmpty
                ? Padding(
                    padding: const EdgeInsets.symmetric(horizontal: 15),
                    child: Container(
                      alignment: Alignment.centerLeft,
                      padding: const EdgeInsets.symmetric(horizontal: 16),
                      decoration: BoxDecoration(color: Colors.white.withValues(alpha: 0.13), borderRadius: BorderRadius.circular(12)),
                      child: Row(children: [
                        Icon(LucideIcons.coffee, color: Colors.white),
                        const SizedBox(width: 10),
                        Text(selected == today ? 'Өнөөдөр хичээлгүй' : 'Энэ өдөр хичээлгүй', style: const TextStyle(color: Colors.white, fontWeight: FontWeight.w600)),
                      ]),
                    ),
                  )
                : ListView.separated(
                    scrollDirection: Axis.horizontal,
                    padding: const EdgeInsets.symmetric(horizontal: 15),
                    itemCount: items.length,
                    separatorBuilder: (_, _) => const SizedBox(width: 8),
                    itemBuilder: (_, i) => _ClassCard(item: items[i]),
                  ),
          ),
          const SizedBox(height: 18),
        ]),
      ),
    ),
    );
  }
}

class _ClassCard extends StatelessWidget {
  const _ClassCard({required this.item});
  final DayItem item;
  @override
  Widget build(BuildContext context) {
    final (bg, fg) = item.isExam ? (Hub.dangerSoft, Hub.danger) : ribbonFor(item.key);
    return PressScale(
      onTap: () => showIsland(context, builder: (_) => _ClassIsland(item: item)),
      child: Container(
        width: 190,
        padding: const EdgeInsets.fromLTRB(12, 10, 12, 10),
        decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(12)),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Row(children: [
            Text(item.start.isEmpty ? 'Өдөржин' : item.start, style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 15)),
            if (item.end.isNotEmpty) Text('–${item.end}', style: const TextStyle(color: Hub.mute, fontSize: 12.5)),
            const Spacer(),
            Container(
              padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 1),
              decoration: BoxDecoration(color: bg, borderRadius: BorderRadius.circular(6)),
              child: Text(item.isExam ? 'Шалгалт' : (item.hasCode ? item.key : (kindLabel[item.kind] ?? '')), style: TextStyle(color: fg, fontSize: 11, fontWeight: FontWeight.w600)),
            ),
          ]),
          const Spacer(),
          Text(item.title, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontWeight: FontWeight.w600, fontSize: 14)),
          Text(item.place.isEmpty ? (kindLabel[item.kind] ?? '') : item.place, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(color: Hub.mute, fontSize: 12.5)),
        ]),
      ),
    );
  }
}

/// Island content for one class/exam.
class _ClassIsland extends StatelessWidget {
  const _ClassIsland({required this.item});
  final DayItem item;
  @override
  Widget build(BuildContext context) {
    final (bg, fg) = item.isExam ? (Hub.dangerSoft, Hub.danger) : ribbonFor(item.key);
    Widget row(IconData i, String t) => Padding(
          padding: const EdgeInsets.only(top: 8),
          child: Row(children: [Icon(i, size: 18, color: Hub.mute), const SizedBox(width: 10), Expanded(child: Text(t, style: const TextStyle(fontSize: 14.5)))]),
        );
    return Padding(
      padding: const EdgeInsets.fromLTRB(20, 18, 20, 18),
      child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.start, children: [
        Row(children: [
          Container(
            width: 44,
            height: 44,
            decoration: BoxDecoration(color: bg, borderRadius: BorderRadius.circular(14)),
            child: Icon(item.isExam ? LucideIcons.clipboardCheck : LucideIcons.bookOpen, color: fg),
          ),
          const SizedBox(width: 12),
          Expanded(
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text(item.title, style: h2(16.5)),
              Text('${kindLabel[item.kind] ?? item.kind}${item.hasCode ? ' · ${item.key}' : ''}', style: TextStyle(color: fg, fontWeight: FontWeight.w600, fontSize: 13)),
            ]),
          ),
        ]),
        const SizedBox(height: 6),
        row(LucideIcons.clock, '${weekdayLong[item.date.weekday - 1]}, ${item.date.month}/${item.date.day} · ${item.start.isEmpty ? 'Өдөржин' : '${item.start}${item.end.isNotEmpty ? '–${item.end}' : ''}'}'),
        if (item.place.isNotEmpty) row(LucideIcons.mapPin, item.place),
        if (item.teacher.isNotEmpty) row(LucideIcons.presentation, item.teacher),
        row(LucideIcons.hourglass, untilText(item, DateTime.now())),
      ]),
    );
  }
}

/// Soft indigo info box (worker app's tinted info box) with today's summary.
class _InfoBox extends StatelessWidget {
  const _InfoBox({required this.text, this.onAi});
  final String text;
  final VoidCallback? onAi;
  @override
  Widget build(BuildContext context) => Container(
        padding: const EdgeInsets.fromLTRB(14, 12, 8, 12),
        decoration: BoxDecoration(color: Hub.accentSoft, borderRadius: BorderRadius.circular(12)),
        child: Row(children: [
          Icon(LucideIcons.sparkles, color: Hub.accent, size: 20),
          const SizedBox(width: 10),
          Expanded(child: Text(text, style: const TextStyle(color: Hub.accentHover, fontSize: 13.5, height: 1.45, fontWeight: FontWeight.w500))),
          TextButton(onPressed: onAi, child: const Text('AI-аас асуух')),
        ]),
      );
}

/// Two-column menu grid; items that live only on the web are shown greyed, not hidden.
class _MenuGrid extends StatelessWidget {
  const _MenuGrid({required this.unreadChats, required this.requests, this.onGoTab, this.onFriends, this.onNews});
  final int unreadChats, requests;
  final ValueChanged<int>? onGoTab;
  final VoidCallback? onFriends, onNews;

  @override
  Widget build(BuildContext context) {
    final items = <(IconData, String, VoidCallback?, int)>[
      (LucideIcons.calendarDays, 'Календарь', () => onGoTab?.call(1), 0),
      (LucideIcons.messageCircle, 'Чат', () => onGoTab?.call(2), unreadChats),
      (LucideIcons.sparkles, 'AI туслах', () => onGoTab?.call(3), 0),
      (LucideIcons.fileText, 'Баримт бичиг', () => onGoTab?.call(4), 0),
      (LucideIcons.users, 'Найзууд', onFriends, requests),
      (LucideIcons.megaphone, 'Сургуулийн мэдээ', onNews, 0),
      (LucideIcons.gamepad2, 'Тоглоом', null, 0),
      (LucideIcons.lightbulb, 'Ур чадвар', null, 0),
      (LucideIcons.handshake, 'Зөвлөгөө', null, 0),
      (LucideIcons.building2, 'Хамт олон', null, 0),
    ];
    return GridView.count(
      crossAxisCount: 2,
      shrinkWrap: true,
      padding: EdgeInsets.zero,
      physics: const NeverScrollableScrollPhysics(),
      mainAxisSpacing: 8,
      crossAxisSpacing: 8,
      childAspectRatio: 2.7,
      children: [for (final it in items) _MenuTile(icon: it.$1, label: it.$2, onTap: it.$3, count: it.$4)],
    );
  }
}

class _MenuTile extends StatelessWidget {
  const _MenuTile({required this.icon, required this.label, this.onTap, this.count = 0});
  final IconData icon;
  final String label;
  final VoidCallback? onTap;
  final int count;
  @override
  Widget build(BuildContext context) {
    final off = onTap == null;
    final c = off ? const Color(0xFFBABABA) : Hub.ink;
    return PressScale(
      onTap: off ? () => toast(context, '«$label» вэб хувилбар дээр байна.') : onTap,
      child: Container(
        padding: const EdgeInsets.fromLTRB(14, 10, 10, 10),
        decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(10), border: Border.all(color: Hub.line)),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, mainAxisAlignment: MainAxisAlignment.spaceBetween, children: [
          Row(children: [
            Icon(icon, size: 22, color: off ? c : Hub.accent),
            const Spacer(),
            if (count > 0)
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 7, vertical: 1),
                decoration: BoxDecoration(color: Hub.successSoft, borderRadius: BorderRadius.circular(10)),
                child: Text('$count', style: const TextStyle(color: Hub.success, fontSize: 11.5, fontWeight: FontWeight.w700)),
              )
            else
              Icon(off ? LucideIcons.arrowUpRight : LucideIcons.chevronRight, size: 16, color: off ? c : Hub.mute),
          ]),
          Text(label, maxLines: 1, overflow: TextOverflow.ellipsis, style: TextStyle(fontSize: 14, fontWeight: FontWeight.w600, color: c)),
        ]),
      ),
    );
  }
}

/// Underline tabs (web .utabs).
class _FeedTabs extends StatelessWidget {
  const _FeedTabs({required this.tab, required this.count, required this.onChanged});
  final String tab;
  final int Function(String) count;
  final ValueChanged<String> onChanged;
  @override
  Widget build(BuildContext context) => Container(
        decoration: const BoxDecoration(border: Border(bottom: BorderSide(color: Hub.line))),
        child: Row(children: [
          for (final t in const [('all', 'Бүгд'), ('official', 'Зарлал'), ('students', 'Оюутнууд'), ('saved', 'Хадгалсан')])
            Expanded(
              child: InkWell(
                onTap: () {
                  Haptic.tap();
                  onChanged(t.$1);
                },
                child: Container(
                  padding: const EdgeInsets.symmetric(vertical: 12),
                  decoration: BoxDecoration(border: Border(bottom: BorderSide(color: tab == t.$1 ? Hub.accent : Colors.transparent, width: 2))),
                  child: Row(mainAxisAlignment: MainAxisAlignment.center, children: [
                    Flexible(
                      child: Text(t.$2,
                          overflow: TextOverflow.ellipsis,
                          style: TextStyle(fontSize: 13.5, fontWeight: tab == t.$1 ? FontWeight.w600 : FontWeight.w500, color: tab == t.$1 ? Hub.accent : Hub.ink2)),
                    ),
                    if ((t.$1 == 'official' || t.$1 == 'saved') && count(t.$1) > 0) ...[
                      const SizedBox(width: 5),
                      Container(
                        padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 1),
                        decoration: BoxDecoration(color: Hub.accentSoft, borderRadius: BorderRadius.circular(8)),
                        child: Text('${count(t.$1)}', style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w600, color: Hub.accent)),
                      ),
                    ],
                  ]),
                ),
              ),
            ),
        ]),
      );
}

/// Stories row: mine first (with +), then friends' rings (new = gradient, seen = grey).
class _StoriesBar extends StatelessWidget {
  const _StoriesBar({required this.groups, required this.me, required this.onChanged});
  final List<Map<String, dynamic>> groups;
  final Map me;
  final VoidCallback onChanged;

  @override
  Widget build(BuildContext context) {
    final myId = Session.I.userId;
    final mine = groups.where((g) => (g['user'] as Map?)?['id'] == myId).firstOrNull;
    final others = groups.where((g) => (g['user'] as Map?)?['id'] != myId).toList();

    Future<void> add() async {
      final ok = await showModalBottomSheet<bool>(context: context, isScrollControlled: true, builder: (_) => const _AddStory());
      if (ok == true) onChanged();
    }

    Future<void> open(Map<String, dynamic> g) async {
      await Navigator.of(context).push(MaterialPageRoute(fullscreenDialog: true, builder: (_) => _StoryViewer(group: g)));
      onChanged();
    }

    return SizedBox(
      height: 96,
      child: ListView(scrollDirection: Axis.horizontal, children: [
        _StoryChip(
          label: 'Таны story',
          state: mine == null ? 'none' : 'mine',
          avatar: Avatar(name: me['username'] ?? '', image: me['avatar'], size: 58),
          onTap: mine == null ? add : () => open(mine),
          onAdd: add,
        ),
        for (final g in others)
          _StoryChip(
            label: ((g['user'] as Map?)?['username'] as String? ?? '').split(RegExp(r'[\s.]+')).where((s) => s.isNotEmpty).lastOrNull ?? '',
            state: g['allSeen'] == true ? 'seen' : 'new',
            avatar: Avatar(name: (g['user'] as Map?)?['username'] ?? '', image: (g['user'] as Map?)?['avatar'], size: 58),
            onTap: () => open(g),
          ),
        if (others.isEmpty && mine == null)
          const Padding(
            padding: EdgeInsets.only(left: 8, top: 26),
            child: Text('Одоогоор story алга. Эхнийх нь болоорой!', style: TextStyle(color: Hub.mute, fontSize: 13)),
          ),
      ]),
    );
  }
}

class _StoryChip extends StatelessWidget {
  const _StoryChip({required this.label, required this.state, required this.avatar, required this.onTap, this.onAdd});
  final String label, state;
  final Widget avatar;
  final VoidCallback onTap;
  final VoidCallback? onAdd;
  @override
  Widget build(BuildContext context) {
    final ring = state == 'new' || state == 'mine';
    return SizedBox(
      width: 76,
      child: Column(children: [
        Stack(clipBehavior: Clip.none, children: [
          GestureDetector(
            onTap: onTap,
            child: Container(
              padding: const EdgeInsets.all(3),
              decoration: BoxDecoration(
                shape: BoxShape.circle,
                gradient: ring ? Hub.storyRing : null,
                color: ring ? null : (state == 'seen' ? const Color(0xFFC9CBD6) : Colors.transparent),
              ),
              child: Container(padding: const EdgeInsets.all(2), decoration: const BoxDecoration(shape: BoxShape.circle, color: Colors.white), child: avatar),
            ),
          ),
          if (onAdd != null)
            Positioned(
              right: 0,
              bottom: 0,
              child: GestureDetector(
                onTap: onAdd,
                child: Container(
                  width: 22,
                  height: 22,
                  decoration: BoxDecoration(color: Hub.accent, shape: BoxShape.circle, border: Border.all(color: Colors.white, width: 2)),
                  child: const Icon(Icons.add, size: 14, color: Colors.white),
                ),
              ),
            ),
        ]),
        const SizedBox(height: 5),
        Text(label, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 12, color: Hub.ink2)),
      ]),
    );
  }
}

/// Full-screen story viewer: tap right/left to move, auto-advances, marks each story seen.
class _StoryViewer extends StatefulWidget {
  const _StoryViewer({required this.group});
  final Map<String, dynamic> group;
  @override
  State<_StoryViewer> createState() => _StoryViewerState();
}

class _StoryViewerState extends State<_StoryViewer> {
  late final List<Map<String, dynamic>> _items = (widget.group['stories'] as List).cast<Map<String, dynamic>>();
  int _i = 0;
  Timer? _t;

  @override
  void initState() {
    super.initState();
    final firstUnseen = _items.indexWhere((s) => s['seen'] != true);
    _i = firstUnseen < 0 ? 0 : firstUnseen;
    _show();
  }

  @override
  void dispose() {
    _t?.cancel();
    super.dispose();
  }

  void _show() {
    _t?.cancel();
    Api.I.post('/api/stories/${_items[_i]['id']}').catchError((_) => null);
    _t = Timer(const Duration(seconds: 5), _next);
    setState(() {});
  }

  void _next() {
    if (_i < _items.length - 1) {
      _i++;
      _show();
    } else if (mounted) {
      Navigator.pop(context);
    }
  }

  void _prev() {
    if (_i > 0) {
      _i--;
      _show();
    }
  }

  @override
  Widget build(BuildContext context) {
    final s = _items[_i];
    final u = (widget.group['user'] as Map?) ?? const {};
    final img = dataUrlBytes(s['image'] as String?);
    return Scaffold(
      backgroundColor: const Color(0xFF05060C),
      body: SafeArea(
        child: Stack(children: [
          Positioned.fill(
            child: GestureDetector(
              onTapUp: (d) => d.localPosition.dx < MediaQuery.of(context).size.width / 3 ? _prev() : _next(),
              child: Container(
                margin: const EdgeInsets.fromLTRB(8, 8, 8, 8),
                clipBehavior: Clip.antiAlias,
                decoration: BoxDecoration(borderRadius: BorderRadius.circular(16), gradient: img == null ? storyBg(s['bg'] as String?) : null, color: img != null ? Colors.black : null),
                alignment: Alignment.center,
                child: img != null
                    ? Image.memory(img, fit: BoxFit.contain, width: double.infinity, height: double.infinity)
                    : Padding(
                        padding: const EdgeInsets.all(28),
                        child: Text(s['text'] ?? '', textAlign: TextAlign.center, style: const TextStyle(color: Colors.white, fontSize: 26, fontWeight: FontWeight.w700, height: 1.3)),
                      ),
              ),
            ),
          ),
          if (img != null && '${s['text'] ?? ''}'.isNotEmpty)
            Positioned(
              left: 24,
              right: 24,
              bottom: 40,
              child: Text(s['text'], textAlign: TextAlign.center, style: const TextStyle(color: Colors.white, fontSize: 17, fontWeight: FontWeight.w600, shadows: [Shadow(blurRadius: 8)])),
            ),
          Positioned(
            left: 16,
            right: 16,
            top: 16,
            child: Column(children: [
              Row(children: [
                for (var k = 0; k < _items.length; k++)
                  Expanded(
                    child: Container(
                      height: 3,
                      margin: const EdgeInsets.symmetric(horizontal: 2),
                      decoration: BoxDecoration(color: Colors.white.withValues(alpha: k <= _i ? 0.95 : 0.35), borderRadius: BorderRadius.circular(2)),
                    ),
                  ),
              ]),
              const SizedBox(height: 10),
              Row(children: [
                Avatar(name: u['username'] ?? '', image: u['avatar'], size: 32),
                const SizedBox(width: 8),
                Expanded(child: Text('${u['username'] ?? ''} · ${ago(s['created_at'])}', style: const TextStyle(color: Colors.white, fontWeight: FontWeight.w600))),
                IconButton(onPressed: () => Navigator.pop(context), icon: const Icon(Icons.close, color: Colors.white), tooltip: 'Хаах'),
              ]),
            ]),
          ),
        ]),
      ),
    );
  }
}

/// New story: text on a colour, or a photo (same choices as the web).
class _AddStory extends StatefulWidget {
  const _AddStory();
  @override
  State<_AddStory> createState() => _AddStoryState();
}

class _AddStoryState extends State<_AddStory> {
  final _text = TextEditingController();
  String _bg = 'violet';
  String? _image;
  bool _busy = false;
  String? _error;

  Future<void> _pick() async {
    final f = await ImagePicker().pickImage(source: ImageSource.gallery, maxWidth: 1080, maxHeight: 1920, imageQuality: 70);
    if (f == null) return;
    final url = 'data:image/jpeg;base64,${base64Encode(await f.readAsBytes())}';
    setState(() {
      if (url.length > 600000) {
        _error = 'Зураг хэт том байна.';
      } else {
        _image = url;
        _error = null;
      }
    });
  }

  Future<void> _post() async {
    if (_image == null && _text.text.trim().isEmpty) {
      setState(() => _error = 'Зураг эсвэл текст нэмнэ үү.');
      return;
    }
    setState(() => _busy = true);
    try {
      await Api.I.post('/api/stories', {'text': _text.text.trim(), 'bg': _bg, if (_image != null) 'image': _image});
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
          padding: const EdgeInsets.fromLTRB(16, 0, 16, 16),
          child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
            Text('Story нэмэх', style: h2(18)),
            const SizedBox(height: 12),
            Container(
              height: 200,
              clipBehavior: Clip.antiAlias,
              decoration: BoxDecoration(borderRadius: BorderRadius.circular(16), gradient: img == null ? storyBg(_bg) : null),
              alignment: Alignment.center,
              child: img != null
                  ? Image.memory(img, fit: BoxFit.cover, width: double.infinity)
                  : Padding(
                      padding: const EdgeInsets.all(16),
                      child: TextField(
                        controller: _text,
                        maxLength: 300,
                        maxLines: 4,
                        minLines: 1,
                        textAlign: TextAlign.center,
                        style: const TextStyle(color: Colors.white, fontSize: 20, fontWeight: FontWeight.w700),
                        decoration: const InputDecoration(hintText: 'Юу бодож байна?', hintStyle: TextStyle(color: Colors.white70), filled: false, border: InputBorder.none, enabledBorder: InputBorder.none, focusedBorder: InputBorder.none, counterText: ''),
                      ),
                    ),
            ),
            const SizedBox(height: 12),
            if (img == null)
              Row(children: [
                for (final k in _storyBgs.keys)
                  GestureDetector(
                    onTap: () => setState(() => _bg = k),
                    child: Container(
                      width: 30,
                      height: 30,
                      margin: const EdgeInsets.only(right: 8),
                      decoration: BoxDecoration(shape: BoxShape.circle, gradient: storyBg(k), border: Border.all(color: _bg == k ? Hub.ink : Colors.white, width: 2)),
                    ),
                  ),
              ]),
            if (_error != null) Padding(padding: const EdgeInsets.only(top: 8), child: Text(_error!, style: const TextStyle(color: Hub.danger))),
            const SizedBox(height: 12),
            Row(children: [
              OutlinedButton.icon(
                onPressed: img == null ? _pick : () => setState(() => _image = null),
                icon: Icon(img == null ? Icons.image_outlined : Icons.text_fields_rounded, size: 18),
                label: Text(img == null ? 'Зураг' : 'Текст'),
              ),
              const Spacer(),
              FilledButton(onPressed: _busy ? null : _post, child: Text(_busy ? '…' : 'Нийтлэх')),
            ]),
          ]),
        ),
      ),
    );
  }
}

/// Post card in the web's layout (.card.post).
class _PostCard extends StatelessWidget {
  const _PostCard({required this.post, required this.onReact, required this.onPickReaction, required this.onSave, required this.onComments, required this.onDelete});
  final Map<String, dynamic> post;
  final void Function(String) onReact;
  final VoidCallback onPickReaction, onSave, onComments, onDelete;

  @override
  Widget build(BuildContext context) {
    final a = post['author'] as Map<String, dynamic>;
    final counts = (post['reactions'] as Map).cast<String, dynamic>();
    final total = counts.values.fold<int>(0, (s, v) => s + (v as num).toInt());
    final mine = post['myReaction'] as String?;
    final comments = (post['comments'] as List).length;
    final saved = post['saved'] == true;
    final img = dataUrlBytes(post['image'] as String?);
    final (kind, kfg, kbg, _) = kindOf(post);
    final cohort = post['cohort'] as Map<String, dynamic>?;

    return SkyCard(
      padding: const EdgeInsets.fromLTRB(16, 16, 12, 12),
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Row(children: [
          Avatar(name: a['username'] ?? '', image: a['avatar'], size: 44),
          const SizedBox(width: 12),
          Expanded(
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Wrap(crossAxisAlignment: WrapCrossAlignment.center, spacing: 6, children: [
                Text(a['username'] ?? '', style: const TextStyle(fontWeight: FontWeight.w600, fontSize: 15)),
                Container(
                  padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 1),
                  decoration: BoxDecoration(color: kbg, borderRadius: BorderRadius.circular(6)),
                  child: Text(cohort != null ? (cohort['name'] ?? kind) : kind, style: TextStyle(fontSize: 11.5, fontWeight: FontWeight.w600, color: kfg)),
                ),
              ]),
              Text([if (a['student_code'] != null) a['student_code'], ago(post['created_at'])].join(' · '), style: const TextStyle(color: Hub.mute, fontSize: 12.5)),
            ]),
          ),
          if (post['mine'] == true)
            PopupMenuButton<String>(
              tooltip: 'Цэс',
              icon: const Icon(Icons.more_horiz, color: Hub.mute),
              onSelected: (_) => onDelete(),
              itemBuilder: (_) => const [PopupMenuItem(value: 'del', child: Text('Устгах'))],
            ),
        ]),
        if ((post['content'] as String).isNotEmpty) ...[
          const SizedBox(height: 12),
          Padding(padding: const EdgeInsets.only(right: 4), child: Text(post['content'], style: const TextStyle(fontSize: 14.5, height: 1.55))),
        ],
        if (img != null) ...[
          const SizedBox(height: 12),
          ClipRRect(borderRadius: BorderRadius.circular(12), child: Image.memory(img, width: double.infinity, fit: BoxFit.cover)),
        ],
        const SizedBox(height: 12),
        Row(children: [
          // Reaction pill + "add reaction" button, like the web.
          Material(
            color: mine != null ? Hub.accentSoft : Hub.surface2,
            borderRadius: BorderRadius.circular(10),
            child: InkWell(
              borderRadius: BorderRadius.circular(10),
              onTap: () => onReact(mine ?? 'like'),
              onLongPress: onPickReaction,
              child: Padding(
                padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 7),
                child: mine != null ? Text(emojiOf(mine), style: _emojiFont.copyWith(fontSize: 16)) : const Icon(Icons.favorite_border_rounded, size: 19, color: Hub.ink2),
              ),
            ),
          ),
          const SizedBox(width: 4),
          IconButton(
            tooltip: 'Реакц сонгох',
            onPressed: onPickReaction,
            style: IconButton.styleFrom(backgroundColor: Hub.surface2, minimumSize: const Size(36, 36), shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(10))),
            icon: const Icon(Icons.add_reaction_outlined, size: 19, color: Hub.ink2),
          ),
          const Spacer(),
          if (total > 0) ...[
            Text(counts.keys.where((k) => (counts[k] as num) > 0).map(emojiOf).join(), style: _emojiFont.copyWith(fontSize: 13)),
            const SizedBox(width: 3),
            Text('$total', style: const TextStyle(color: Hub.accent, fontWeight: FontWeight.w600, fontSize: 13)),
            const SizedBox(width: 10),
          ],
          _Act(icon: Icons.chat_bubble_outline_rounded, label: comments > 0 ? '$comments' : 'Сэтгэгдэл', onTap: onComments),
          _Act(icon: saved ? Icons.bookmark_rounded : Icons.bookmark_border_rounded, label: saved ? 'Хадгалсан' : 'Хадгалах', onTap: onSave, on: saved),
          IconButton(
            tooltip: 'Хуваалцах',
            onPressed: () => SharePlus.instance.share(ShareParams(text: '${a['username']}: ${post['content']}')),
            icon: const Icon(Icons.ios_share_rounded, size: 18, color: Hub.mute),
          ),
        ]),
      ]),
    );
  }
}

class _Act extends StatelessWidget {
  const _Act({required this.icon, required this.label, required this.onTap, this.on = false});
  final IconData icon;
  final String label;
  final VoidCallback onTap;
  final bool on;
  @override
  Widget build(BuildContext context) => InkWell(
        borderRadius: BorderRadius.circular(8),
        onTap: onTap,
        child: Padding(
          padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 8),
          child: Row(mainAxisSize: MainAxisSize.min, children: [
            Icon(icon, size: 17, color: on ? Hub.accent : Hub.mute),
            const SizedBox(width: 4),
            Text(label, style: TextStyle(fontSize: 13, color: on ? Hub.accent : Hub.ink2)),
          ]),
        ),
      );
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
