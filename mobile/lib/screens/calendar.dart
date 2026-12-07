import 'package:flutter/material.dart';
import 'package:intl/intl.dart';

import '../api.dart';
import '../theme.dart';
import '../widgets.dart';

/// Week strip, the chosen day's classes/events as coloured blocks, and this week's exams.
/// Adding classes, infosys import and the Excel exam schedule stay on the web.
class CalendarScreen extends StatefulWidget {
  const CalendarScreen({super.key});
  @override
  State<CalendarScreen> createState() => _CalendarScreenState();
}

class _Item {
  _Item({required this.title, required this.start, required this.end, required this.kind, this.place = '', this.sub = ''});
  final String title, start, end, kind, place, sub;
}

const _kindLabel = {'exam': 'Шалгалт', 'deadline': 'Эцсийн хугацаа', 'event': 'Үйл явдал', 'lecture': 'Лекц', 'seminar': 'Семинар', 'lab': 'Лаборатори'};
Color _block(String k) => switch (k) {
      'exam' => Hub.sun,
      'deadline' => Hub.pink,
      'seminar' => Hub.mint,
      'lab' => Hub.lime,
      'event' => Hub.pink,
      _ => Hub.lav,
    };

const _wd = ['Да', 'Мя', 'Лх', 'Пү', 'Ба', 'Бя', 'Ня'];
const _wdLong = ['Даваа', 'Мягмар', 'Лхагва', 'Пүрэв', 'Баасан', 'Бямба', 'Ням'];
DateTime _day(DateTime d) => DateTime(d.year, d.month, d.day);
final _iso = DateFormat('yyyy-MM-dd');

class _CalendarScreenState extends State<CalendarScreen> {
  List<Map<String, dynamic>> _classes = [], _events = [];
  bool _loading = true;
  String? _error;
  DateTime _selected = _day(DateTime.now());

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    try {
      final r = await Api.I.get('/api/calendar');
      setState(() {
        _classes = (r['classes'] as List).cast<Map<String, dynamic>>();
        _events = (r['events'] as List).cast<Map<String, dynamic>>();
        _error = null;
      });
    } on ApiException catch (e) {
      setState(() => _error = e.message);
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  List<_Item> _itemsOn(DateTime d) {
    final iso = _iso.format(d);
    final out = <_Item>[];
    for (final c in _classes) {
      if (c['weekday'] != d.weekday) continue;
      final from = c['valid_from'] as String?, to = c['valid_to'] as String?;
      if (from != null && iso.compareTo(from) < 0) continue;
      if (to != null && iso.compareTo(to) > 0) continue;
      out.add(_Item(
        title: c['title'] ?? '',
        start: c['start_time'] ?? '',
        end: c['end_time'] ?? '',
        kind: c['kind'] ?? 'lecture',
        place: c['room'] ?? '',
        sub: [c['code'], c['teacher']].where((s) => '${s ?? ''}'.isNotEmpty).join(' · '),
      ));
    }
    for (final e in _events.where((e) => e['date'] == iso)) {
      out.add(_Item(title: e['title'] ?? '', start: e['start_time'] ?? '', end: e['end_time'] ?? '', kind: e['kind'] ?? 'event', place: e['location'] ?? '', sub: e['note'] ?? ''));
    }
    out.sort((a, b) => a.start.compareTo(b.start));
    return out;
  }

  bool _examOn(DateTime d) => _events.any((e) => e['date'] == _iso.format(d) && e['kind'] == 'exam');

  @override
  Widget build(BuildContext context) {
    final monday = _selected.subtract(Duration(days: _selected.weekday - 1));
    final week = List.generate(7, (i) => DateTime(monday.year, monday.month, monday.day + i));
    final today = _day(DateTime.now());
    final items = _itemsOn(_selected);
    final from = _iso.format(week.first), to = _iso.format(week.last);
    final weekExams = _events.where((e) => e['kind'] == 'exam' && (e['date'] as String).compareTo(from) >= 0 && (e['date'] as String).compareTo(to) <= 0).toList()
      ..sort((a, b) => '${a['date']}${a['start_time']}'.compareTo('${b['date']}${b['start_time']}'));
    final todayIso = _iso.format(today);
    final later = _events.where((e) => e['kind'] == 'exam' && (e['date'] as String).compareTo(to) > 0 && (e['date'] as String).compareTo(todayIso) >= 0).toList();

    return Scaffold(
      body: SafeArea(
        bottom: false,
        child: _loading || _error != null
            ? Status(loading: _loading, error: _error, onRetry: _load)
            : RefreshIndicator(
                onRefresh: _load,
                child: ListView(padding: const EdgeInsets.only(bottom: 32), children: [
                  ScreenHead(
                    title: Text('${_selected.year} оны ${_selected.month}-р сар', style: h1(26)),
                    actions: [
                      RoundIcon(icon: Icons.chevron_left, tooltip: 'Өмнөх долоо хоног', onTap: () => setState(() => _selected = _selected.subtract(const Duration(days: 7)))),
                      RoundIcon(icon: Icons.chevron_right, tooltip: 'Дараах долоо хоног', onTap: () => setState(() => _selected = _selected.add(const Duration(days: 7)))),
                    ],
                  ),
                  Padding(
                    padding: const EdgeInsets.symmetric(horizontal: 18),
                    child: Row(children: [
                      for (final d in week)
                        Expanded(
                          child: Padding(
                            padding: const EdgeInsets.symmetric(horizontal: 3),
                            child: _DayPill(
                              date: d,
                              on: d == _selected,
                              today: d == today,
                              dot: _itemsOn(d).isNotEmpty,
                              exam: _examOn(d),
                              onTap: () => setState(() => _selected = d),
                            ),
                          ),
                        ),
                    ]),
                  ),
                  Padding(
                    padding: const EdgeInsets.fromLTRB(20, 22, 20, 10),
                    child: Row(children: [
                      Text(_selected == today ? 'Өнөөдөр' : _wdLong[_selected.weekday - 1], style: h2(19)),
                      const Spacer(),
                      if (_selected != today)
                        TextButton(onPressed: () => setState(() => _selected = today), child: const Text('Өнөөдөр'))
                      else
                        Text('${items.length} зүйл', style: const TextStyle(color: Hub.mute, fontWeight: FontWeight.w600)),
                    ]),
                  ),
                  if (items.isEmpty)
                    const Padding(padding: EdgeInsets.symmetric(horizontal: 20, vertical: 6), child: Text('Энэ өдөр хичээл, үйл явдал алга. 🎉', style: TextStyle(color: Hub.mute, fontSize: 15)))
                  else
                    for (final it in items) _Block(item: it),
                  if (weekExams.isNotEmpty || later.isNotEmpty)
                    Padding(
                      padding: const EdgeInsets.fromLTRB(20, 20, 20, 0),
                      child: Container(
                        padding: const EdgeInsets.fromLTRB(18, 18, 18, 10),
                        decoration: BoxDecoration(color: Hub.navy, borderRadius: BorderRadius.circular(26)),
                        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                          Text(weekExams.isNotEmpty ? 'Энэ долоо хоногийн шалгалт' : 'Удахгүй болох шалгалт', style: h2(17).copyWith(color: Colors.white)),
                          const SizedBox(height: 10),
                          for (final e in (weekExams.isNotEmpty ? weekExams : later.take(4)))
                            InkWell(
                              onTap: () => setState(() => _selected = _day(DateTime.parse(e['date']))),
                              child: Padding(
                                padding: const EdgeInsets.only(bottom: 10),
                                child: Row(children: [
                                  Pill.sun(() {
                                    final d = DateTime.parse(e['date']);
                                    return '${_wd[d.weekday - 1]} ${d.day}';
                                  }()),
                                  const SizedBox(width: 10),
                                  Expanded(child: Text(e['title'] ?? '', maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(color: Colors.white, fontSize: 15, fontWeight: FontWeight.w600))),
                                  Text([e['start_time'], e['location']].where((s) => '${s ?? ''}'.isNotEmpty).join(' · '), style: const TextStyle(color: Color(0xFFC9D0FF), fontSize: 13)),
                                ]),
                              ),
                            ),
                        ]),
                      ),
                    ),
                  const Padding(
                    padding: EdgeInsets.fromLTRB(20, 22, 20, 0),
                    child: Text('Хуваарь нэмэх, infosys-оос татах, шалгалтын хуваарь оруулахыг вэб хувилбар дээр хийнэ.', style: TextStyle(color: Hub.mute, fontSize: 13)),
                  ),
                ]),
              ),
      ),
    );
  }
}

