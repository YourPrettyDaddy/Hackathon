import 'package:flutter/material.dart';
import 'package:google_fonts/google_fonts.dart';

/// The live web's look (app/theme.css): cool grey page, flat white cards with a hairline
/// border, the team's indigo, and soft category tints. Inter throughout.
class Hub {
  // Web tokens.
  static const bg = Color(0xFFF5F6FA);
  static const surface = Colors.white;
  static const surface2 = Color(0xFFF6F6FB);
  static const ink = Color(0xFF20253B);
  static const ink2 = Color(0xFF4B5368);
  static const mute = Color(0xFF697085);
  static const line = Color(0xFFE8EAF1);
  static const lineStrong = Color(0xFFD6D8E2);
  static const accent = Color(0xFF5146CF);
  static const accentHover = Color(0xFF3930AC);
  static const accentSoft = Color(0xFFEEECFF);
  static const night = Color(0xFF24234B); // the hero card
  static const danger = Color(0xFFD13A40), dangerSoft = Color(0xFFFDECEC);
  static const success = Color(0xFF18834A), successSoft = Color(0xFFE4F6EC);
  static const green = Color(0xFF1F7A63), mint2 = Color(0xFFE5F5EE);
  static const amber = Color(0xFF96591B), peach = Color(0xFFFFF0DD);
  static const blue = Color(0xFF3C66B8), sky = Color(0xFFEAF1FF);
  static const roseInk = Color(0xFFA94455), rose = Color(0xFFFBEAF0);
  static const red = Color(0xFFFF3040);

  // Names the screens use, mapped onto the web palette.
  static const soft = surface2;
  static const dark = night;
  static const navy = accent;
  static const navy2 = accentHover;
  static const lav = Color(0xFFDCD8FB), lav2 = Color(0xFF8F8AF0), lavS = accentSoft, lavD = accentHover;
  static const pink = Color(0xFFF6D3E0), pinkS = rose, pinkD = roseInk;
  static const mint = Color(0xFFCDEEDF), mintS = mint2, mintD = green;
  static const sun = peach, sunS = Color(0xFFFFF7EC), sunD = amber;
  static const lime = Color(0xFFD6F0E1), limeS = successSoft, limeD = success;
  static const muted = mute;
  static const border = line;

  /// Avatar fills: the web shows initials on the accent tint; photos when set.
  static const avatarGradients = [
    [Color(0xFFEEECFF), Color(0xFFE3E0FF)],
  ];
  static List<Color> gradientFor(String name) => avatarGradients.first;

  /// Story ring (hub.css .story-ring[data-state="new"]).
  static const storyRing = SweepGradient(
    startAngle: 3.66,
    colors: [Color(0xFF6D5DFC), Color(0xFFE0458F), Color(0xFFF7A541), Color(0xFF6D5DFC)],
  );

  static ThemeData theme() {
    final base = ThemeData(useMaterial3: true, brightness: Brightness.light);
    final text = GoogleFonts.interTextTheme(base.textTheme).apply(bodyColor: ink, displayColor: ink);
    final r = BorderRadius.circular(12);
    final outline = OutlineInputBorder(borderRadius: r, borderSide: const BorderSide(color: line));
    return base.copyWith(
      colorScheme: ColorScheme.fromSeed(seedColor: accent, primary: accent, surface: Colors.white, error: danger),
      scaffoldBackgroundColor: bg,
      textTheme: text.copyWith(
        bodyMedium: text.bodyMedium?.copyWith(fontSize: 14.5, height: 1.5),
        bodySmall: text.bodySmall?.copyWith(fontSize: 12.5, color: mute),
      ),
      appBarTheme: AppBarTheme(
        backgroundColor: Colors.white,
        foregroundColor: ink,
        elevation: 0,
        scrolledUnderElevation: 0,
        centerTitle: false,
        shape: const Border(bottom: BorderSide(color: line)),
        titleTextStyle: GoogleFonts.inter(color: ink, fontSize: 18, fontWeight: FontWeight.w600),
      ),
      dividerTheme: const DividerThemeData(color: line, space: 1, thickness: 1),
      inputDecorationTheme: InputDecorationTheme(
        filled: true,
        fillColor: surface2,
        hintStyle: const TextStyle(color: mute),
        border: outline.copyWith(borderSide: BorderSide.none),
        enabledBorder: outline.copyWith(borderSide: BorderSide.none),
        focusedBorder: outline.copyWith(borderSide: const BorderSide(color: accent, width: 1.5)),
        contentPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 13),
      ),
      filledButtonTheme: FilledButtonThemeData(
        style: FilledButton.styleFrom(
          backgroundColor: accent,
          foregroundColor: Colors.white,
          minimumSize: const Size(0, 46),
          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(11)),
          textStyle: GoogleFonts.inter(fontSize: 14.5, fontWeight: FontWeight.w600),
        ),
      ),
      outlinedButtonTheme: OutlinedButtonThemeData(
        style: OutlinedButton.styleFrom(
          foregroundColor: ink,
          side: const BorderSide(color: line),
          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(11)),
          textStyle: GoogleFonts.inter(fontSize: 13.5, fontWeight: FontWeight.w600),
        ),
      ),
      textButtonTheme: TextButtonThemeData(style: TextButton.styleFrom(foregroundColor: accent, textStyle: GoogleFonts.inter(fontWeight: FontWeight.w600))),
      bottomSheetTheme: const BottomSheetThemeData(
        backgroundColor: Colors.white,
        showDragHandle: true,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(20))),
      ),
      snackBarTheme: SnackBarThemeData(backgroundColor: night, behavior: SnackBarBehavior.floating, shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12))),
      progressIndicatorTheme: const ProgressIndicatorThemeData(color: accent),
      checkboxTheme: CheckboxThemeData(fillColor: WidgetStateProperty.resolveWith((s) => s.contains(WidgetState.selected) ? accent : null)),
    );
  }
}

/// Page title (web .page-head h1 on mobile) and section titles.
TextStyle h1([double size = 24]) => GoogleFonts.inter(fontSize: size, fontWeight: FontWeight.w700, letterSpacing: -0.4, color: Hub.ink);
TextStyle h2([double size = 17]) => GoogleFonts.inter(fontSize: size, fontWeight: FontWeight.w700, letterSpacing: -0.2, color: Hub.ink);
