import 'dart:ui' show FontFeature;
import 'package:flutter/cupertino.dart';
import 'package:flutter/material.dart';
import 'package:google_fonts/google_fonts.dart';

/// Nordic Citadel — Forged Stone, Antique Gold & Glacial Frost Rune palette.
/// Keeps all legacy symbol names (`bgDeep`, `bgSurface`, `bgElevated`, etc.)
/// compatible across existing screens and tests.
class IceColors {
  IceColors._();

  // Deep Nordic Night Stone & Forged Basalt Slate
  static const Color bg = Color(0xFF0B0F17);
  static const Color bgDeep = Color(0xFF0B0F17);
  static const Color surface = Color(0xFF121826);
  static const Color bgSurface = Color(0xFF121826);
  static const Color surfaceAlt = Color(0xFF1A2336);
  static const Color bgElevated = Color(0xFF1A2336);
  static const Color stoneAbyss = Color(0xFF070A10);

  // Forged Borders & Hairlines
  static const Color borderFrost = Color(0x3D7CC6FE);
  static const Color borderGold = Color(0x52D4AF37);
  static const Color borderGoldSubtle = Color(0x2ED4AF37);
  static const Color borderIron = Color(0xFF28344B);

  // Antique Burnished Gold
  static const Color gold = Color(0xFFD4AF37);
  static const Color goldLight = Color(0xFFF3D58D);
  static const Color goldDark = Color(0xFF7A5E1A);

  // Glacial Frost Runes & Semantic Accents
  static const Color iceCyan = Color(0xFF7CC6FE);
  static const Color auroraCyan = Color(0xFF5FAEE8);
  static const Color frost = Color(0xFF7CC6FE);
  static const Color auroraViolet = Color(0xFF9B6BCE);

  static const Color emberWarn = Color(0xFFD99B38);
  static const Color mint = Color(0xFF3FA37A);
  static const Color crimson = Color(0xFFC83E4D);
  static const Color mythic = Color(0xFFD977E6);

  // Warm Parchment & Weathered Slate Typography
  static const Color textPrimary = Color(0xFFF0EDE4);
  static const Color textSecondary = Color(0xFFC8C2B4);
  static const Color textMuted = Color(0xFF8C94A6);
}

Color rarityColor(String rarity) {
  switch (rarity.toLowerCase()) {
    case 'frost':
      return IceColors.frost;
    case 'rare':
      return IceColors.auroraViolet;
    case 'mythic':
      return IceColors.mythic;
    case 'glacial':
      return IceColors.iceCyan;
    case 'common':
    default:
      return IceColors.textMuted;
  }
}

String rarityLabel(String rarity) {
  switch (rarity.toLowerCase()) {
    case 'frost':
      return 'Îngheț';
    case 'rare':
      return 'Rar';
    case 'mythic':
      return 'Mitic';
    case 'glacial':
      return 'Glacial';
    case 'common':
    default:
      return 'Comun';
  }
}

int roleRank(String role) {
  switch (role.toLowerCase()) {
    case 'owner':
      return 4;
    case 'admin':
      return 3;
    case 'moderator':
      return 2;
    case 'helper':
      return 1;
    case 'player':
    default:
      return 0;
  }
}

Color roleColor(String role) {
  switch (role.toLowerCase()) {
    case 'owner':
      return IceColors.crimson;
    case 'admin':
      return IceColors.gold;
    case 'moderator':
      return IceColors.mythic;
    case 'helper':
      return IceColors.mint;
    case 'player':
    default:
      return IceColors.frost;
  }
}

String roleLabel(String role) {
  switch (role.toLowerCase()) {
    case 'owner':
      return 'OWNER';
    case 'admin':
      return 'ADMIN';
    case 'moderator':
      return 'MOD';
    case 'helper':
      return 'HELPER';
    case 'player':
    default:
      return 'JUCĂTOR';
  }
}

String formatGlaci(int value) {
  final negative = value < 0;
  final digits = value.abs().toString();
  final buffer = StringBuffer();
  for (int i = 0; i < digits.length; i++) {
    final posFromRight = digits.length - i;
    if (i > 0 && posFromRight % 3 == 0) {
      buffer.write('.');
    }
    buffer.write(digits[i]);
  }
  return negative ? '-${buffer.toString()}' : buffer.toString();
}

String formatCompactGlaci(int value) {
  final abs = value.abs();
  final sign = value < 0 ? '-' : '';
  if (abs >= 1000000000) {
    return '$sign${(abs / 1000000000).toStringAsFixed(2)}B';
  }
  if (abs >= 1000000) {
    return '$sign${(abs / 1000000).toStringAsFixed(2)}M';
  }
  if (abs >= 10000) {
    return '$sign${(abs / 1000).toStringAsFixed(1)}K';
  }
  return formatGlaci(value);
}

