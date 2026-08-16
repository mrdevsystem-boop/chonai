import 'package:flutter/material.dart';

/// Mirrors docs/CHONAI_CODING_PACK/01_DESIGN/tokens/*.json by hand (Dart has
/// no JSON-import-at-compile-time story as simple as the web packages'
/// generate.js) — every value below must match those files exactly, never
/// invented. Re-check against the JSON files if this ever drifts.
class ChonaiColors {
  static const backgroundPrimary = Color(0xFFFFFFFF);
  static const backgroundSecondary = Color(0xFFF7F7F5);
  static const textPrimary = Color(0xFF171717);
  static const textSecondary = Color(0xFF5F6368);
  static const textTertiary = Color(0xFF8A8F98);
  static const borderDefault = Color(0xFFE5E7EB);
  static const actionPrimary = Color(0xFF6C5CE7);
  static const actionSecondary = Color(0xFFEEF2FF);
  static const statusSuccess = Color(0xFF26CC71);
  static const statusWarning = Color(0xFFF1C40F);
  static const statusError = Color(0xFFDC2626);
  static const accentDeal = Color(0xFFFF6B68);
}

class ChonaiSpacing {
  static const s4 = 4.0;
  static const s8 = 8.0;
  static const s12 = 12.0;
  static const s16 = 16.0;
  static const s20 = 20.0;
  static const s24 = 24.0;
  static const s32 = 32.0;
  static const s40 = 40.0;
  static const s48 = 48.0;
}

class ChonaiRadius {
  static const sm = 4.0;
  static const md = 8.0;
  static const lg = 12.0;
  static const xl = 16.0;
  static const xxl = 24.0;
  static const pill = 9999.0;
}

/// Be Vietnam Pro (tokens/typography.json) is not bundled here — not
/// available as a Google-Fonts-package fetch was attempted, so this build
/// falls back to the platform default via ThemeData's default fontFamily
/// (null). Flagged, not silently swapped for a different canonical font.
final chonaiTheme = ThemeData(
  useMaterial3: true,
  scaffoldBackgroundColor: ChonaiColors.backgroundSecondary,
  colorScheme: ColorScheme.fromSeed(
    seedColor: ChonaiColors.actionPrimary,
    primary: ChonaiColors.actionPrimary,
    error: ChonaiColors.statusError,
  ),
  textTheme: const TextTheme(
    bodyMedium: TextStyle(color: ChonaiColors.textPrimary),
  ),
);
