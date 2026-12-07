import 'package:flutter/material.dart';
import 'package:intl/intl.dart';

import '../api.dart';
import '../theme.dart';
import '../widgets.dart';
import 'common.dart';

/// Read-only calendar: the week strip, the chosen day's classes and events, and upcoming exams.
/// Adding classes, infosys import and the Excel exam schedule stay on the web.
class CalendarScreen extends StatefulWidget {
  const CalendarScreen({super.key});
  @override
  State<CalendarScreen> createState() => _CalendarScreenState();
}

class _Item {
  _Item({required this.title, required this.start, required this.end, required this.kind, this.place = '', this.sub = '', this.isClass = false});
  final String title, start, end, kind, place, sub;
  final bool isClass;
}

const _kindLabel = {'exam': 'Шалгалт', 'deadline': 'Эцсийн хугацаа', 'event': 'Үйл явдал', 'lecture': 'Лекц', 'seminar': 'Семинар', 'lab': 'Лаборатори'};
(Color, Color) _kindColor(String k) => switch (k) {
      'exam' => (Hub.rose, Hub.roseSoft),
      'deadline' => (Hub.amber, Hub.peach),
      'seminar' => (Hub.green, Hub.mint),
      'lab' => (Hub.blue, Hub.sky),
      'lecture' => (Hub.accent, Hub.accentSoft),
      _ => (Hub.blue, Hub.sky),
    };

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
        isClass: true,
      ));
    }
    for (final e in _events.where((e) => e['date'] == iso)) {
      out.add(_Item(title: e['title'] ?? '', start: e['start_time'] ?? '', end: e['end_time'] ?? '', kind: e['kind'] ?? 'event', place: e['location'] ?? '', sub: e['note'] ?? ''));
    }
    out.sort((a, b) => a.start.compareTo(b.start));
    return out;
  }

  bool _busyOn(DateTime d) => _itemsOn(d).isNotEmpty;

  @override
  Widget build(BuildContext context) {
    final monday = _selected.subtract(Duration(days: _selected.weekday - 1));
    final week = List.generate(7, (i) => DateTime(monday.year, monday.month, monday.day + i));
    final today = _day(DateTime.now());
    final items = _itemsOn(_selected);
    final todayIso = _iso.format(today);
    final upcoming = _events.where((e) => e['kind'] == 'exam' && (e['date'] as String).compareTo(todayIso) >= 0).toList();

    return Scaffold(
      appBar: hubAppBar(context, 'Календарь', actions: [
        IconButton(
          tooltip: 'Өдөр сонгох',
          icon: const Icon(Icons.event_outlined),
          onPressed: () async {
            final d = await showDatePicker(context: context, initialDate: _selected, firstDate: DateTime(2025), lastDate: DateTime(2028), locale: const Locale('en'));
            if (d != null) setState(() => _selected = _day(d));
          },
        ),
      ]),
      body: _loading || _error != null
          ? Status(loading: _loading, error: _error, onRetry: _load)
          : RefreshIndicator(
              onRefresh: _load,
              child: ListView(padding: const EdgeInsets.only(bottom: 24), children: [
                Container(
                  color: Hub.surface,
                  padding: const EdgeInsets.fromLTRB(4, 8, 4, 12),
                  child: Column(children: [
                    Row(children: [
                      IconButton(tooltip: 'Өмнөх долоо хоног', onPressed: () => setState(() => _selected = _selected.subtract(const Duration(days: 7))), icon: const Icon(Icons.chevron_left)),
                      Expanded(
                        child: Text('${DateFormat('yyyy').format(_selected)} оны ${_selected.month}-р сар',
                            textAlign: TextAlign.center, style: const TextStyle(fontWeight: FontWeight.w600, fontSize: 16)),
                      ),
                      IconButton(tooltip: 'Дараах долоо хоног', onPressed: () => setState(() => _selected = _selected.add(const Duration(days: 7))), icon: const Icon(Icons.chevron_right)),
                    ]),
                    Row(children: [
                      for (final d in week)
                        Expanded(
                          child: _DayCell(
                            date: d,
                            selected: d == _selected,
                            today: d == today,
                            dot: _busyOn(d),
                            onTap: () => setState(() => _selected = d),
                          ),
                        ),
                    ]),
                  ]),
                ),
                const Divider(),
                Padding(
                  padding: const EdgeInsets.fromLTRB(16, 16, 16, 8),
                  child: Text(_selected == today ? 'Өнөөдөр' : '${DateFormat('MM/dd').format(_selected)} · ${const ['Даваа', 'Мягмар', 'Лхагва', 'Пүрэв', 'Баасан', 'Бямба', 'Ням'][_selected.weekday - 1]}',
                      style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w600)),
                ),
                if (items.isEmpty)
                  const Padding(padding: EdgeInsets.symmetric(horizontal: 16, vertical: 8), child: Text('Энэ өдөр хичээл, үйл явдал алга.', style: TextStyle(color: Hub.muted)))
                else
                  for (final it in items) _ItemTile(item: it),
                if (upcoming.isNotEmpty) ...[
                  const Padding(
                    padding: EdgeInsets.fromLTRB(16, 24, 16, 8),
                    child: Text('Удахгүй болох шалгалтууд', style: TextStyle(fontSize: 17, fontWeight: FontWeight.w600)),
                  ),
                  for (final e in upcoming.take(12))
                    Padding(
                      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 4),
                      child: Card(
                        child: ListTile(
                          onTap: () => setState(() => _selected = _day(DateTime.parse(e['date']))),
                          leading: _DateBadge(date: DateTime.parse(e['date'])),
                          title: Text(e['title'] ?? '', style: const TextStyle(fontWeight: FontWeight.w600, fontSize: 14.5)),
                          subtitle: Text([e['start_time'], e['location']].where((s) => '${s ?? ''}'.isNotEmpty).join(' · ')),
                        ),
                      ),
                    ),
                ],
                const Padding(
                  padding: EdgeInsets.fromLTRB(16, 24, 16, 0),
                  child: Text('Хуваарь нэмэх, infosys-оос татах, шалгалтын хуваарь оруулахыг вэб хувилбар дээр хийнэ.', style: TextStyle(color: Hub.muted, fontSize: 13)),
                ),
              ]),
            ),
    );
  }
}

