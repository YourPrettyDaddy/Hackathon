import 'package:intl/intl.dart';

import 'sky.dart';

/// One thing on the student's day: a weekly class occurrence or a dated event.
class DayItem {
  DayItem({required this.date, required this.title, required this.start, required this.end, required this.kind, this.place = '', this.teacher = '', this.code = ''});
  final DateTime date;
  final String title, start, end, kind, place, teacher, code;

  String get key => courseKey(code, title);

  /// True when the item has a real course code (so a ribbon chip says something the title doesn't).
  bool get hasCode => key != title;
  bool get isExam => kind == 'exam';

  DateTime at(String hhmm) {
    final p = hhmm.split(':');
    if (p.length != 2) return date;
    return DateTime(date.year, date.month, date.day, int.tryParse(p[0]) ?? 0, int.tryParse(p[1]) ?? 0);
  }

  DateTime get startsAt => at(start.isEmpty ? '00:00' : start);
  DateTime get endsAt => at(end.isEmpty ? (start.isEmpty ? '23:59' : start) : end);
}

final isoDate = DateFormat('yyyy-MM-dd');
DateTime dayOnly(DateTime d) => DateTime(d.year, d.month, d.day);

const weekdayShort = ['Да', 'Мя', 'Лх', 'Пү', 'Ба', 'Бя', 'Ня'];
const weekdayLong = ['Даваа', 'Мягмар', 'Лхагва', 'Пүрэв', 'Баасан', 'Бямба', 'Ням'];
const kindLabel = {'exam': 'Шалгалт', 'deadline': 'Эцсийн хугацаа', 'event': 'Үйл явдал', 'lecture': 'Лекц', 'seminar': 'Семинар', 'lab': 'Лаборатори'};

/// The student's schedule from /api/calendar.
class Schedule {
  Schedule(this.classes, this.events);
  Schedule.empty() : classes = const [], events = const [];
  final List<Map<String, dynamic>> classes, events;

  factory Schedule.fromJson(Map<String, dynamic> r) =>
      Schedule((r['classes'] as List).cast<Map<String, dynamic>>(), (r['events'] as List).cast<Map<String, dynamic>>());

  List<DayItem> on(DateTime d) {
    final day = dayOnly(d);
    final iso = isoDate.format(day);
    final out = <DayItem>[];
    for (final c in classes) {
      if (c['weekday'] != day.weekday) continue;
      final from = c['valid_from'] as String?, to = c['valid_to'] as String?;
      if (from != null && iso.compareTo(from) < 0) continue;
      if (to != null && iso.compareTo(to) > 0) continue;
      out.add(DayItem(
        date: day,
        title: c['title'] ?? '',
        start: c['start_time'] ?? '',
        end: c['end_time'] ?? '',
        kind: c['kind'] ?? 'lecture',
        place: c['room'] ?? '',
        teacher: c['teacher'] ?? '',
        code: c['code'] ?? '',
      ));
    }
    for (final e in events.where((e) => e['date'] == iso)) {
      out.add(DayItem(date: day, title: e['title'] ?? '', start: e['start_time'] ?? '', end: e['end_time'] ?? '', kind: e['kind'] ?? 'event', place: e['location'] ?? ''));
    }
    out.sort((a, b) => a.start.compareTo(b.start));
    return out;
  }

  /// The class or event happening now or next, looking up to two weeks ahead.
  DayItem? next(DateTime now) {
    for (var i = 0; i < 14; i++) {
      final d = dayOnly(now).add(Duration(days: i));
      for (final it in on(d)) {
        if (it.endsAt.isAfter(now)) return it;
      }
    }
    return null;
  }

  /// Exams from today on, soonest first.
  List<DayItem> upcomingExams(DateTime now) {
    final today = isoDate.format(dayOnly(now));
    final list = events.where((e) => e['kind'] == 'exam' && (e['date'] as String).compareTo(today) >= 0).toList()
      ..sort((a, b) => '${a['date']}${a['start_time']}'.compareTo('${b['date']}${b['start_time']}'));
    return list
        .map((e) => DayItem(date: DateTime.parse(e['date']), title: e['title'] ?? '', start: e['start_time'] ?? '', end: e['end_time'] ?? '', kind: 'exam', place: e['location'] ?? ''))
        .toList();
  }
}

/// "25 мин дараа", "2 цаг 10 мин дараа", "Маргааш 09:20", "Одоо явагдаж байна".
String untilText(DayItem it, DateTime now) {
  if (!it.startsAt.isAfter(now) && it.endsAt.isAfter(now)) return 'Одоо явагдаж байна';
  final d = it.startsAt.difference(now);
  final days = dayOnly(it.date).difference(dayOnly(now)).inDays;
  if (days == 0) {
    if (d.inMinutes < 60) return '${d.inMinutes} мин дараа';
    final m = d.inMinutes % 60;
    return '${d.inHours} цаг${m > 0 ? ' $m мин' : ''} дараа';
  }
  if (days == 1) return 'Маргааш';
  return '${weekdayLong[it.date.weekday - 1]}, ${it.date.month}/${it.date.day}';
}

/// "8 хоног", "Маргааш", "Өнөөдөр".
String daysLeft(DateTime date, DateTime now) {
  final n = dayOnly(date).difference(dayOnly(now)).inDays;
  if (n <= 0) return 'Өнөөдөр';
  if (n == 1) return 'Маргааш';
  return '$n хоногийн дараа';
}
