import 'dart:async';
import 'dart:ui' show ImageFilter;

import 'package:flutter/material.dart';
import 'package:flutter/services.dart' show SystemUiOverlayStyle;

import 'theme.dart';

/// Ulaanbaatar's sky over the student's day. The ground of every screen.
enum SkyPhase { dawn, day, dusk, night }

class Sky {
  const Sky._(this.phase, this.colors, this.stops, this.on, this.onSoft, this.label);
  final SkyPhase phase;
  final List<Color> colors;
  final List<double> stops;

  /// Text drawn straight on the sky (large titles, greetings).
  final Color on;
  final Color onSoft;
  final String label;

  bool get dark => phase == SkyPhase.dusk || phase == SkyPhase.night;

  /// Text placed low on the screen, where every sky but night turns light.
  Color get lowerOn => phase == SkyPhase.night ? Colors.white : Hub.ink;
  Color get lowerOnSoft => phase == SkyPhase.night ? const Color(0xFFC9D0FF) : Hub.ink2;

  LinearGradient get gradient => LinearGradient(begin: Alignment.topCenter, end: Alignment.bottomCenter, colors: colors, stops: stops);

  static const dawn = Sky._(
    SkyPhase.dawn,
    [Color(0xFF8E9CF2), Color(0xFFB7C1F8), Color(0xFFECCDF0), Color(0xFFF7F3FA)],
    [0, 0.32, 0.68, 1],
    Color(0xFF0E1440),
    Color(0xFF2A3270),
    'Өглөө',
  );
  static const day = Sky._(
    SkyPhase.day,
    [Color(0xFFA6BCFF), Color(0xFFDDE5FF), Color(0xFFF1F9D2), Color(0xFFFAFBF4)],
    [0, 0.34, 0.72, 1],
    Color(0xFF0E1440),
    Color(0xFF2A3270),
    'Өдөр',
  );
  static const dusk = Sky._(
    SkyPhase.dusk,
    [Color(0xFF1F2F96), Color(0xFF5B6CDC), Color(0xFFE79BDC), Color(0xFFFBE3F5)],
    [0, 0.3, 0.68, 1],
    Colors.white,
    Color(0xFFE2E6FF),
    'Орой',
  );
  static const night = Sky._(
    SkyPhase.night,
    [Color(0xFF0B1033), Color(0xFF16205E), Color(0xFF26338F), Color(0xFF3442A8)],
    [0, 0.38, 0.75, 1],
    Colors.white,
    Color(0xFFC9D0FF),
    'Шөнө',
  );
  static const all = [dawn, day, dusk, night];

  static Sky forHour(int h) {
    if (h >= 5 && h < 10) return dawn;
    if (h >= 10 && h < 16) return day;
    if (h >= 16 && h < 19) return dusk;
    return night;
  }

  static String greeting(SkyPhase p) => switch (p) {
        SkyPhase.dawn => 'Өглөөний мэнд',
        SkyPhase.day => 'Өдрийн мэнд',
        SkyPhase.dusk => 'Оройн мэнд',
        SkyPhase.night => 'Сайхан амраарай',
      };
}

/// The current sky. Follows the clock; a long-press on the Home greeting steps through the
/// phases (for showing the app on stage), and a second long-press cycle returns to the clock.
class SkyClock extends ValueNotifier<Sky> {
  SkyClock._() : super(Sky.forHour(DateTime.now().hour)) {
    // Screenshot builds: --dart-define=SKY=dawn|day|dusk|night pins the phase.
    const forced = String.fromEnvironment('SKY');
    final i = SkyPhase.values.indexWhere((p) => p.name == forced);
    if (i >= 0) {
      _manual = i;
      value = Sky.all[i];
    }
    _timer = Timer.periodic(const Duration(minutes: 1), (_) {
      if (_manual == null) value = Sky.forHour(DateTime.now().hour);
    });
  }
  static final SkyClock I = SkyClock._();
  // ignore: unused_field
  late final Timer _timer;
  int? _manual;

  /// Step dawn → day → dusk → night → back to the real clock.
  String cycle() {
    final next = (_manual ?? Sky.all.indexOf(value)) + 1;
    if (_manual != null && next >= Sky.all.length) {
      _manual = null;
      value = Sky.forHour(DateTime.now().hour);
      return 'Цагаа дагана';
    }
    _manual = next % Sky.all.length;
    value = Sky.all[_manual!];
    return value.label;
  }
}

