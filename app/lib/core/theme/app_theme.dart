import 'package:flutter/cupertino.dart';
import 'package:flutter/material.dart';
import 'package:google_fonts/google_fonts.dart';

/// Minecraft Deepslate & Glacial Craft UI palette.
/// Keeps all legacy symbol names (`bgDeep`, `bgSurface`, `bgElevated`, etc.)
/// compatible across existing screens and `widget_test.dart`.
class IceColors {
  IceColors._();

  // Deep Bedrock, Deepslate Window & Recessed Inventory Slots
  static const Color bg = Color(0xFF0E1118);
  static const Color bgDeep = Color(0xFF0E1118);
  static const Color bedrock = Color(0xFF0E1118);

  static const Color surface = Color(0xFF1D212B);
  static const Color bgSurface = Color(0xFF1D212B);
  static const Color deepslate = Color(0xFF1D212B);

  static const Color surfaceAlt = Color(0xFF252B38);
  static const Color bgElevated = Color(0xFF252B38);
  static const Color slotHover = Color(0xFF2A3142);

  static const Color stoneAbyss = Color(0xFF12151D);
  static const Color slotBg = Color(0xFF12151D);

  // Authentic Minecraft Pixel Bevels & Borders
  static const Color bevelLight = Color(0xFF394256);
  static const Color bevelHighlight = Color(0xFF4D5872);
  static const Color bevelDark = Color(0xFF090B10);
  static const Color bevelShadow = Color(0xFF0F1219);
  static const Color selectorWhite = Color(0xFFF8FAFC);

  // Semantic Borders & Hairlines
  static const Color borderFrost = Color(0xFF7CC6FE);
  static const Color borderGold = Color(0xFFF5C451);
  static const Color borderGoldSubtle = Color(0x66F5C451);
  static const Color borderIron = Color(0xFF394256);

  // Gold Ingot Accents
  static const Color gold = Color(0xFFF5C451);
  static const Color goldLight = Color(0xFFFFE08A);
  static const Color goldDark = Color(0xFF8A6418);

  // Glacial Ice, Minecraft XP Green, Crimson Heart & Mythic Enchant
  static const Color iceCyan = Color(0xFF7CC6FE);
  static const Color auroraCyan = Color(0xFF5FAEE8);
  static const Color frost = Color(0xFF7CC6FE);
  static const Color auroraViolet = Color(0xFFA78BFA);

  static const Color emberWarn = Color(0xFFF59E0B);
  static const Color mint = Color(0xFF4ADE80);
  static const Color xpGreen = Color(0xFF4ADE80);
  static const Color xpGreenDark = Color(0xFF1F6E3C);
  static const Color crimson = Color(0xFFE05263);
  static const Color mythic = Color(0xFFC084FC);