class _DayCell extends StatelessWidget {
  const _DayCell({required this.date, required this.selected, required this.today, required this.dot, required this.onTap});
  final DateTime date;
  final bool selected, today, dot;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final fg = selected ? Colors.white : (today ? Hub.accent : Hub.ink);
    return Semantics(
      selected: selected,
      button: true,
      label: '${date.month}-р сарын ${date.day}',
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(14),
        child: Container(
          margin: const EdgeInsets.symmetric(horizontal: 3),
          padding: const EdgeInsets.symmetric(vertical: 8),
          decoration: BoxDecoration(
            color: selected ? Hub.accent : (today ? Hub.accentSoft : Colors.transparent),
            borderRadius: BorderRadius.circular(14),
          ),
          child: Column(children: [
            Text(const ['Да', 'Мя', 'Лх', 'Пү', 'Ба', 'Бя', 'Ня'][date.weekday - 1], style: TextStyle(fontSize: 12, color: selected ? Colors.white70 : Hub.muted)),
            const SizedBox(height: 4),
            Text('${date.day}', style: TextStyle(fontSize: 17, fontWeight: FontWeight.w700, color: fg)),
            const SizedBox(height: 4),
            Container(width: 5, height: 5, decoration: BoxDecoration(shape: BoxShape.circle, color: dot ? (selected ? Colors.white : Hub.accent) : Colors.transparent)),
          ]),
        ),
      ),
    );
  }
}

class _ItemTile extends StatelessWidget {
  const _ItemTile({required this.item});
  final _Item item;

  @override
  Widget build(BuildContext context) {
    final (fg, bg) = _kindColor(item.kind);
    return Padding(
      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 4),
      child: Card(
        child: IntrinsicHeight(
          child: Row(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
            Container(width: 5, decoration: BoxDecoration(color: fg, borderRadius: const BorderRadius.horizontal(left: Radius.circular(16)))),
            SizedBox(
              width: 64,
              child: Padding(
                padding: const EdgeInsets.symmetric(vertical: 12),
                child: Column(children: [
                  Text(item.start.isEmpty ? '—' : item.start, style: const TextStyle(fontWeight: FontWeight.w700)),
                  if (item.end.isNotEmpty) Text(item.end, style: const TextStyle(color: Hub.muted, fontSize: 12.5)),
                ]),
              ),
            ),
            Expanded(
              child: Padding(
                padding: const EdgeInsets.fromLTRB(4, 12, 12, 12),
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Text(item.title, style: const TextStyle(fontWeight: FontWeight.w600)),
                  if (item.sub.isNotEmpty) Text(item.sub, style: const TextStyle(color: Hub.ink2, fontSize: 13)),
                  const SizedBox(height: 6),
                  Wrap(spacing: 6, runSpacing: 4, children: [
                    Badge2(_kindLabel[item.kind] ?? item.kind, fg: fg, bg: bg),
                    if (item.place.isNotEmpty) Badge2(item.place, fg: Hub.ink2, bg: Hub.surface2),
                  ]),
                ]),
              ),
            ),
          ]),
        ),
      ),
    );
  }
}

class _DateBadge extends StatelessWidget {
  const _DateBadge({required this.date});
  final DateTime date;
  @override
  Widget build(BuildContext context) => Container(
        width: 46,
        padding: const EdgeInsets.symmetric(vertical: 4),
        decoration: BoxDecoration(color: Hub.roseSoft, borderRadius: BorderRadius.circular(10)),
        child: Column(mainAxisSize: MainAxisSize.min, children: [
          Text('${date.month}-р сар', style: const TextStyle(fontSize: 10, color: Hub.rose)),
          Text('${date.day}', style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w700, color: Hub.rose)),
        ]),
      );
}
