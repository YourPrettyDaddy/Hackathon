import 'package:flutter/material.dart';

import '../api.dart';
import '../day.dart';
import '../sky.dart';
import '../theme.dart';
import '../widgets.dart';

/// Week strip, the chosen day's classes/events on a fixed time column, and the coming exams.
/// Adding classes, infosys import and the Excel exam schedule stay on the web.
class CalendarScreen extends StatefulWidget {
  const CalendarScreen({super.key});
  @override
  State<CalendarScreen> createState() => _CalendarScreenState();
}

class _CalendarScreenState extends State<CalendarScreen> {
  Schedule _s = Schedule.empty();
  bool _loading = true;
  String? _error;
  DateTime _selected = dayOnly(DateTime.now());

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

  void _shift(int days) => setState(() => _selected = _selected.add(Duration(days: days)));

  @override
  Widget build(BuildContext context) {
    final now = DateTime.now();
    final today = dayOnly(now);
    final monday = _selected.subtract(Duration(days: _selected.weekday - 1));
    final week = List.generate(7, (i) => DateTime(monday.year, monday.month, monday.day + i));
    final items = _s.on(_selected);
    final exams = _s.upcomingExams(now);

    return ValueListenableBuilder<Sky>(
      valueListenable: SkyClock.I,
      builder: (context, sky, _) => Scaffold(
        backgroundColor: Colors.transparent,
        body: SafeArea(
          bottom: false,
          child: RefreshIndicator(
            onRefresh: _load,
            child: ListView(padding: const EdgeInsets.only(bottom: 110), children: [
              SkyHeader(
                title: '${_selected.month}-р сар',
                subtitle: '${_selected.year} · ${_selected == today ? 'Өнөөдөр' : weekdayLong[_selected.weekday - 1]}',
                actions: [
                  SkyIconButton(icon: Icons.chevron_left_rounded, tooltip: 'Өмнөх долоо хоног', sky: sky, onTap: () => _shift(-7)),
                  SkyIconButton(icon: Icons.chevron_right_rounded, tooltip: 'Дараах долоо хоног', sky: sky, onTap: () => _shift(7)),
                ],
              ),
              Padding(
                padding: const EdgeInsets.symmetric(horizontal: 16),
                child: SkyCard(
                  padding: const EdgeInsets.all(8),
                  child: Row(children: [
                    for (final d in week)
                      Expanded(
                        child: _DayCell(
                          date: d,
                          on: d == _selected,
                          today: d == today,
                          dot: _s.on(d).isNotEmpty,
                          exam: _s.on(d).any((i) => i.isExam),
                          onTap: () => setState(() => _selected = d),
                        ),
                      ),
                  ]),
                ),
              ),
              const SizedBox(height: 16),
              if (_loading || _error != null)
                Padding(padding: const EdgeInsets.symmetric(horizontal: 16), child: SkyCard(child: Status(loading: _loading, error: _error, onRetry: _load)))
              else
                Padding(
                  padding: const EdgeInsets.symmetric(horizontal: 16),
                  child: SkyCard(
                    padding: const EdgeInsets.fromLTRB(16, 16, 16, 8),
                    child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                      Row(children: [
                        Text(_selected == today ? 'Өнөөдөр' : '${weekdayLong[_selected.weekday - 1]}, ${_selected.month}/${_selected.day}', style: h2(18)),
                        const Spacer(),
                        if (_selected != today)
                          TextButton(onPressed: () => setState(() => _selected = today), child: const Text('Өнөөдөр'))
                        else
                          Text('${items.length} зүйл', style: const TextStyle(color: Hub.mute, fontWeight: FontWeight.w600)),
                      ]),
                      const SizedBox(height: 8),
                      if (items.isEmpty)
                        const Padding(padding: EdgeInsets.only(bottom: 12), child: Text('Энэ өдөр хичээл, үйл явдал алга.', style: TextStyle(color: Hub.mute, fontSize: 15)))
                      else
                        for (final it in items) _Slot(item: it, now: now),
                    ]),
                  ),
                ),
              if (exams.isNotEmpty) ...[
                const SizedBox(height: 16),
                Padding(
                  padding: const EdgeInsets.symmetric(horizontal: 16),
                  child: Container(
                    padding: const EdgeInsets.fromLTRB(18, 18, 18, 8),
                    decoration: BoxDecoration(
                      gradient: const LinearGradient(begin: Alignment.topLeft, end: Alignment.bottomRight, colors: [Color(0xFF16205E), Hub.navy]),
                      borderRadius: BorderRadius.circular(24),
                      boxShadow: SkyCard.shadow,
                    ),
                    child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                      Row(children: [
                        const Icon(Icons.edit_calendar_rounded, color: Hub.sun, size: 20),
                        const SizedBox(width: 8),
                        Text('Удахгүй болох шалгалт', style: h2(17).copyWith(color: Colors.white)),
                      ]),
                      const SizedBox(height: 12),
                      for (final e in exams.take(6))
                        InkWell(
                          borderRadius: BorderRadius.circular(12),
                          onTap: () => setState(() => _selected = dayOnly(e.date)),
                          child: Padding(
                            padding: const EdgeInsets.only(bottom: 12),
                            child: Row(children: [
                              Container(
                                width: 52,
                                padding: const EdgeInsets.symmetric(vertical: 6),
                                decoration: BoxDecoration(color: Hub.sun, borderRadius: BorderRadius.circular(12)),
                                child: Column(children: [
                                  Text(weekdayShort[e.date.weekday - 1], style: const TextStyle(color: Hub.sunD, fontSize: 11.5, fontWeight: FontWeight.w700)),
                                  Text('${e.date.day}', style: const TextStyle(color: Hub.sunD, fontSize: 19, fontWeight: FontWeight.w900, height: 1.1)),
                                ]),
                              ),
                              const SizedBox(width: 12),
                              Expanded(
                                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                                  Text(e.title, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(color: Colors.white, fontSize: 15, fontWeight: FontWeight.w700)),
                                  Text([e.start, e.place, daysLeft(e.date, now)].where((s) => s.isNotEmpty).join(' · '), style: const TextStyle(color: Color(0xFFC9D0FF), fontSize: 13)),
                                ]),
                              ),
                            ]),
                          ),
                        ),
                    ]),
                  ),
                ),
              ],
              Padding(
                padding: const EdgeInsets.fromLTRB(24, 18, 24, 0),
                child: Text('Хуваарь нэмэх, infosys-оос татах, шалгалтын хуваарь оруулахыг вэб хувилбар дээр хийнэ.', style: TextStyle(color: sky.lowerOnSoft, fontSize: 13, fontWeight: FontWeight.w500)),
              ),
            ]),
          ),
        ),
      ),
    );
  }
}