class _DayPill extends StatelessWidget {
  const _DayPill({required this.date, required this.on, required this.today, required this.dot, required this.exam, required this.onTap});
  final DateTime date;
  final bool on, today, dot, exam;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return Semantics(
      selected: on,
      button: true,
      label: '${date.month}-р сарын ${date.day}',
      child: Material(
        color: on ? Hub.sun : Hub.soft,
        borderRadius: BorderRadius.circular(14),
        child: InkWell(
          borderRadius: BorderRadius.circular(14),
          onTap: onTap,
          child: Padding(
            padding: const EdgeInsets.symmetric(vertical: 8),
            child: Column(children: [
              Text(_wd[date.weekday - 1], style: TextStyle(fontSize: 12, color: on ? Hub.sunD : Hub.ink2)),
              const SizedBox(height: 2),
              Text('${date.day}', style: TextStyle(fontSize: 17, fontWeight: FontWeight.w800, color: today ? Hub.navy : Hub.ink)),
              const SizedBox(height: 3),
              Container(width: 5, height: 5, decoration: BoxDecoration(shape: BoxShape.circle, color: exam ? Hub.pinkD : (dot ? Hub.navy : Colors.transparent))),
            ]),
          ),
        ),
      ),
    );
  }
}

class _Block extends StatelessWidget {
  const _Block({required this.item});
  final _Item item;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.fromLTRB(20, 0, 20, 10),
      child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
        SizedBox(
          width: 60,
          child: Padding(
            padding: const EdgeInsets.only(top: 12),
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text(item.start.isEmpty ? '—' : item.start, style: const TextStyle(fontSize: 16.5, fontWeight: FontWeight.w800)),
              if (item.end.isNotEmpty) Text(item.end, style: const TextStyle(fontSize: 12.5, color: Hub.mute, fontWeight: FontWeight.w500)),
            ]),
          ),
        ),
        const SizedBox(width: 8),
        Expanded(
          child: Container(
            padding: const EdgeInsets.fromLTRB(14, 12, 14, 12),
            decoration: BoxDecoration(color: _block(item.kind), borderRadius: BorderRadius.circular(20)),
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text(item.title, style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 15.5)),
              if (item.place.isNotEmpty || item.sub.isNotEmpty)
                Text([item.place, item.sub].where((s) => s.isNotEmpty).join(' · '), style: const TextStyle(fontSize: 13.5, color: Hub.ink2)),
              const SizedBox(height: 6),
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2),
                decoration: BoxDecoration(color: Colors.white.withValues(alpha: 0.55), borderRadius: BorderRadius.circular(10)),
                child: Text(_kindLabel[item.kind] ?? item.kind, style: const TextStyle(fontSize: 11.5, fontWeight: FontWeight.w700)),
              ),
            ]),
          ),
        ),
      ]),
    );
  }
}
