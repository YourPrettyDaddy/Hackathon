import 'package:flutter/material.dart';

import '../api.dart';
import '../day.dart';
import '../sky.dart';
import '../theme.dart';
import '../widgets.dart';

/// Календарь — the web's month grid (dots per type, exam codes under the day) and the chosen
/// day's list. Adding classes, infosys import and the exam Excel stay on the web.
class CalendarScreen extends StatefulWidget {
  const CalendarScreen({super.key});
  @override
  State<CalendarScreen> createState() => _CalendarScreenState();
}

const _typeColor = {'class': Hub.accent, 'exam': Hub.danger, 'deadline': Color(0xFFD08A1E), 'event': Hub.success};
String _typeOf(DayItem i) => i.isExam ? 'exam' : (i.kind == 'deadline' ? 'deadline' : (i.kind == 'event' ? 'event' : 'class'));

class _CalendarScreenState extends State<CalendarScreen> {
  Schedule _s = Schedule.empty();
  bool _loading = true;
  String? _error;
  DateTime _selected = dayOnly(DateTime.now());
  late DateTime _month = DateTime(_selected.year, _selected.month);

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    try {
      final r = await Api.I.get('/api/calendar');
      setState(() {
        _s = Schedule.fromJson(r);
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
    final today = dayOnly(DateTime.now());
    final first = DateTime(_month.year, _month.month, 1);
    final start = first.subtract(Duration(days: first.weekday - 1));
    final days = List.generate(42, (i) => DateTime(start.year, start.month, start.day + i));
    final weeks = days.last.subtract(const Duration(days: 6)).month != _month.month && days[35].month != _month.month ? 5 : 6;
    final items = _s.on(_selected);

    return RefreshIndicator(
      onRefresh: _load,
      child: ListView(padding: const EdgeInsets.fromLTRB(12, 0, 12, 24), children: [
        const SkyHeader(title: 'Календарь'),
        if (_loading || _error != null)
          SkyCard(child: Status(loading: _loading, error: _error, onRetry: _load))
        else ...[
          SkyCard(
            padding: const EdgeInsets.fromLTRB(14, 14, 14, 12),
            child: Column(children: [
              Row(children: [
                Expanded(child: Text('${_month.year} оны ${_month.month}-р сар', style: h2(16.5))),
                TextButton(
                  onPressed: () => setState(() {
                    _selected = today;
                    _month = DateTime(today.year, today.month);
                  }),
                  style: TextButton.styleFrom(foregroundColor: Hub.ink2, padding: const EdgeInsets.symmetric(horizontal: 8)),
                  child: const Text('Өнөөдөр', style: TextStyle(fontSize: 13)),
                ),
                IconButton(tooltip: 'Өмнөх сар', onPressed: () => setState(() => _month = DateTime(_month.year, _month.month - 1)), icon: const Icon(Icons.chevron_left, color: Hub.ink2)),
                IconButton(tooltip: 'Дараах сар', onPressed: () => setState(() => _month = DateTime(_month.year, _month.month + 1)), icon: const Icon(Icons.chevron_right, color: Hub.ink2)),
              ]),
              const SizedBox(height: 6),
              Row(children: [
                for (final w in weekdayShort)
                  Expanded(child: Center(child: Text(w, style: const TextStyle(color: Hub.mute, fontSize: 12, fontWeight: FontWeight.w500)))),
              ]),
              const SizedBox(height: 6),
              for (var w = 0; w < weeks; w++)
                Padding(
                  padding: const EdgeInsets.only(bottom: 5),
                  child: Row(children: [
                    for (var d = 0; d < 7; d++)
                      Expanded(
                        child: Padding(
                          padding: const EdgeInsets.symmetric(horizontal: 2.5),
                          child: _DayCell(
                            date: days[w * 7 + d],
                            inMonth: days[w * 7 + d].month == _month.month,
                            today: days[w * 7 + d] == today,
                            selected: days[w * 7 + d] == _selected,
                            items: _s.on(days[w * 7 + d]),
                            onTap: () => setState(() {
                              _selected = days[w * 7 + d];
                              if (_selected.month != _month.month) _month = DateTime(_selected.year, _selected.month);
                            }),
                          ),
                        ),
                      ),
                  ]),
                ),
              const SizedBox(height: 6),
              Wrap(spacing: 12, runSpacing: 4, children: [
                for (final t in const [('class', 'Хичээл'), ('exam', 'Шалгалт'), ('deadline', 'Хугацаа'), ('event', 'Үйл явдал')])
                  Row(mainAxisSize: MainAxisSize.min, children: [
                    Container(width: 7, height: 7, decoration: BoxDecoration(color: _typeColor[t.$1], shape: BoxShape.circle)),
                    const SizedBox(width: 5),
                    Text(t.$2, style: const TextStyle(fontSize: 12, color: Hub.mute)),
                  ]),
              ]),
            ]),
          ),
          const SizedBox(height: 12),
          SkyCard(
            padding: const EdgeInsets.fromLTRB(16, 16, 16, 8),
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text('${_selected.month}-р сарын ${_selected.day}, ${weekdayLong[_selected.weekday - 1]}', style: h2(16)),
              const SizedBox(height: 10),
              if (items.isEmpty)
                const Padding(padding: EdgeInsets.only(bottom: 10), child: Text('Энэ өдөр хичээл, үйл явдал алга.', style: TextStyle(color: Hub.mute)))
              else
                for (final it in items) _Row(item: it),
            ]),
          ),
          const Padding(
            padding: EdgeInsets.fromLTRB(4, 14, 4, 0),
            child: Text('Хуваарь нэмэх, infosys-оос татах, шалгалтын хуваарь оруулахыг вэб хувилбар дээр хийнэ.', style: TextStyle(color: Hub.mute, fontSize: 12.5)),
          ),
        ],
      ]),
    );
  }
}

