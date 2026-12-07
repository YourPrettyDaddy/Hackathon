import 'package:flutter/material.dart';

/// Same tokens as the web (app/theme.css): cool grey page, flat white cards, the team's indigo.
class Hub {
  static const bg = Color(0xFFF5F6FA);
  static const surface = Color(0xFFFFFFFF);
  static const surface2 = Color(0xFFF6F6FB);
  static const ink = Color(0xFF20253B);
  static const ink2 = Color(0xFF4B5368);
  static const muted = Color(0xFF697085);
  static const border = Color(0xFFE8EAF1);
  static const accent = Color(0xFF5146CF);
  static const accentSoft = Color(0xFFEEECFF);
  static const danger = Color(0xFFD13A40);
  static const dangerSoft = Color(0xFFFDECEC);
  static const success = Color(0xFF18834A);
  static const successSoft = Color(0xFFE4F6EC);
  static const green = Color(0xFF1F7A63), mint = Color(0xFFE5F5EE);
  static const amber = Color(0xFF96591B), peach = Color(0xFFFFF0DD);
  static const blue = Color(0xFF3C66B8), sky = Color(0xFFEAF1FF);
  static const rose = Color(0xFFA94455), roseSoft = Color(0xFFFBEAF0);
  static const radius = 16.0;

  static ThemeData theme() {
    final scheme = ColorScheme.fromSeed(seedColor: accent, primary: accent, surface: surface, error: danger);
    final border = OutlineInputBorder(borderRadius: BorderRadius.circular(11), borderSide: const BorderSide(color: Hub.border));
    return ThemeData(
      useMaterial3: true,
      colorScheme: scheme,
      scaffoldBackgroundColor: bg,
      appBarTheme: const AppBarTheme(
        backgroundColor: surface,
        foregroundColor: ink,
        elevation: 0,
        scrolledUnderElevation: 0,
        centerTitle: false,
        shape: Border(bottom: BorderSide(color: Hub.border)),
        titleTextStyle: TextStyle(color: ink, fontSize: 20, fontWeight: FontWeight.w600),
      ),
      cardTheme: CardThemeData(
        color: surface,
        elevation: 0,
        margin: EdgeInsets.zero,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(radius), side: const BorderSide(color: Hub.border)),
      ),
      navigationBarTheme: NavigationBarThemeData(
        backgroundColor: surface,
        indicatorColor: accentSoft,
        surfaceTintColor: Colors.transparent,
        labelTextStyle: WidgetStateProperty.resolveWith((s) => TextStyle(
              fontSize: 12,
              fontWeight: s.contains(WidgetState.selected) ? FontWeight.w600 : FontWeight.w500,
              color: s.contains(WidgetState.selected) ? accent : muted,
            )),
        iconTheme: WidgetStateProperty.resolveWith((s) => IconThemeData(color: s.contains(WidgetState.selected) ? accent : muted)),
      ),
      inputDecorationTheme: InputDecorationTheme(
        filled: true,
        fillColor: surface,
        border: border,
        enabledBorder: border,
        focusedBorder: border.copyWith(borderSide: const BorderSide(color: accent, width: 1.5)),
        contentPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
      ),
      filledButtonTheme: FilledButtonThemeData(
        style: FilledButton.styleFrom(
          backgroundColor: accent,
          minimumSize: const Size(0, 46),
          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(11)),
          textStyle: const TextStyle(fontSize: 15, fontWeight: FontWeight.w600),
        ),
      ),
      dividerTheme: const DividerThemeData(color: Hub.border, space: 1, thickness: 1),
      textTheme: const TextTheme(
        bodyMedium: TextStyle(color: ink, fontSize: 15, height: 1.45),
        bodySmall: TextStyle(color: muted, fontSize: 13),
      ),
    );
  }
}
