import 'package:flutter/material.dart';
import 'package:google_fonts/google_fonts.dart';

class AppColors {
  static const bg = Color(0xFF020810);
  static const surface = Color(0xFF071426);
  static const surfaceAlt = Color(0xFF0C1E36);
  static const ice = Color(0xFF64DFDF);
  static const iceBlue = Color(0xFF4EA8DE);
  static const gold = Color(0xFFFFD580);
  static const green = Color(0xFF64FFDA);
  static const red = Color(0xFFFF5E7E);
  static const mythic = Color(0xFFD946EF);
  static const textPrimary = Color(0xFFF1F5F9);
  static const textMuted = Color(0xFF94A3B8);
  static const border = Color(0x2864DFDF);

  static Color rarityColor(String rarity) {
    switch (rarity.toUpperCase()) {
      case 'UNCOMMON':
        return const Color(0xFF34D399);
      case 'RARE':
        return const Color(0xFF38BDF8);
      case 'EPIC':
        return const Color(0xFFC084FC);
      case 'LEGENDARY':
        return const Color(0xFFFBBF24);
      case 'MYTHIC':
        return const Color(0xFFE879F9);
      default:
        return const Color(0xFF94A3B8);
    }
  }

  static String rarityLabel(String rarity) {
    switch (rarity.toUpperCase()) {
      case 'UNCOMMON':
        return 'NEOBIȘNUIT';
      case 'RARE':
        return 'RAR';
      case 'EPIC':
        return 'EPIC';
      case 'LEGENDARY':
        return 'LEGENDAR';
      case 'MYTHIC':
        return 'MITIC';
      default:
        return 'COMUN';
    }
  }
}

ThemeData buildAppTheme() {
  return ThemeData(
    brightness: Brightness.dark,
    scaffoldBackgroundColor: AppColors.bg,
    colorScheme: const ColorScheme.dark(
      primary: AppColors.ice,
      secondary: AppColors.gold,
      surface: AppColors.surface,
      error: AppColors.red,
    ),
    textTheme: GoogleFonts.interTextTheme(ThemeData.dark().textTheme),
    appBarTheme: AppBarTheme(
      backgroundColor: AppColors.bg.withValues(alpha: 0.92),
      elevation: 0,
      centerTitle: false,
      titleTextStyle: GoogleFonts.exo2(
        fontSize: 18,
        fontWeight: FontWeight.w800,
        color: AppColors.textPrimary,
      ),
    ),
    inputDecorationTheme: InputDecorationTheme(
      filled: true,
      fillColor: const Color(0xFF040D1A),
      border: OutlineInputBorder(
        borderRadius: BorderRadius.circular(12),
        borderSide: const BorderSide(color: AppColors.border),
      ),
      enabledBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(12),
        borderSide: const BorderSide(color: AppColors.border),
      ),
      focusedBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(12),
        borderSide: const BorderSide(color: AppColors.ice, width: 1.5),
      ),
    ),
  );
}
