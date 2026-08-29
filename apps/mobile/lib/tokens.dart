import 'package:flutter/material.dart';
import 'package:google_fonts/google_fonts.dart';

/// Mirrors docs/CHONAI_CODING_PACK/01_DESIGN/tokens/*.json by hand (Dart has
/// no JSON-import-at-compile-time story as simple as the web packages'
/// generate.js) — every value below must match those files exactly, never
/// invented. Re-check against the JSON files if this ever drifts.
class ChonaiColors {
  static const backgroundPrimary = Color(0xFFFFFFFF);
  static const backgroundSecondary = Color(0xFFF7F7F5);
  // surface/elevated both equal background.primary in tokens/colors.json —
  // not a placeholder, that's the canonical value (D2, approved).
  static const surface = Color(0xFFFFFFFF);
  static const elevated = Color(0xFFFFFFFF);
  static const textPrimary = Color(0xFF171717);
  static const textSecondary = Color(0xFF5F6368);
  static const textTertiary = Color(0xFF8A8F98);
  // textInverse (LOCAL_UX_DESIGN_CONFORMANCE_REPORT.md finding #13): was
  // missing here, so screens hardcoded Colors.white for text on a
  // primary-colored background instead of referencing a token.
  static const textInverse = Color(0xFFFFFFFF);
  static const borderDefault = Color(0xFFE5E7EB);
  static const borderStrong = Color(0xFFD1D5DB);
  static const actionPrimary = Color(0xFF6C5CE7);
  static const actionSecondary = Color(0xFFEEF2FF);
  static const statusSuccess = Color(0xFF26CC71);
  static const statusWarning = Color(0xFFF1C40F);
  static const statusError = Color(0xFFDC2626);
  static const statusInfo = Color(0xFF6C5CE7);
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

/// Be Vietnam Pro (tokens/typography.json, APPROVED DESIGN DECISION per
/// CHONAI_SOURCE_CONFLICT_DECISIONS.md) — loaded via the `google_fonts`
/// package (the same official Google Fonts source Web/Admin pull from via
/// next/font), not a substitute typeface.
final chonaiTheme = ThemeData(
  useMaterial3: true,
  scaffoldBackgroundColor: ChonaiColors.backgroundSecondary,
  colorScheme: ColorScheme.fromSeed(
    seedColor: ChonaiColors.actionPrimary,
    primary: ChonaiColors.actionPrimary,
    error: ChonaiColors.statusError,
  ),
  textTheme: GoogleFonts.beVietnamProTextTheme().copyWith(
    bodyMedium: GoogleFonts.beVietnamPro(color: ChonaiColors.textPrimary),
  ),
);