/// Full-bleed sky behind a transparent scaffold.
class SkyScaffold extends StatelessWidget {
  const SkyScaffold({super.key, required this.body, this.appBar, this.floatingActionButton, this.bottomNavigationBar, this.extendBody = false, this.sheet = false});
  final Widget body;
  final PreferredSizeWidget? appBar;
  final Widget? floatingActionButton;
  final Widget? bottomNavigationBar;
  final bool extendBody;

  /// Put the body on a white sheet rising from the sky (list screens).
  final bool sheet;

  @override
  Widget build(BuildContext context) {
    return ValueListenableBuilder<Sky>(
      valueListenable: SkyClock.I,
      builder: (context, sky, _) => AnnotatedRegion<SystemUiOverlayStyle>(
        // Status bar follows the sky: light glyphs on dusk/night.
        value: sky.dark ? SystemUiOverlayStyle.light : SystemUiOverlayStyle.dark,
        child: AnimatedContainer(
        duration: const Duration(milliseconds: 900),
        curve: Curves.easeOutCubic,
        decoration: BoxDecoration(gradient: sky.gradient),
        child: Scaffold(
          backgroundColor: Colors.transparent,
          appBar: appBar,
          body: sheet
              ? Container(
                  margin: const EdgeInsets.only(top: 6),
                  clipBehavior: Clip.antiAlias,
                  decoration: BoxDecoration(color: Colors.white, borderRadius: const BorderRadius.vertical(top: Radius.circular(30)), boxShadow: SkyCard.shadow),
                  child: body,
                )
              : body,
          extendBody: extendBody,
          floatingActionButton: floatingActionButton,
          bottomNavigationBar: bottomNavigationBar,
        ),
      ),
      ),
    );
  }
}

/// App bar for pushed screens: transparent over the sky, title and back arrow in the sky's on-colour.
PreferredSizeWidget skyAppBar(BuildContext context, String title, {List<Widget>? actions, Widget? titleWidget}) {
  final sky = SkyClock.I.value;
  return AppBar(
    backgroundColor: Colors.transparent,
    foregroundColor: sky.on,
    title: titleWidget ?? Text(title, style: h2(19).copyWith(color: sky.on)),
    actions: actions,
  );
}

/// White card floating on the sky: soft navy shadow with a real offset.
class SkyCard extends StatelessWidget {
  const SkyCard({super.key, required this.child, this.padding = const EdgeInsets.all(16), this.onTap, this.radius = 24, this.color = Colors.white});
  final Widget child;
  final EdgeInsetsGeometry padding;
  final VoidCallback? onTap;
  final double radius;
  final Color color;

  static List<BoxShadow> shadow = const [
    BoxShadow(color: Color(0x1A0E1440), offset: Offset(0, 10), blurRadius: 30, spreadRadius: -8),
    BoxShadow(color: Color(0x0D0E1440), offset: Offset(0, 1), blurRadius: 3),
  ];

  @override
  Widget build(BuildContext context) {
    return DecoratedBox(
      decoration: BoxDecoration(color: color, borderRadius: BorderRadius.circular(radius), boxShadow: shadow),
      child: Material(
        type: MaterialType.transparency,
        child: InkWell(
          borderRadius: BorderRadius.circular(radius),
          onTap: onTap,
          child: Padding(padding: padding, child: child),
        ),
      ),
    );
  }
}

/// The top ply: frosted material (tab bar, composer bars). Only this layer blurs.
class Frosted extends StatelessWidget {
  const Frosted({super.key, required this.child, this.radius = 0, this.opacity = 0.78});
  final Widget child;
  final double radius;
  final double opacity;
  @override
  Widget build(BuildContext context) => ClipRRect(
        borderRadius: BorderRadius.circular(radius),
        child: BackdropFilter(
          filter: ImageFilter.blur(sigmaX: 24, sigmaY: 24),
          child: ColoredBox(color: Colors.white.withValues(alpha: opacity), child: child),
        ),
      );
}

/// Round translucent icon button that sits directly on the sky.
class SkyIconButton extends StatelessWidget {
  const SkyIconButton({super.key, required this.icon, required this.tooltip, required this.onTap, required this.sky, this.dot = false});
  final IconData icon;
  final String tooltip;
  final VoidCallback? onTap;
  final Sky sky;
  final bool dot;
  @override
  Widget build(BuildContext context) => ValueListenableBuilder<Sky>(valueListenable: SkyClock.I, builder: (context, sky, _) => _build(sky));

