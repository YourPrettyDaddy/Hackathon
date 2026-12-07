// Shared page primitives in the live web's style (flat grey page, white bordered cards).
// The names are kept from the earlier "sky" pass so every screen picked up the new look at once.
import 'package:flutter/material.dart';
import 'package:flutter/services.dart' show SystemUiOverlayStyle;

import 'theme.dart';

/// Colours for text drawn straight on the page (always the light grey page now).
class Sky {
  const Sky();
  Color get on => Hub.ink;
  Color get onSoft => Hub.mute;
  Color get lowerOn => Hub.ink;
  Color get lowerOnSoft => Hub.ink2;
  bool get dark => false;
}

/// Kept as a notifier so existing listeners keep working; it no longer changes.
class SkyClock extends ValueNotifier<Sky> {
  SkyClock._() : super(const Sky());
  static final SkyClock I = SkyClock._();
}

/// Grey page scaffold. `sheet` is accepted for compatibility (the page itself is the sheet now).
class SkyScaffold extends StatelessWidget {
  const SkyScaffold({super.key, required this.body, this.appBar, this.floatingActionButton, this.bottomNavigationBar, this.extendBody = false, this.sheet = false});
  final Widget body;
  final PreferredSizeWidget? appBar;
  final Widget? floatingActionButton;
  final Widget? bottomNavigationBar;
  final bool extendBody;
  final bool sheet;

  @override
  Widget build(BuildContext context) => AnnotatedRegion<SystemUiOverlayStyle>(
        value: SystemUiOverlayStyle.dark,
        child: Scaffold(
          backgroundColor: Hub.bg,
          appBar: appBar,
          body: body,
          extendBody: extendBody,
          floatingActionButton: floatingActionButton,
          bottomNavigationBar: bottomNavigationBar,
        ),
      );
}

/// White app bar with a hairline, like the web's top bar.
PreferredSizeWidget skyAppBar(BuildContext context, String title, {List<Widget>? actions, Widget? titleWidget}) => AppBar(
      title: titleWidget ?? Text(title),
      actions: actions,
    );

/// The web's card: white, 16px radius, 1px #e8eaf1 border, no shadow.
class SkyCard extends StatelessWidget {
  const SkyCard({super.key, required this.child, this.padding = const EdgeInsets.all(16), this.onTap, this.radius = 16, this.color = Colors.white});
  final Widget child;
  final EdgeInsetsGeometry padding;
  final VoidCallback? onTap;
  final double radius;
  final Color color;

  static const List<BoxShadow> shadow = [];

  @override
  Widget build(BuildContext context) => Material(
        color: color,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(radius), side: const BorderSide(color: Hub.line)),
        clipBehavior: Clip.antiAlias,
        child: InkWell(onTap: onTap, child: Padding(padding: padding, child: child)),
      );
}

/// Bottom bars / input docks: plain white with a top hairline (the web has no glass).
class Frosted extends StatelessWidget {
  const Frosted({super.key, required this.child, this.radius = 0, this.opacity = 1});
  final Widget child;
  final double radius;
  final double opacity;
  @override
  Widget build(BuildContext context) => ClipRRect(borderRadius: BorderRadius.circular(radius), child: ColoredBox(color: Colors.white, child: child));
}

/// Round icon button (web .icon-btn).
class SkyIconButton extends StatelessWidget {
  const SkyIconButton({super.key, required this.icon, required this.tooltip, required this.onTap, this.sky, this.dot = false});
  final IconData icon;
  final String tooltip;
  final VoidCallback? onTap;
  final Sky? sky;
  final bool dot;
  @override
  Widget build(BuildContext context) => Tooltip(
        message: tooltip,
        child: Material(
          color: Colors.white,
          shape: const CircleBorder(side: BorderSide(color: Hub.line)),
          child: InkWell(
            customBorder: const CircleBorder(),
            onTap: onTap,
            child: SizedBox(
              width: 40,
              height: 40,
              child: Stack(alignment: Alignment.center, children: [
                Icon(icon, color: Hub.ink2, size: 20),
                if (dot)
                  Positioned(
                    top: 8,
                    right: 9,
                    child: Container(width: 8, height: 8, decoration: BoxDecoration(color: Hub.danger, shape: BoxShape.circle, border: Border.all(color: Colors.white, width: 1.5))),
                  ),
              ]),
            ),
          ),
        ),
      );
}

/// Page heading (web .page-head): title, optional muted line, trailing actions.
class SkyHeader extends StatelessWidget {
  const SkyHeader({super.key, required this.title, this.subtitle, this.actions = const [], this.leading, this.onLongPress});
  final String title;
  final String? subtitle;
  final List<Widget> actions;
  final Widget? leading;
  final VoidCallback? onLongPress;
  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.fromLTRB(16, 16, 16, 12),
        child: Row(children: [
          if (leading != null) ...[leading!, const SizedBox(width: 12)],
          Expanded(
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, mainAxisSize: MainAxisSize.min, children: [
              Text(title, maxLines: 1, overflow: TextOverflow.ellipsis, style: h1(24)),
              if (subtitle != null) Padding(padding: const EdgeInsets.only(top: 2), child: Text(subtitle!, style: const TextStyle(color: Hub.mute, fontSize: 13.5))),
            ]),
          ),
          for (final a in actions) Padding(padding: const EdgeInsets.only(left: 8), child: a),
        ]),
      );
}

/// A course's chip: its code on the web's soft category tints.
class RibbonChip extends StatelessWidget {
  const RibbonChip({super.key, required this.keyName, this.text});
  final String keyName;
  final String? text;
  @override
  Widget build(BuildContext context) {
    final (bg, fg) = ribbonFor(keyName);
    return Container(
      constraints: const BoxConstraints(maxWidth: 150),
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
      decoration: BoxDecoration(color: bg, borderRadius: BorderRadius.circular(8)),
      child: Text(text ?? keyName, maxLines: 1, overflow: TextOverflow.ellipsis, style: TextStyle(color: fg, fontWeight: FontWeight.w600, fontSize: 12)),
    );
  }
}

const _ribbons = [
  (Hub.accentSoft, Hub.accent),
  (Hub.sky, Hub.blue),
  (Hub.mint2, Hub.green),
  (Hub.peach, Hub.amber),
  (Hub.rose, Hub.roseInk),
];

/// One fixed tint per course (same key → same colour everywhere).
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
