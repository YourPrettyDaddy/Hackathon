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

String initials(String name) {
  final parts = name.trim().split(RegExp(r'[\s.]+')).where((p) => p.isNotEmpty).toList();
  if (parts.isEmpty) return '?';
  return parts.take(2).map((p) => p.characters.first.toUpperCase()).join();
}

/// Photo, or white initials on the name's gradient.
class Avatar extends StatelessWidget {
  const Avatar({super.key, required this.name, this.image, this.size = 40, this.icon});
  final String name;
  final String? image;
  final double size;
  final IconData? icon;

  @override
  Widget build(BuildContext context) {
    final bytes = dataUrlBytes(image);
    final g = Hub.gradientFor(name);
    return Container(
      width: size,
      height: size,
      decoration: BoxDecoration(
        shape: BoxShape.circle,
        gradient: bytes == null ? LinearGradient(begin: Alignment.topLeft, end: Alignment.bottomRight, colors: g) : null,
        image: bytes == null ? null : DecorationImage(image: MemoryImage(bytes), fit: BoxFit.cover),
      ),
      alignment: Alignment.center,
      child: bytes != null
          ? null
          : icon != null
              ? Icon(icon, color: Hub.accent, size: size * 0.42)
              : Text(name.trim().isEmpty ? "?" : name.trim().characters.first.toUpperCase(), style: TextStyle(color: Hub.accent, fontWeight: FontWeight.w600, fontSize: size * 0.4)),
    );
  }
}

/// Avatar inside the conic story ring (sun → pink → periwinkle → navy).
class StoryRing extends StatelessWidget {
  const StoryRing({super.key, required this.child, this.seen = false, this.size = 66});
  final Widget child;
  final bool seen;
  final double size;
  @override
  Widget build(BuildContext context) => Container(
        width: size,
        height: size,
        padding: const EdgeInsets.all(3),
        decoration: BoxDecoration(shape: BoxShape.circle, gradient: seen ? null : Hub.storyRing, color: seen ? Hub.line : null),
        child: Container(
          padding: const EdgeInsets.all(2.5),
          decoration: const BoxDecoration(shape: BoxShape.circle, color: Colors.white),
          child: child,
        ),
      );
}

/// Small rounded label (`.pill` with p-l / p-p / p-g / p-y / p-b / p-d colours).
class Pill extends StatelessWidget {
  const Pill(this.text, {super.key, this.fg = Hub.lavD, this.bg = Hub.lavS, this.icon});
  final String text;
  final Color fg, bg;
  final IconData? icon;

  const Pill.lav(this.text, {super.key, this.icon}) : fg = Hub.lavD, bg = Hub.lavS;
  const Pill.pink(this.text, {super.key, this.icon}) : fg = Hub.pinkD, bg = Hub.pinkS;
  const Pill.lime(this.text, {super.key, this.icon}) : fg = Hub.limeD, bg = Hub.limeS;
  const Pill.sun(this.text, {super.key, this.icon}) : fg = Hub.sunD, bg = Hub.sun;
  const Pill.mint(this.text, {super.key, this.icon}) : fg = Hub.mintD, bg = Hub.mintS;
  const Pill.dark(this.text, {super.key, this.icon}) : fg = Colors.white, bg = Hub.dark;

  @override
  Widget build(BuildContext context) => Container(
        height: 26,
        padding: const EdgeInsets.symmetric(horizontal: 10),
        decoration: BoxDecoration(color: bg, borderRadius: BorderRadius.circular(13)),
        child: Row(mainAxisSize: MainAxisSize.min, children: [
          if (icon != null) ...[Icon(icon, size: 14, color: fg), const SizedBox(width: 4)],
          Text(text, style: TextStyle(color: fg, fontSize: 12.5, fontWeight: FontWeight.w600)),
        ]),
      );
}

/// Soft grey pill button (post actions, composer buttons).
class SoftButton extends StatelessWidget {
  const SoftButton({super.key, required this.label, this.icon, this.onTap, this.onLongPress, this.active = false, this.white = false});
  final String label;
  final IconData? icon;
  final VoidCallback? onTap, onLongPress;
  final bool active, white;

  @override
  Widget build(BuildContext context) {
    final fg = active ? Hub.pinkD : Hub.ink;
    return Material(
      color: active ? Hub.pinkS : (white ? Colors.white : Hub.soft),
      borderRadius: BorderRadius.circular(18),
      child: InkWell(
        borderRadius: BorderRadius.circular(18),
        onTap: onTap,
        onLongPress: onLongPress,
        child: Container(
          height: 38,
          padding: EdgeInsets.symmetric(horizontal: label.isEmpty ? 11 : 13),
          child: Row(mainAxisSize: MainAxisSize.min, children: [
            if (icon != null) Icon(icon, size: 19, color: fg),
            if (icon != null && label.isNotEmpty) const SizedBox(width: 6),
            if (label.isNotEmpty) Text(label, style: TextStyle(fontSize: 13.5, fontWeight: FontWeight.w600, color: fg)),
          ]),
        ),
      ),
    );
  }
}

