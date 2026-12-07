// Interaction polish borrowed from the Timely worker app's patterns (rebuilt for UFE Hub):
// press-scale buttons that collapse into a loader, shimmer skeletons, haptics, and a springy
// "island" popover over a blurred scrim.
import 'dart:ui' show ImageFilter;

import 'package:flutter/material.dart';
import 'package:flutter/physics.dart';
import 'package:flutter/services.dart';
import 'package:shimmer/shimmer.dart';

import 'theme.dart';

/// Light haptic taps (iOS feels these; no-ops elsewhere).
class Haptic {
  static void tap() => HapticFeedback.selectionClick();
  static void light() => HapticFeedback.lightImpact();
  static void success() => HapticFeedback.mediumImpact();
}

/// Shrinks a child to 0.97 while pressed (140 ms), like the worker app's press scale.
class PressScale extends StatefulWidget {
  const PressScale({super.key, required this.child, this.onTap, this.scale = 0.97});
  final Widget child;
  final VoidCallback? onTap;
  final double scale;
  @override
  State<PressScale> createState() => _PressScaleState();
}

class _PressScaleState extends State<PressScale> {
  bool _down = false;
  @override
  Widget build(BuildContext context) => GestureDetector(
        behavior: HitTestBehavior.opaque,
        onTapDown: widget.onTap == null ? null : (_) => setState(() => _down = true),
        onTapCancel: () => setState(() => _down = false),
        onTapUp: (_) => setState(() => _down = false),
        onTap: widget.onTap == null
            ? null
            : () {
                Haptic.tap();
                widget.onTap!();
              },
        child: AnimatedScale(scale: _down ? widget.scale : 1, duration: const Duration(milliseconds: 140), curve: Curves.easeOut, child: widget.child),
      );
}

/// Primary pill button. While [loading], the pill collapses into a circle around a spinner
/// instead of putting a spinner beside the label.
class PrimaryButton extends StatelessWidget {
  const PrimaryButton({super.key, required this.label, required this.onPressed, this.loading = false, this.icon, this.height = 48, this.expand = true});
  final String label;
  final VoidCallback? onPressed;
  final bool loading;
  final IconData? icon;
  final double height;
  final bool expand;

  @override
  Widget build(BuildContext context) {
    final enabled = onPressed != null && !loading;
    return LayoutBuilder(builder: (context, c) {
      final full = expand && c.maxWidth.isFinite ? c.maxWidth : null;
      return Center(
        child: PressScale(
          onTap: enabled ? onPressed : null,
          child: AnimatedContainer(
            duration: const Duration(milliseconds: 260),
            curve: Curves.easeOutCubic,
            height: height,
            width: loading ? height : full,
            padding: EdgeInsets.symmetric(horizontal: loading ? 0 : 22),
            decoration: BoxDecoration(
              color: onPressed == null && !loading ? const Color(0xFFB9B4F0) : Hub.accent,
              borderRadius: BorderRadius.circular(height / 2),
            ),
            alignment: Alignment.center,
            child: AnimatedSwitcher(
              duration: const Duration(milliseconds: 180),
              child: loading
                  ? const SizedBox(key: ValueKey('l'), width: 22, height: 22, child: CircularProgressIndicator(strokeWidth: 2.4, color: Colors.white, strokeCap: StrokeCap.round))
                  : Row(key: const ValueKey('t'), mainAxisSize: MainAxisSize.min, children: [
                      if (icon != null) ...[Icon(icon, size: 18, color: Colors.white), const SizedBox(width: 8)],
                      Flexible(child: Text(label, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(color: Colors.white, fontSize: 15, fontWeight: FontWeight.w600))),
                    ]),
            ),
          ),
        ),
      );
    });
  }
}

/// Shimmering grey blocks while content loads.
class Skeleton extends StatelessWidget {
  const Skeleton({super.key, required this.child});
  final Widget child;
  @override
  Widget build(BuildContext context) => Shimmer.fromColors(baseColor: const Color(0xFFE9EBF2), highlightColor: const Color(0xFFF7F8FB), child: child);

