import 'package:flutter/cupertino.dart';
import 'package:flutter/material.dart';
import 'package:google_fonts/google_fonts.dart';

class IceColors {
  IceColors._();

  static const Color bgDeep = Color(0xFF020810);
  static const Color bgSurface = Color(0xFF071426);
  static const Color bgElevated = Color(0xFF0B1C34);
  static const Color borderFrost = Color(0x2E38BDF8);

  static const Color iceCyan = Color(0xFF64DFDF);
  static const Color auroraCyan = Color(0xFF22D3EE);
  static const Color frost = Color(0xFF7DD3FC);
  static const Color auroraViolet = Color(0xFF818CF8);

  static const Color gold = Color(0xFFFFD580);
  static const Color emberWarn = Color(0xFFFBBF24);
  static const Color mint = Color(0xFF64FFDA);
  static const Color crimson = Color(0xFFFF5E7E);
  static const Color mythic = Color(0xFFD946EF);

  static const Color textPrimary = Color(0xFFF1F5F9);
  static const Color textSecondary = Color(0xFFCBD5E1);
  static const Color textMuted = Color(0xFF94A3B8);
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

TextStyle monoStyle({
  double fontSize = 13,
  FontWeight fontWeight = FontWeight.w600,
  Color color = IceColors.textPrimary,
}) {
  return GoogleFonts.jetBrainsMono(
    fontSize: fontSize,
    fontWeight: fontWeight,
    color: color,
  );
}

TextStyle headingStyle({
  double fontSize = 20,
  FontWeight fontWeight = FontWeight.w700,
  Color color = IceColors.textPrimary,
  double letterSpacing = 0.2,
}) {
  return GoogleFonts.exo2(
    fontSize: fontSize,
    fontWeight: fontWeight,
    color: color,
    letterSpacing: letterSpacing,
  );
}

ThemeData buildIceAuroraTheme() {
  final baseText = GoogleFonts.interTextTheme(ThemeData.dark().textTheme);

  return ThemeData(
    useMaterial3: true,
    brightness: Brightness.dark,
    scaffoldBackgroundColor: IceColors.bgDeep,
    canvasColor: IceColors.bgSurface,
    cardColor: IceColors.bgSurface,
    dividerColor: IceColors.borderFrost,
    colorScheme: const ColorScheme.dark(
      primary: IceColors.iceCyan,
      secondary: IceColors.gold,
      tertiary: IceColors.mint,
      surface: IceColors.bgSurface,
      error: IceColors.crimson,
      onPrimary: IceColors.bgDeep,
      onSecondary: IceColors.bgDeep,
      onSurface: IceColors.textPrimary,
      onError: IceColors.textPrimary,
    ),
    textTheme: baseText.copyWith(
      displayLarge: headingStyle(fontSize: 32, fontWeight: FontWeight.w800),
      headlineMedium: headingStyle(fontSize: 22, fontWeight: FontWeight.w700),
      titleLarge: headingStyle(fontSize: 18, fontWeight: FontWeight.w700),
      titleMedium: GoogleFonts.exo2(
        fontSize: 15,
        fontWeight: FontWeight.w600,
        color: IceColors.textPrimary,
      ),
      bodyLarge: GoogleFonts.inter(
        fontSize: 15,
        color: IceColors.textPrimary,
      ),
      bodyMedium: GoogleFonts.inter(
        fontSize: 13,
        color: IceColors.textSecondary,
      ),
      bodySmall: GoogleFonts.inter(
        fontSize: 12,
        color: IceColors.textMuted,
      ),
    ),
    cupertinoOverrideTheme: const CupertinoThemeData(
      brightness: Brightness.dark,
      primaryColor: IceColors.iceCyan,
      scaffoldBackgroundColor: IceColors.bgDeep,
      barBackgroundColor: Color(0xE6071426),
      textTheme: CupertinoTextThemeData(
        primaryColor: IceColors.iceCyan,
      ),
    ),
    appBarTheme: AppBarTheme(
      backgroundColor: IceColors.bgDeep.withValues(alpha: 0.92),
      elevation: 0,
      centerTitle: false,
      titleTextStyle: headingStyle(fontSize: 20),
      iconTheme: const IconThemeData(color: IceColors.iceCyan),
    ),
    inputDecorationTheme: InputDecorationTheme(
      filled: true,
      fillColor: IceColors.bgElevated,
      contentPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
      hintStyle: GoogleFonts.inter(color: IceColors.textMuted, fontSize: 14),
      border: OutlineInputBorder(
        borderRadius: BorderRadius.circular(12),
        borderSide: const BorderSide(color: IceColors.borderFrost),
      ),
      enabledBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(12),
        borderSide: const BorderSide(color: IceColors.borderFrost),
      ),
      focusedBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(12),
        borderSide: const BorderSide(color: IceColors.iceCyan, width: 1.4),
      ),
    ),
  );
}
