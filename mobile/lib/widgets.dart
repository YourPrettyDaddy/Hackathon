import 'dart:convert';
import 'dart:typed_data';

import 'package:flutter/material.dart';
import 'package:intl/intl.dart';

import 'theme.dart';

/// SQLite stores `YYYY-MM-DD HH:MM:SS` in UTC.
DateTime? parseUtc(String? s) {
  if (s == null || s.isEmpty) return null;
  return DateTime.tryParse('${s.replaceFirst(' ', 'T')}Z')?.toLocal();
}

String ago(String? s) {
  final t = parseUtc(s);
  if (t == null) return '';
  final d = DateTime.now().difference(t);
  if (d.inMinutes < 1) return 'дөнгөж сая';
  if (d.inMinutes < 60) return '${d.inMinutes} мин';
  if (d.inHours < 24) return '${d.inHours} цаг';
  if (d.inDays < 7) return '${d.inDays} өдөр';
  return DateFormat('yyyy.MM.dd').format(t);
}

String hm(String? s) {
  final t = parseUtc(s);
  return t == null ? '' : DateFormat('HH:mm').format(t);
}

/// `data:image/...;base64,` → bytes (posts and avatars are stored inline).
Uint8List? dataUrlBytes(String? s) {
  if (s == null || !s.startsWith('data:')) return null;
  final i = s.indexOf(',');
  if (i < 0) return null;
  try {
    return base64Decode(s.substring(i + 1));
  } catch (_) {
    return null;
  }
}

class Avatar extends StatelessWidget {
  const Avatar({super.key, required this.name, this.image, this.size = 40});
  final String name;
  final String? image;
  final double size;

  @override
  Widget build(BuildContext context) {
    final bytes = dataUrlBytes(image);
    final initials = name.trim().isEmpty
        ? '?'
        : name.trim().split(RegExp(r'[\s.]+')).where((p) => p.isNotEmpty).take(2).map((p) => p[0].toUpperCase()).join();
    return Container(
      width: size,
      height: size,
      decoration: BoxDecoration(color: Hub.accentSoft, shape: BoxShape.circle, image: bytes == null ? null : DecorationImage(image: MemoryImage(bytes), fit: BoxFit.cover)),
      alignment: Alignment.center,
      child: bytes == null ? Text(initials, style: TextStyle(color: Hub.accent, fontWeight: FontWeight.w700, fontSize: size * 0.36)) : null,
    );
  }
}

class Badge2 extends StatelessWidget {
  const Badge2(this.text, {super.key, this.fg = Hub.accent, this.bg = Hub.accentSoft});
  final String text;
  final Color fg, bg;
  @override
  Widget build(BuildContext context) => Container(
        padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
        decoration: BoxDecoration(color: bg, borderRadius: BorderRadius.circular(99)),
        child: Text(text, style: TextStyle(color: fg, fontSize: 12, fontWeight: FontWeight.w600)),
      );
}

/// Loading / error / empty states shared by every list screen.
class Status extends StatelessWidget {
  const Status({super.key, this.loading = false, this.error, this.empty, this.onRetry, this.icon = Icons.inbox_outlined});
  final bool loading;
  final String? error;
  final String? empty;
  final VoidCallback? onRetry;
  final IconData icon;

  @override
  Widget build(BuildContext context) {
    if (loading) return const Center(child: Padding(padding: EdgeInsets.all(32), child: CircularProgressIndicator()));
    final msg = error ?? empty ?? '';
    return Center(
      child: Padding(
        padding: const EdgeInsets.all(32),
        child: Column(mainAxisSize: MainAxisSize.min, children: [
          Icon(error != null ? Icons.cloud_off_outlined : icon, size: 40, color: Hub.muted),
          const SizedBox(height: 12),
          Text(msg, textAlign: TextAlign.center, style: const TextStyle(color: Hub.ink2)),
          if (error != null && onRetry != null) ...[
            const SizedBox(height: 12),
            OutlinedButton(onPressed: onRetry, child: const Text('Дахин оролдох')),
          ],
        ]),
      ),
    );
  }
}

void toast(BuildContext context, String msg, {bool error = false}) {
  ScaffoldMessenger.of(context)
    ..hideCurrentSnackBar()
    ..showSnackBar(SnackBar(content: Text(msg), backgroundColor: error ? Hub.danger : Hub.ink, behavior: SnackBarBehavior.floating));
}