  static Widget box({double? width, double height = 14, double radius = 8}) =>
      Container(width: width, height: height, decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(radius)));

  /// A post-card shaped placeholder.
  static Widget card() => Skeleton(
        child: Container(
          margin: const EdgeInsets.only(bottom: 12),
          padding: const EdgeInsets.all(16),
          decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(16)),
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Row(children: [
              Container(width: 44, height: 44, decoration: const BoxDecoration(color: Colors.white, shape: BoxShape.circle)),
              const SizedBox(width: 12),
              Column(crossAxisAlignment: CrossAxisAlignment.start, children: [box(width: 120), const SizedBox(height: 6), box(width: 80, height: 10)]),
            ]),
            const SizedBox(height: 14),
            box(),
            const SizedBox(height: 8),
            box(width: 200),
          ]),
        ),
      );
}

/// The worker app's spring (stiffness 170, damping 19.6): a little overshoot, then settle.
class _Spring extends Curve {
  const _Spring();
  static final _sim = SpringSimulation(const SpringDescription(mass: 1, stiffness: 170, damping: 19.6), 0, 1, 5);
  @override
  double transformInternal(double t) => _sim.x(t * 0.9);
}

/// Opens a white "island" at the top of the screen over a blurred, dimmed scrim. The island
/// springs open from a small pill, and its content fades in from a blur.
Future<T?> showIsland<T>(BuildContext context, {required Widget Function(BuildContext) builder}) {
  Haptic.light();
  return Navigator.of(context).push<T>(PageRouteBuilder<T>(
    opaque: false,
    barrierDismissible: true,
    barrierColor: Colors.transparent,
    transitionDuration: const Duration(milliseconds: 520),
    reverseTransitionDuration: const Duration(milliseconds: 220),
    pageBuilder: (context, a, _) => _IslandPage(animation: a, builder: builder),
  ));
}

class _IslandPage extends StatelessWidget {
  const _IslandPage({required this.animation, required this.builder});
  final Animation<double> animation;
  final Widget Function(BuildContext) builder;

  @override
  Widget build(BuildContext context) {
    final top = MediaQuery.of(context).padding.top;
    return AnimatedBuilder(
      animation: animation,
      builder: (context, _) {
        final reverse = animation.status == AnimationStatus.reverse;
        final t = reverse ? Curves.easeIn.transform(animation.value) : const _Spring().transform(animation.value);
        final fade = animation.value.clamp(0.0, 1.0);
        return Stack(children: [
          // Scrim: blur + dim; tap to close.
          Positioned.fill(
            child: GestureDetector(
              onTap: () => Navigator.of(context).maybePop(),
              child: BackdropFilter(
                filter: ImageFilter.blur(sigmaX: 16 * fade, sigmaY: 16 * fade),
                child: ColoredBox(color: Colors.black.withValues(alpha: 0.18 * fade)),
              ),
            ),
          ),
          Positioned(
            left: 12,
            right: 12,
            top: top + 6,
            child: Transform.scale(
              alignment: Alignment.topCenter,
              scaleX: 0.36 + 0.64 * t,
              scaleY: 0.2 + 0.8 * t,
              child: Material(
                color: Colors.white,
                elevation: 10,
                shadowColor: Colors.black.withValues(alpha: 0.2),
                shape: RoundedSuperellipseBorder(borderRadius: BorderRadius.circular(32)),
                clipBehavior: Clip.antiAlias,
                child: ImageFiltered(
                  imageFilter: ImageFilter.blur(sigmaX: 10 * (1 - fade), sigmaY: 10 * (1 - fade)),
                  child: Opacity(opacity: Curves.easeOut.transform(fade), child: builder(context)),
                ),
              ),
            ),
          ),
        ]);
      },
    );
  }
}