String formatDurationShort(int totalSeconds) {
  if (totalSeconds <= 0) return '0s';
  final hours = totalSeconds ~/ 3600;
  final minutes = (totalSeconds % 3600) ~/ 60;
  final seconds = totalSeconds % 60;
  if (hours > 0) {
    return '${hours}h ${minutes}m';
  }
  if (minutes > 0) {
    return '${minutes}m ${seconds}s';
  }
  return '${seconds}s';
}

/// Tabular monospace style for RPG counters, currency, timers & logs.
TextStyle monoStyle({
  double fontSize = 13,
  FontWeight fontWeight = FontWeight.w600,
  Color color = IceColors.textPrimary,
  double? letterSpacing,
}) {
  return GoogleFonts.jetBrainsMono(
    fontSize: fontSize,
    fontWeight: fontWeight,
    color: color,
    letterSpacing: letterSpacing,
    fontFeatures: const [FontFeature.tabularFigures()],
  );
}

/// Carved medieval serif heading style (`Cinzel`).
TextStyle headingStyle({
  double fontSize = 20,
  FontWeight fontWeight = FontWeight.w700,
  Color color = IceColors.textPrimary,
  double letterSpacing = 0.7,
}) {
  return GoogleFonts.cinzel(
    fontSize: fontSize,
    fontWeight: fontWeight,
    color: color,
    letterSpacing: letterSpacing,
  );
}

/// Clean modern body text style (`Plus Jakarta Sans`).
TextStyle bodyStyle({
  double fontSize = 13,
  FontWeight fontWeight = FontWeight.w400,
  Color color = IceColors.textSecondary,
  double? height,
}) {
  return GoogleFonts.plusJakartaSans(
    fontSize: fontSize,
    fontWeight: fontWeight,
    color: color,
    height: height,
  );
}

ThemeData buildIceAuroraTheme() {
  final baseText = GoogleFonts.plusJakartaSansTextTheme(
    ThemeData.dark().textTheme,
  );

  return ThemeData(
    useMaterial3: true,
    brightness: Brightness.dark,
    scaffoldBackgroundColor: IceColors.bg,
    canvasColor: IceColors.surface,
    cardColor: IceColors.surface,
    dividerColor: IceColors.borderGoldSubtle,
    colorScheme: const ColorScheme.dark(
      primary: IceColors.gold,
      secondary: IceColors.iceCyan,
      tertiary: IceColors.mint,
      surface: IceColors.surface,
      error: IceColors.crimson,
      onPrimary: IceColors.bg,
      onSecondary: IceColors.bg,
      onSurface: IceColors.textPrimary,
      onError: IceColors.textPrimary,
    ),
    textTheme: baseText.copyWith(
      displayLarge: headingStyle(
        fontSize: 30,
        fontWeight: FontWeight.w800,
        color: IceColors.goldLight,
        letterSpacing: 1.4,
      ),
      headlineMedium: headingStyle(
        fontSize: 22,
        fontWeight: FontWeight.w700,
        letterSpacing: 0.9,
      ),
      titleLarge: headingStyle(
        fontSize: 18,
        fontWeight: FontWeight.w700,
        letterSpacing: 0.8,
      ),
      titleMedium: headingStyle(
        fontSize: 15,
        fontWeight: FontWeight.w600,
        letterSpacing: 0.5,
      ),
      bodyLarge: bodyStyle(fontSize: 15, color: IceColors.textPrimary),
      bodyMedium: bodyStyle(fontSize: 13, color: IceColors.textSecondary),
      bodySmall: bodyStyle(fontSize: 12, color: IceColors.textMuted),
    ),
    cupertinoOverrideTheme: const CupertinoThemeData(
      brightness: Brightness.dark,
      primaryColor: IceColors.gold,
      scaffoldBackgroundColor: IceColors.bg,
      barBackgroundColor: Color(0xF0121826),
      textTheme: CupertinoTextThemeData(
        primaryColor: IceColors.gold,
      ),
    ),
    appBarTheme: AppBarTheme(
      backgroundColor: IceColors.bg.withValues(alpha: 0.94),
      elevation: 0,
      centerTitle: false,
      titleTextStyle: headingStyle(fontSize: 19, color: IceColors.goldLight),
      iconTheme: const IconThemeData(color: IceColors.gold),
    ),
    inputDecorationTheme: InputDecorationTheme(
      filled: true,
      fillColor: IceColors.stoneAbyss,
      contentPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
      hintStyle: bodyStyle(color: IceColors.textMuted, fontSize: 14),
      border: OutlineInputBorder(
        borderRadius: BorderRadius.circular(6),
        borderSide: const BorderSide(color: IceColors.borderIron),
      ),
      enabledBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(6),
        borderSide: const BorderSide(color: IceColors.borderIron),
      ),
      focusedBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(6),
        borderSide: const BorderSide(color: IceColors.gold, width: 1.3),
      ),
    ),
  );
}