  Widget _build(Sky sky) => Tooltip(
        message: tooltip,
        child: Material(
          color: Colors.white.withValues(alpha: sky.dark ? 0.16 : 0.55),
          shape: const CircleBorder(),
          child: InkWell(
            customBorder: const CircleBorder(),
            onTap: onTap,
            child: SizedBox(
              width: 46,
              height: 46,
              child: Stack(alignment: Alignment.center, children: [
                Icon(icon, color: sky.on, size: 24),
                if (dot)
                  Positioned(
                    top: 10,
                    right: 11,
                    child: Container(width: 9, height: 9, decoration: BoxDecoration(color: Hub.red, shape: BoxShape.circle, border: Border.all(color: Colors.white, width: 1.5))),
                  ),
              ]),
            ),
          ),
        ),
      );
}

/// Large screen title + optional subtitle straight on the sky, with trailing sky buttons.
class SkyHeader extends StatelessWidget {
  const SkyHeader({super.key, required this.title, this.subtitle, this.actions = const [], this.leading, this.onLongPress});
  final String title;
  final String? subtitle;
  final List<Widget> actions;
  final Widget? leading;
  final VoidCallback? onLongPress;
  @override
  Widget build(BuildContext context) => ValueListenableBuilder<Sky>(
        valueListenable: SkyClock.I,
        builder: (context, sky, _) => Padding(
          padding: const EdgeInsets.fromLTRB(20, 10, 16, 12),
          child: Row(children: [
            if (leading != null) ...[leading!, const SizedBox(width: 12)],
            Expanded(
              child: GestureDetector(
                onLongPress: onLongPress,
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, mainAxisSize: MainAxisSize.min, children: [
                  Text(title, maxLines: 1, overflow: TextOverflow.ellipsis, style: h1(32).copyWith(color: sky.on, letterSpacing: -1.1, height: 1.1)),
                  if (subtitle != null) Text(subtitle!, style: TextStyle(color: sky.onSoft, fontSize: 14, fontWeight: FontWeight.w600)),
                ]),
              ),
            ),
            for (final a in actions) Padding(padding: const EdgeInsets.only(left: 8), child: a),
          ]),
        ),
      );
}

/// A course's ribbon chip: its code on its own colour.
class RibbonChip extends StatelessWidget {
  const RibbonChip({super.key, required this.keyName, this.text});
  final String keyName;
  final String? text;
  @override
  Widget build(BuildContext context) {
    final (bg, fg) = ribbonFor(keyName);
    return Container(
      constraints: const BoxConstraints(maxWidth: 150),
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
      decoration: BoxDecoration(color: bg, borderRadius: BorderRadius.circular(10)),
      child: Text(text ?? keyName, maxLines: 1, overflow: TextOverflow.ellipsis, style: TextStyle(color: fg, fontWeight: FontWeight.w800, fontSize: 12.5)),
    );
  }
}

/// One fixed ribbon colour per course (same key → same colour everywhere).
const _ribbons = [
  (Hub.lav, Color(0xFF1E2C8A)),
  (Hub.pink, Color(0xFF8A1475)),
  (Hub.mint, Color(0xFF145C46)),
  (Hub.lime, Color(0xFF3F5A00)),
  (Color(0xFFFFD39A), Color(0xFF7A4100)),
  (Color(0xFFB9E3FF), Color(0xFF0B4F7A)),
];

/// Background and ink colour for a course, keyed by its code (or title when there is no code).
(Color, Color) ribbonFor(String key) {
  final k = key.trim().toUpperCase().split(RegExp(r'\s')).first;
  if (k.isEmpty) return _ribbons.first;
  return _ribbons[k.runes.fold<int>(7, (a, c) => (a * 31 + c) & 0x7fffffff) % _ribbons.length];
}

/// Course key from an event title like "MAT115 явцын шалгалт 2 (…)" or a class code.
String courseKey(String code, String title) {
  if (code.trim().isNotEmpty) return code;
  final m = RegExp(r'^[A-Z]{2,4}\d{3}').firstMatch(title.trim().toUpperCase());
  return m?.group(0) ?? title;
}