/// Round grey icon button used in screen headers.
class RoundIcon extends StatelessWidget {
  const RoundIcon({super.key, required this.icon, required this.onTap, required this.tooltip, this.dot = false});
  final IconData icon;
  final VoidCallback onTap;
  final String tooltip;
  final bool dot;
  @override
  Widget build(BuildContext context) => Tooltip(
        message: tooltip,
        child: Material(
          color: Hub.soft,
          shape: const CircleBorder(),
          child: InkWell(
            customBorder: const CircleBorder(),
            onTap: onTap,
            child: SizedBox(
              width: 44,
              height: 44,
              child: Stack(alignment: Alignment.center, children: [
                Icon(icon, size: 22, color: Hub.ink),
                if (dot)
                  Positioned(
                    top: 9,
                    right: 10,
                    child: Container(width: 8, height: 8, decoration: BoxDecoration(color: Hub.red, shape: BoxShape.circle, border: Border.all(color: Colors.white, width: 1.5))),
                  ),
              ]),
            ),
          ),
        ),
      );
}

/// Two-option pill switch (`.seg`): the active side is periwinkle.
class Seg extends StatelessWidget {
  const Seg({super.key, required this.labels, required this.index, required this.onChanged});
  final List<String> labels;
  final int index;
  final ValueChanged<int> onChanged;
  @override
  Widget build(BuildContext context) => Container(
        padding: const EdgeInsets.all(4),
        decoration: BoxDecoration(color: Hub.soft, borderRadius: BorderRadius.circular(24)),
        child: Row(children: [
          for (var i = 0; i < labels.length; i++)
            Expanded(
              child: Semantics(
                selected: i == index,
                button: true,
                child: GestureDetector(
                  onTap: () => onChanged(i),
                  child: AnimatedContainer(
                    duration: const Duration(milliseconds: 180),
                    height: 40,
                    alignment: Alignment.center,
                    decoration: BoxDecoration(color: i == index ? Hub.lav : Colors.transparent, borderRadius: BorderRadius.circular(20)),
                    child: Text(labels[i], style: TextStyle(fontSize: 14, fontWeight: FontWeight.w600, color: i == index ? Hub.ink : Hub.ink2)),
                  ),
                ),
              ),
            ),
        ]),
      );
}

/// Screen header row: big title (+ optional subtitle) and trailing actions.
class ScreenHead extends StatelessWidget {
  const ScreenHead({super.key, required this.title, this.leading, this.subtitle, this.actions = const []});
  final Widget title;
  final Widget? leading;
  final String? subtitle;
  final List<Widget> actions;
  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.fromLTRB(20, 8, 16, 12),
        child: Row(children: [
          if (leading != null) ...[leading!, const SizedBox(width: 12)],
          Expanded(
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, mainAxisSize: MainAxisSize.min, children: [
              title,
              if (subtitle != null) Text(subtitle!, style: const TextStyle(color: Hub.mute, fontSize: 13.5, fontWeight: FontWeight.w500)),
            ]),
          ),
          for (final a in actions) Padding(padding: const EdgeInsets.only(left: 8), child: a),
        ]),
      );
}

/// Loading / error / empty states shared by every list screen.
class Status extends StatelessWidget {
  const Status({super.key, this.loading = false, this.error, this.empty, this.onRetry, this.icon = Icons.inbox_outlined, this.actionLabel, this.onAction});
  final bool loading;
  final String? error;
  final String? empty;
  final VoidCallback? onRetry;
  final IconData icon;

  /// Primary next step for an empty state (e.g. "Чат эхлүүлэх").
  final String? actionLabel;
  final VoidCallback? onAction;

  @override
  Widget build(BuildContext context) {
    if (loading) return const Center(child: Padding(padding: EdgeInsets.all(32), child: CircularProgressIndicator()));
    final msg = error ?? empty ?? '';
    return Center(
      child: Padding(
        padding: const EdgeInsets.all(32),
        child: Column(mainAxisSize: MainAxisSize.min, children: [
          Container(
            width: 64,
            height: 64,
            decoration: const BoxDecoration(color: Hub.lavS, shape: BoxShape.circle),
            child: Icon(error != null ? Icons.cloud_off_outlined : icon, size: 30, color: Hub.navy),
          ),
          const SizedBox(height: 14),
          Text(msg, textAlign: TextAlign.center, style: const TextStyle(color: Hub.ink2, fontSize: 14.5)),
          if (error != null && onRetry != null) ...[
            const SizedBox(height: 14),
            OutlinedButton(onPressed: onRetry, child: const Text('Дахин оролдох')),
          ],
          if (error == null && actionLabel != null && onAction != null) ...[
            const SizedBox(height: 16),
            FilledButton(onPressed: onAction, style: FilledButton.styleFrom(minimumSize: const Size(180, 48)), child: Text(actionLabel!)),
          ],
        ]),
      ),
    );
  }
}

void toast(BuildContext context, String msg, {bool error = false}) {
  ScaffoldMessenger.of(context)
    ..hideCurrentSnackBar()
    ..showSnackBar(SnackBar(content: Text(msg), backgroundColor: error ? Hub.danger : Hub.dark));
}