class _DayCell extends StatelessWidget {
  const _DayCell({required this.date, required this.inMonth, required this.today, required this.selected, required this.items, required this.onTap});
  final DateTime date;
  final bool inMonth, today, selected;
  final List<DayItem> items;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final types = <String>{for (final i in items) _typeOf(i)};
    final exam = items.where((i) => i.isExam).firstOrNull;
    return Semantics(
      button: true,
      selected: selected,
      label: '${date.month}-р сарын ${date.day}',
      child: Material(
        color: selected ? Hub.accentSoft : (inMonth ? Hub.surface2 : Colors.transparent),
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(10), side: BorderSide(color: selected ? Hub.accent : Colors.transparent, width: 1.5)),
        child: InkWell(
          borderRadius: BorderRadius.circular(10),
          onTap: onTap,
          child: SizedBox(
            height: 54,
            child: Column(mainAxisAlignment: MainAxisAlignment.center, children: [
              Container(
                width: 24,
                height: 24,
                alignment: Alignment.center,
                decoration: today ? const BoxDecoration(color: Hub.accent, shape: BoxShape.circle) : null,
                child: Text('${date.day}',
                    style: TextStyle(fontSize: 13.5, fontWeight: FontWeight.w600, color: today ? Colors.white : (inMonth ? Hub.ink : Hub.mute.withValues(alpha: 0.6)))),
              ),
              const SizedBox(height: 3),
              Row(mainAxisAlignment: MainAxisAlignment.center, children: [
                for (final t in types)
                  Container(width: 5, height: 5, margin: const EdgeInsets.symmetric(horizontal: 1), decoration: BoxDecoration(color: _typeColor[t], shape: BoxShape.circle)),
              ]),
              if (exam != null && exam.hasCode)
                Text(exam.key, maxLines: 1, overflow: TextOverflow.clip, style: const TextStyle(fontSize: 8.5, color: Hub.danger, fontWeight: FontWeight.w600)),
            ]),
          ),
        ),
      ),
    );
  }
}

/// One line of the day list (web: "10:40–11:30  Философи / HSS241 · Лекц · Цахим").
class _Row extends StatelessWidget {
  const _Row({required this.item});
  final DayItem item;
  @override
  Widget build(BuildContext context) {
    final c = _typeColor[_typeOf(item)]!;
    final sub = [if (item.hasCode) item.key, kindLabel[item.kind] ?? item.kind, if (item.place.isNotEmpty) item.place, if (item.teacher.isNotEmpty) item.teacher].join(' · ');
    return Container(
      margin: const EdgeInsets.only(bottom: 8),
      padding: const EdgeInsets.fromLTRB(12, 10, 12, 10),
      decoration: BoxDecoration(color: Hub.surface2, borderRadius: BorderRadius.circular(12)),
      child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
        SizedBox(
          width: 92,
          child: Text(item.start.isEmpty ? 'Өдөржин' : '${item.start}${item.end.isNotEmpty ? '–${item.end}' : ''}', style: const TextStyle(fontSize: 13, color: Hub.ink2, fontFeatures: [])),
        ),
        Expanded(
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Row(children: [
              Container(width: 7, height: 7, decoration: BoxDecoration(color: c, shape: BoxShape.circle)),
              const SizedBox(width: 6),
              Expanded(child: Text(item.title, style: const TextStyle(fontWeight: FontWeight.w600, fontSize: 14))),
            ]),
            if (sub.isNotEmpty) Padding(padding: const EdgeInsets.only(top: 2, left: 13), child: Text(sub, style: const TextStyle(color: Hub.mute, fontSize: 12.5))),
          ]),
        ),
      ]),
    );
  }
}