class _DayCell extends StatelessWidget {
  const _DayCell({required this.date, required this.on, required this.today, required this.dot, required this.exam, required this.onTap});
  final DateTime date;
  final bool on, today, dot, exam;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return Semantics(
      selected: on,
      button: true,
      label: '${date.month}-р сарын ${date.day}',
      child: GestureDetector(
        onTap: onTap,
        child: AnimatedContainer(
          duration: const Duration(milliseconds: 220),
          curve: Curves.easeOutCubic,
          margin: const EdgeInsets.symmetric(horizontal: 2),
          padding: const EdgeInsets.symmetric(vertical: 9),
          decoration: BoxDecoration(
            color: on ? Hub.navy : (today ? Hub.lavS : Colors.transparent),
            borderRadius: BorderRadius.circular(16),
          ),
          child: Column(children: [
            Text(weekdayShort[date.weekday - 1], style: TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: on ? const Color(0xFFC9D0FF) : Hub.mute)),
            const SizedBox(height: 3),
            Text('${date.day}', style: TextStyle(fontSize: 18, fontWeight: FontWeight.w800, color: on ? Colors.white : (today ? Hub.navy : Hub.ink))),
            const SizedBox(height: 4),
            Container(
              width: 6,
              height: 6,
              decoration: BoxDecoration(shape: BoxShape.circle, color: exam ? (on ? Hub.sun : Hub.pinkD) : (dot ? (on ? Colors.white : Hub.lav2) : Colors.transparent)),
            ),
          ]),
        ),
      ),
    );
  }
}

/// One slot on the fixed time column: start/end on the left, the course's ribbon block on the right.
class _Slot extends StatelessWidget {
  const _Slot({required this.item, required this.now});
  final DayItem item;
  final DateTime now;

  @override
  Widget build(BuildContext context) {
    final (bg, fg) = item.isExam ? (Hub.sun, Hub.sunD) : ribbonFor(item.key);
    final live = !item.startsAt.isAfter(now) && item.endsAt.isAfter(now);
    final past = !item.endsAt.isAfter(now);
    return Opacity(
      opacity: past ? 0.55 : 1,
      child: Padding(
        padding: const EdgeInsets.only(bottom: 10),
        child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
          SizedBox(
            width: 56,
            child: Padding(
              padding: const EdgeInsets.only(top: 12),
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Text(item.start.isEmpty ? '—' : item.start, style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w800)),
                if (item.end.isNotEmpty) Text(item.end, style: const TextStyle(fontSize: 12.5, color: Hub.mute, fontWeight: FontWeight.w500)),
              ]),
            ),
          ),
          Expanded(
            child: Container(
              padding: const EdgeInsets.fromLTRB(14, 12, 12, 12),
              decoration: BoxDecoration(
                color: bg,
                borderRadius: BorderRadius.circular(18),
                border: live ? Border.all(color: Hub.navy, width: 2) : null,
              ),
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Row(children: [
                  Expanded(child: Text(item.title, style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 15.5, height: 1.25))),
                  if (live)
                    Container(
                      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                      decoration: BoxDecoration(color: Hub.navy, borderRadius: BorderRadius.circular(9)),
                      child: const Text('Одоо', style: TextStyle(color: Colors.white, fontSize: 11.5, fontWeight: FontWeight.w800)),
                    ),
                ]),
                if (item.place.isNotEmpty || item.teacher.isNotEmpty)
                  Padding(
                    padding: const EdgeInsets.only(top: 2),
                    child: Text([item.place, item.teacher].where((s) => s.isNotEmpty).join(' · '), style: TextStyle(fontSize: 13.5, color: fg)),
                  ),
                const SizedBox(height: 6),
                Text('${kindLabel[item.kind] ?? item.kind}${item.code.isNotEmpty ? ' · ${item.code}' : ''}', style: TextStyle(fontSize: 12, fontWeight: FontWeight.w800, color: fg)),
              ]),
            ),
          ),
        ]),
      ),
    );
  }
}
