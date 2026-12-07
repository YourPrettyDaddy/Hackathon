import 'package:flutter/material.dart';
import 'package:google_fonts/google_fonts.dart';

/// UniHub look (team prototype app.html): white ground, Inter 400–800, navy + periwinkle,
/// chartreuse "sun", bubblegum pink and mint, soft grey pills.
class Hub {
  static const ink = Color(0xFF111111);
  static const ink2 = Color(0xFF4A4A55);
  static const mute = Color(0xFF737380);
  static const line = Color(0xFFE6E6EC);
  static const soft = Color(0xFFF2F2F4);
  static const dark = Color(0xFF121212);
  static const lav = Color(0xFFA9B6F7), lav2 = Color(0xFF7F90F0), lavS = Color(0xFFE8ECFE), lavD = Color(0xFF2E3FB8);
  static const pink = Color(0xFFF3A6E6), pinkS = Color(0xFFFCE4F7), pinkD = Color(0xFFC02FA6);
  static const mint = Color(0xFFBDEFDF), mintS = Color(0xFFE3F8F1), mintD = Color(0xFF1F7A5E);
  static const sun = Color(0xFFD9F26B), sunS = Color(0xFFF3FBD0), sunD = Color(0xFF2B3300);
  static const lime = Color(0xFFC8F06B), limeS = Color(0xFFF0FAD6), limeD = Color(0xFF3F5A00);
  static const navy = Color(0xFF2236A6), navy2 = Color(0xFF3346C2);
  static const red = Color(0xFFFF3040);
  static const danger = Color(0xFFC62828);

  // Kept for screens that still reference the old names.
  static const accent = navy;
  static const muted = mute;
  static const border = line;
  static const surface = Colors.white;

  /// Avatar gradients a0–a4, picked by a hash of the name (same rule as the prototype).
  static const avatarGradients = [
    [Color(0xFF7F90F0), Color(0xFF2236A6)],
    [Color(0xFFF3A6E6), Color(0xFFC02FA6)],
    [Color(0xFFA9E8D5), Color(0xFF2E9B7B)],
    [Color(0xFFD9F26B), Color(0xFF8DB52A)],
    [Color(0xFFF6C26B), Color(0xFFE08A1E)],
  ];
  static List<Color> gradientFor(String name) => avatarGradients[name.runes.fold<int>(0, (a, c) => a + c) % 5];

  static const storyRing = SweepGradient(
    startAngle: 3.5,
    colors: [sun, pink, lav2, navy, sun],
  );

  static ThemeData theme() {
    final base = ThemeData(useMaterial3: true, brightness: Brightness.light);
    final text = GoogleFonts.interTextTheme(base.textTheme).apply(bodyColor: ink, displayColor: ink);
    final pillBorder = OutlineInputBorder(borderRadius: BorderRadius.circular(24), borderSide: BorderSide.none);
    return base.copyWith(
      colorScheme: ColorScheme.fromSeed(seedColor: navy, primary: navy, surface: Colors.white, error: danger),
      scaffoldBackgroundColor: Colors.white,
      textTheme: text.copyWith(
        bodyMedium: text.bodyMedium?.copyWith(fontSize: 15, height: 1.45),
        bodySmall: text.bodySmall?.copyWith(fontSize: 13, color: mute),
      ),
      appBarTheme: AppBarTheme(
        backgroundColor: Colors.white,
        foregroundColor: ink,
        elevation: 0,
        scrolledUnderElevation: 0,
        centerTitle: false,
        titleTextStyle: GoogleFonts.inter(color: ink, fontSize: 22, fontWeight: FontWeight.w800, letterSpacing: -0.6),
      ),
      dividerTheme: const DividerThemeData(color: line, space: 1, thickness: 1),
      inputDecorationTheme: InputDecorationTheme(
        filled: true,
        fillColor: soft,
        hintStyle: const TextStyle(color: mute),
        border: pillBorder,
        enabledBorder: pillBorder,
        focusedBorder: pillBorder.copyWith(borderSide: const BorderSide(color: lav2, width: 1.5)),
        contentPadding: const EdgeInsets.symmetric(horizontal: 18, vertical: 14),
      ),
      filledButtonTheme: FilledButtonThemeData(
        style: FilledButton.styleFrom(
          backgroundColor: navy,
          foregroundColor: Colors.white,
          minimumSize: const Size(0, 50),
          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(25)),
          textStyle: GoogleFonts.inter(fontSize: 15, fontWeight: FontWeight.w700),
        ),
      ),
      outlinedButtonTheme: OutlinedButtonThemeData(
        style: OutlinedButton.styleFrom(
          foregroundColor: ink,
          side: const BorderSide(color: line, width: 1.5),
          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(20)),
          textStyle: GoogleFonts.inter(fontSize: 14, fontWeight: FontWeight.w600),
        ),
      ),
      textButtonTheme: TextButtonThemeData(style: TextButton.styleFrom(foregroundColor: navy, textStyle: GoogleFonts.inter(fontWeight: FontWeight.w600))),
      bottomSheetTheme: const BottomSheetThemeData(
        backgroundColor: Colors.white,
        showDragHandle: true,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(28))),
      ),
      snackBarTheme: SnackBarThemeData(backgroundColor: dark, behavior: SnackBarBehavior.floating, shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16))),
      progressIndicatorTheme: const ProgressIndicatorThemeData(color: navy),
      checkboxTheme: CheckboxThemeData(fillColor: WidgetStateProperty.resolveWith((s) => s.contains(WidgetState.selected) ? navy : null)),
    );
  }
}

/// Big black screen titles ("Profile", "December 2026"), like the prototype's h1.
TextStyle h1([double size = 26]) => GoogleFonts.inter(fontSize: size, fontWeight: FontWeight.w800, letterSpacing: -0.8, color: Hub.ink);
TextStyle h2([double size = 18]) => GoogleFonts.inter(fontSize: size, fontWeight: FontWeight.w800, letterSpacing: -0.4, color: Hub.ink);