  // Crisp High-Contrast UI Typography
  static const Color textPrimary = Color(0xFFF3F4F6);
  static const Color textSecondary = Color(0xFFC6CBD6);
  static const Color textMuted = Color(0xFF8B95A8);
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

/// Tabular monospace style for RPG counters, currency, timers & RCON logs.
TextStyle monoStyle({
  double fontSize = 13,
  FontWeight fontWeight = FontWeight.w600,
  Color color = IceColors.textPrimary,
  double? letterSpacing,
  List<Shadow>? shadows,
}) {
  return GoogleFonts.jetBrainsMono(
    fontSize: fontSize,
    fontWeight: fontWeight,
    color: color,
    letterSpacing: letterSpacing,
    fontFeatures: const [FontFeature.tabularFigures()],
    shadows: shadows,
  );
}

/// Carved pixel Minecraft header style (`Silkscreen`) for titles, slot digits,
/// XP level overlays, and map banners.
TextStyle pixelStyle({
  double fontSize = 14,
  FontWeight fontWeight = FontWeight.w700,
  Color color = IceColors.textPrimary,
  double letterSpacing = 0.4,
  double? height,
  List<Shadow>? shadows,
}) {
  return GoogleFonts.silkscreen(
    fontSize: fontSize,
    fontWeight: fontWeight,
    color: color,
    letterSpacing: letterSpacing,
    height: height,
    shadows: shadows,
  );
}

/// Compatibility alias for section & card headings using carved `Silkscreen`.
TextStyle headingStyle({
  double fontSize = 16,
  FontWeight fontWeight = FontWeight.w700,
  Color color = IceColors.textPrimary,
  double letterSpacing = 0.5,
  List<Shadow>? shadows,
}) {
  return GoogleFonts.silkscreen(
    fontSize: fontSize,
    fontWeight: fontWeight,
    color: color,
    letterSpacing: letterSpacing,
    shadows: shadows ??
        const [
          Shadow(
            color: IceColors.bevelDark,
            offset: Offset(1.5, 1.5),
          ),
        ],
  );
}

/// Clean geometric body text style (`Space Grotesk`).
TextStyle bodyStyle({
  double fontSize = 13,
  FontWeight fontWeight = FontWeight.w400,
  Color color = IceColors.textSecondary,
  double? height,
}) {
  return GoogleFonts.spaceGrotesk(
    fontSize: fontSize,
    fontWeight: fontWeight,
    color: color,
    height: height,
  );
}

ThemeData buildIceAuroraTheme() {
  final baseText = GoogleFonts.spaceGroteskTextTheme(
    ThemeData.dark().textTheme,
  );

  return ThemeData(
    useMaterial3: true,
    brightness: Brightness.dark,
    scaffoldBackgroundColor: IceColors.bedrock,
    canvasColor: IceColors.deepslate,
    cardColor: IceColors.deepslate,
    dividerColor: IceColors.bevelLight,
    colorScheme: const ColorScheme.dark(
      primary: IceColors.gold,
      secondary: IceColors.iceCyan,
      tertiary: IceColors.xpGreen,
      surface: IceColors.deepslate,
      error: IceColors.crimson,
      onPrimary: IceColors.bevelDark,
      onSecondary: IceColors.bevelDark,
      onSurface: IceColors.textPrimary,
      onError: IceColors.textPrimary,
    ),
    textTheme: baseText.copyWith(
      displayLarge: headingStyle(
        fontSize: 24,
        fontWeight: FontWeight.w700,
        color: IceColors.goldLight,
        letterSpacing: 1.0,
      ),
      headlineMedium: headingStyle(
        fontSize: 18,
        fontWeight: FontWeight.w700,
        letterSpacing: 0.7,
      ),
      titleLarge: headingStyle(
        fontSize: 15,
        fontWeight: FontWeight.w700,
        letterSpacing: 0.6,
      ),
      titleMedium: headingStyle(
        fontSize: 13,
        fontWeight: FontWeight.w600,
        letterSpacing: 0.4,
      ),
      bodyLarge: bodyStyle(fontSize: 15, color: IceColors.textPrimary),
      bodyMedium: bodyStyle(fontSize: 13, color: IceColors.textSecondary),
      bodySmall: bodyStyle(fontSize: 12, color: IceColors.textMuted),
    ),
    cupertinoOverrideTheme: const CupertinoThemeData(
      brightness: Brightness.dark,
      primaryColor: IceColors.gold,
      scaffoldBackgroundColor: IceColors.bedrock,
      barBackgroundColor: IceColors.deepslate,
      textTheme: CupertinoTextThemeData(
        primaryColor: IceColors.gold,
      ),
    ),
    appBarTheme: AppBarTheme(
      backgroundColor: IceColors.deepslate,
      elevation: 0,
      centerTitle: false,
      titleTextStyle: headingStyle(fontSize: 15, color: IceColors.goldLight),
      iconTheme: const IconThemeData(color: IceColors.gold),
    ),
    dialogTheme: const DialogThemeData(
      backgroundColor: IceColors.deepslate,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.zero,
        side: BorderSide(color: IceColors.bevelLight, width: 2),
      ),
    ),
    inputDecorationTheme: InputDecorationTheme(
      filled: true,
      fillColor: IceColors.slotBg,
      contentPadding: const EdgeInsets.symmetric(horizontal: 12, vertical: 11),
      hintStyle: bodyStyle(color: IceColors.textMuted, fontSize: 13),
      border: const OutlineInputBorder(
        borderRadius: BorderRadius.zero,
        borderSide: BorderSide(color: IceColors.bevelLight, width: 2),
      ),
      enabledBorder: const OutlineInputBorder(
        borderRadius: BorderRadius.zero,
        borderSide: BorderSide(color: IceColors.bevelDark, width: 2),
      ),
      focusedBorder: const OutlineInputBorder(
        borderRadius: BorderRadius.zero,
        borderSide: BorderSide(color: IceColors.iceCyan, width: 2),
      ),
    ),
  );
}
