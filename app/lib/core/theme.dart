import 'package:cached_network_image/cached_network_image.dart';
import 'package:flutter/cupertino.dart';
import 'package:flutter/material.dart';
import 'package:google_fonts/google_fonts.dart';

abstract final class LunarColors {
  static const Color base = Color(0xFF0C0E12);
  static const Color surface = Color(0xFF13161D);
  static const Color elevated = Color(0xFF1A1E28);
  static const Color recessed = Color(0xFF090B0F);
  static const Color heroTop = Color(0xFF0F131A);

  static const Color ice = Color(0xFF38BDF8);
  static const Color iceLight = Color(0xFF7DD3FC);
  static const Color iceInk = Color(0xFF071018);
  static const Color online = Color(0xFF22C55E);

  static const Color textPrimary = Color(0xFFF8FAFC);
  static const Color textSecondary = Color(0xFFE2E8F0);
  static const Color textBody = Color(0xFFCBD5E1);
  static const Color textMuted = Color(0xFF94A3B8);
  static const Color textSubtle = Color(0xFF64748B);

  static const Color danger = Color(0xFFFCA5A5);
  static const Color dangerSolid = Color(0xFFEF4444);
  static const Color warning = Color(0xFFFBBF24);
  static const Color epic = Color(0xFFA78BFA);
  static const Color mythic = Color(0xFFF87171);

  static Color get border => Colors.white.withValues(alpha: 0.08);
  static Color get borderStrong => Colors.white.withValues(alpha: 0.14);
  static Color get divider => Colors.white.withValues(alpha: 0.06);
  static Color get surfaceTint => Colors.white.withValues(alpha: 0.04);
}

abstract final class LunarTheme {
  static TextStyle display({
    double size = 20,
    FontWeight weight = FontWeight.w700,
    Color color = LunarColors.textPrimary,
    double? letterSpacing,
    double? height,
  }) {
    return GoogleFonts.outfit(
      fontSize: size,
      fontWeight: weight,
      color: color,
      letterSpacing: letterSpacing ?? (size >= 24 ? -0.5 : -0.2),
      height: height,
    );
  }

  static TextStyle body({
    double size = 14,
    FontWeight weight = FontWeight.w400,
    Color color = LunarColors.textBody,
    double? height,
    double? letterSpacing,
  }) {
    return GoogleFonts.inter(
      fontSize: size,
      fontWeight: weight,
      color: color,
      height: height,
      letterSpacing: letterSpacing,
    );
  }

  static TextStyle mono({
    double size = 12,
    FontWeight weight = FontWeight.w500,
    Color color = LunarColors.textPrimary,
    double? height,
    double? letterSpacing,
  }) {
    return GoogleFonts.jetBrainsMono(
      fontSize: size,
      fontWeight: weight,
      color: color,
      height: height,
      letterSpacing: letterSpacing,
      fontFeatures: const [FontFeature.tabularFigures()],
    );
  }

  static ThemeData get darkTheme {
    final baseText = GoogleFonts.interTextTheme(ThemeData.dark().textTheme);
    return ThemeData(
      useMaterial3: true,
      brightness: Brightness.dark,
      scaffoldBackgroundColor: LunarColors.base,
      canvasColor: LunarColors.base,
      dividerColor: LunarColors.divider,
      splashFactory: NoSplash.splashFactory,
      highlightColor: Colors.white.withValues(alpha: 0.04),
      colorScheme: ColorScheme.dark(
        primary: LunarColors.ice,
        onPrimary: LunarColors.iceInk,
        secondary: LunarColors.iceLight,
        onSecondary: LunarColors.iceInk,
        surface: LunarColors.surface,
        onSurface: LunarColors.textPrimary,
        error: LunarColors.dangerSolid,
        onError: LunarColors.textPrimary,
        outline: LunarColors.border,
      ),
      textTheme: baseText.copyWith(
        displayLarge: display(size: 32),
        headlineMedium: display(size: 24),
        titleLarge: display(size: 18, weight: FontWeight.w600),
        titleMedium: display(size: 16, weight: FontWeight.w600),
        bodyLarge: body(size: 15, color: LunarColors.textPrimary),
        bodyMedium: body(size: 14, color: LunarColors.textBody),
        bodySmall: body(size: 12, color: LunarColors.textMuted),
      ),
      cupertinoOverrideTheme: CupertinoThemeData(
        brightness: Brightness.dark,
        primaryColor: LunarColors.ice,
        scaffoldBackgroundColor: LunarColors.base,
        barBackgroundColor: LunarColors.base.withValues(alpha: 0.92),
        textTheme: CupertinoTextThemeData(
          primaryColor: LunarColors.ice,
          textStyle: body(size: 14, color: LunarColors.textPrimary),
          navTitleTextStyle: display(size: 17, weight: FontWeight.w600),
          navLargeTitleTextStyle: display(size: 28, weight: FontWeight.w700),
        ),
      ),
      bottomSheetTheme: const BottomSheetThemeData(
        backgroundColor: LunarColors.surface,
        modalBackgroundColor: LunarColors.surface,
        surfaceTintColor: Colors.transparent,
      ),
      snackBarTheme: SnackBarThemeData(
        backgroundColor: LunarColors.elevated,
        contentTextStyle: body(size: 13, color: LunarColors.textPrimary),
        behavior: SnackBarBehavior.floating,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(12),
          side: BorderSide(color: LunarColors.borderStrong),
        ),
      ),
    );
  }
}

class LunarCard extends StatelessWidget {
  const LunarCard({
    super.key,
    required this.child,
    this.padding = const EdgeInsets.all(16),
    this.radius = 16,
    this.color = LunarColors.surface,
    this.borderColor,
    this.onTap,
  });

  final Widget child;
  final EdgeInsetsGeometry padding;
  final double radius;
  final Color color;
  final Color? borderColor;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    final decoration = BoxDecoration(
      color: color,
      borderRadius: BorderRadius.circular(radius),
      border: Border.all(
        color: borderColor ?? LunarColors.border,
        width: 1,
      ),
    );

    if (onTap == null) {
      return Container(
        decoration: decoration,
        padding: padding,
        child: child,
      );
    }

    return Material(
      color: Colors.transparent,
      borderRadius: BorderRadius.circular(radius),
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(radius),
        overlayColor: WidgetStateProperty.resolveWith((states) {
          if (states.contains(WidgetState.pressed)) {
            return Colors.white.withValues(alpha: 0.05);
          }
          return null;
        }),
        child: Ink(
          decoration: decoration,
          child: Padding(
            padding: padding,
            child: child,
          ),
        ),
      ),
    );
  }
}

class LunarPill extends StatelessWidget {
  const LunarPill({
    super.key,
    required this.label,
    this.backgroundColor,
    this.borderColor,
    this.textColor = LunarColors.textMuted,
    this.dotColor,
    this.useMono = false,
    this.padding = const EdgeInsets.symmetric(horizontal: 9, vertical: 4),
    this.fontSize = 11,
  });

  final String label;
  final Color? backgroundColor;
  final Color? borderColor;
  final Color textColor;
  final Color? dotColor;
  final bool useMono;
  final EdgeInsetsGeometry padding;
  final double fontSize;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: padding,
      decoration: BoxDecoration(
        color: backgroundColor ?? LunarColors.surfaceTint,
        borderRadius: BorderRadius.circular(999),
        border: Border.all(color: borderColor ?? LunarColors.border, width: 1),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          if (dotColor != null) ...[
            Container(
              width: 6,
              height: 6,
              decoration: BoxDecoration(
                color: dotColor,
                shape: BoxShape.circle,
              ),
            ),
            const SizedBox(width: 6),
          ],
          Text(
            label,
            style: useMono
                ? LunarTheme.mono(
                    size: fontSize,
                    weight: FontWeight.w600,
                    color: textColor,
                  )
                : LunarTheme.body(
                    size: fontSize,
                    weight: FontWeight.w500,
                    color: textColor,
                  ),
          ),
        ],
      ),
    );
  }
}

class LunarButton extends StatelessWidget {
  const LunarButton({
    super.key,
    required this.label,
    required this.onPressed,
    this.icon,
    this.loading = false,
    this.variant = LunarButtonVariant.primary,
    this.expand = false,
    this.height = 44,
    this.fontSize = 13,
  });

  final String label;
  final VoidCallback? onPressed;
  final IconData? icon;
  final bool loading;
  final LunarButtonVariant variant;
  final bool expand;
  final double height;
  final double fontSize;

  @override
  Widget build(BuildContext context) {
    final enabled = onPressed != null && !loading;

    Color bg;
    Color fg;
    Color border;

    switch (variant) {
      case LunarButtonVariant.primary:
        bg = enabled ? LunarColors.textPrimary : LunarColors.surfaceTint;
        fg = enabled ? LunarColors.base : LunarColors.textSubtle;
        border = Colors.transparent;
      case LunarButtonVariant.accent:
        bg = enabled ? LunarColors.ice : LunarColors.surfaceTint;
        fg = enabled ? LunarColors.iceInk : LunarColors.textSubtle;
        border = Colors.transparent;
      case LunarButtonVariant.iceTint:
        bg = enabled
            ? LunarColors.ice.withValues(alpha: 0.12)
            : LunarColors.surfaceTint;
        fg = enabled ? LunarColors.iceLight : LunarColors.textSubtle;
        border = enabled
            ? LunarColors.ice.withValues(alpha: 0.30)
            : LunarColors.border;
      case LunarButtonVariant.secondary:
        bg = enabled ? LunarColors.elevated : LunarColors.surfaceTint;
        fg = enabled ? LunarColors.textPrimary : LunarColors.textSubtle;
        border = enabled ? LunarColors.borderStrong : LunarColors.border;
    }

    final content = Row(
      mainAxisSize: expand ? MainAxisSize.max : MainAxisSize.min,
      mainAxisAlignment: MainAxisAlignment.center,
      children: [
        if (loading) ...[
          SizedBox(
            width: 15,
            height: 15,
            child: CupertinoActivityIndicator(radius: 7.5, color: fg),
          ),
          const SizedBox(width: 8),
        ] else if (icon != null) ...[
          Icon(icon, size: 16, color: fg),
          const SizedBox(width: 7),
        ],
        Flexible(
          child: Text(
            label,
            maxLines: 1,
            overflow: TextOverflow.ellipsis,
            style: LunarTheme.body(
              size: fontSize,
              weight: FontWeight.w600,
              color: fg,
              letterSpacing: 0.1,
            ),
          ),
        ),
      ],
    );

    return SizedBox(
      height: height,
      width: expand ? double.infinity : null,
      child: Material(
        color: bg,
        borderRadius: BorderRadius.circular(12),
        child: InkWell(
          onTap: enabled ? onPressed : null,
          borderRadius: BorderRadius.circular(12),
          overlayColor: WidgetStateProperty.all(
            variant == LunarButtonVariant.primary ||
                    variant == LunarButtonVariant.accent
                ? Colors.black.withValues(alpha: 0.08)
                : Colors.white.withValues(alpha: 0.06),
          ),
          child: Container(
            padding: const EdgeInsets.symmetric(horizontal: 16),
            decoration: BoxDecoration(
              borderRadius: BorderRadius.circular(12),
              border: border == Colors.transparent
                  ? null
                  : Border.all(color: border, width: 1),
            ),
            alignment: Alignment.center,
            child: content,
          ),
        ),
      ),
    );
  }
}

enum LunarButtonVariant { primary, accent, iceTint, secondary }

class LunarBrandMark extends StatelessWidget {
  const LunarBrandMark({super.key, this.size = 40});

  final double size;

  @override
  Widget build(BuildContext context) {
    return CustomPaint(
      size: Size.square(size),
      painter: _BrandMarkPainter(),
    );
  }
}

class _BrandMarkPainter extends CustomPainter {
  @override
  void paint(Canvas canvas, Size size) {
    final s = size.width / 36;
    final rect = RRect.fromRectAndRadius(
      Rect.fromLTWH(1 * s, 1 * s, 34 * s, 34 * s),
      Radius.circular(10 * s),
    );

    canvas.drawRRect(rect, Paint()..color = LunarColors.surface);
    canvas.drawRRect(
      rect,
      Paint()
        ..style = PaintingStyle.stroke
        ..strokeWidth = 1 * s
        ..color = Colors.white.withValues(alpha: 0.10),
    );

    final diamond = Path()
      ..moveTo(18 * s, 7 * s)
      ..lineTo(27 * s, 14.5 * s)
      ..lineTo(18 * s, 29 * s)
      ..lineTo(9 * s, 14.5 * s)
      ..close();

    final shader = const LinearGradient(
      begin: Alignment(-0.7, -0.8),
      end: Alignment(0.7, 0.9),
      colors: [LunarColors.textPrimary, LunarColors.iceLight, LunarColors.ice],
      stops: [0.0, 0.55, 1.0],
    ).createShader(Rect.fromLTWH(9 * s, 7 * s, 18 * s, 22 * s));

    canvas.drawPath(diamond, Paint()..shader = shader);
    canvas.drawPath(
      diamond,
      Paint()
        ..style = PaintingStyle.stroke
        ..strokeWidth = 0.9 * s
        ..color = Colors.white.withValues(alpha: 0.22),
    );

    final facetPaint = Paint()
      ..style = PaintingStyle.stroke
      ..strokeWidth = 0.9 * s
      ..color = LunarColors.base.withValues(alpha: 0.45);
    canvas.drawLine(Offset(18 * s, 7 * s), Offset(18 * s, 29 * s), facetPaint);
    canvas.drawLine(
      Offset(9 * s, 14.5 * s),
      Offset(27 * s, 14.5 * s),
      facetPaint,
    );
  }

  @override
  bool shouldRepaint(covariant CustomPainter oldDelegate) => false;
}

class PlayerAvatar extends StatelessWidget {
  const PlayerAvatar({
    super.key,
    required this.username,
    this.size = 36,
    this.radius = 10,
  });

  final String username;
  final double size;
  final double radius;

  @override
  Widget build(BuildContext context) {
    final trimmed = username.trim();
    final initial = trimmed.isEmpty ? '?' : trimmed[0].toUpperCase();
    final url =
        'https://mc-heads.net/avatar/${Uri.encodeComponent(trimmed)}/64';

    Widget fallback() => Container(
          width: size,
          height: size,
          alignment: Alignment.center,
          decoration: BoxDecoration(
            color: LunarColors.elevated,
            borderRadius: BorderRadius.circular(radius),
            border: Border.all(color: LunarColors.border),
          ),
          child: Text(
            initial,
            style: LunarTheme.display(
              size: size * 0.4,
              weight: FontWeight.w600,
              color: LunarColors.iceLight,
            ),
          ),
        );

    if (trimmed.isEmpty) return fallback();

    return Container(
      width: size,
      height: size,
      decoration: BoxDecoration(
        color: LunarColors.elevated,
        borderRadius: BorderRadius.circular(radius),
        border: Border.all(color: LunarColors.border),
      ),
      clipBehavior: Clip.antiAlias,
      child: CachedNetworkImage(
        imageUrl: url,
        width: size,
        height: size,
        fit: BoxFit.cover,
        placeholder: (_, __) => fallback(),
        errorWidget: (_, __, ___) => fallback(),
      ),
    );
  }
}

class LunarInput extends StatelessWidget {
  const LunarInput({
    super.key,
    required this.controller,
    this.placeholder = '',
    this.prefixIcon,
    this.suffix,
    this.obscureText = false,
    this.keyboardType,
    this.textInputAction,
    this.textCapitalization = TextCapitalization.none,
    this.maxLength,
    this.onSubmitted,
    this.onChanged,
    this.useMono = false,
    this.backgroundColor = LunarColors.base,
    this.autofocus = false,
  });

  final TextEditingController controller;
  final String placeholder;
  final IconData? prefixIcon;
  final Widget? suffix;
  final bool obscureText;
  final TextInputType? keyboardType;
  final TextInputAction? textInputAction;
  final TextCapitalization textCapitalization;
  final int? maxLength;
  final ValueChanged<String>? onSubmitted;
  final ValueChanged<String>? onChanged;
  final bool useMono;
  final Color backgroundColor;
  final bool autofocus;

  @override
  Widget build(BuildContext context) {
    final textStyle = useMono
        ? LunarTheme.mono(size: 13, color: LunarColors.textPrimary)
        : LunarTheme.body(size: 14, color: LunarColors.textPrimary);

    return TextField(
      controller: controller,
      obscureText: obscureText,
      keyboardType: keyboardType,
      textInputAction: textInputAction,
      textCapitalization: textCapitalization,
      maxLength: maxLength,
      autofocus: autofocus,
      onSubmitted: onSubmitted,
      onChanged: onChanged,
      autocorrect: false,
      style: textStyle,
      cursorColor: LunarColors.ice,
      decoration: InputDecoration(
        counterText: '',
        hintText: placeholder,
        hintStyle: useMono
            ? LunarTheme.mono(size: 13, color: LunarColors.textSubtle)
            : LunarTheme.body(size: 14, color: LunarColors.textSubtle),
        filled: true,
        fillColor: backgroundColor,
        isDense: true,
        contentPadding: const EdgeInsets.symmetric(
          horizontal: 14,
          vertical: 13,
        ),
        prefixIcon: prefixIcon != null
            ? Icon(prefixIcon, size: 17, color: LunarColors.textSubtle)
            : null,
        suffixIcon: suffix,
        enabledBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(12),
          borderSide: BorderSide(color: LunarColors.border, width: 1),
        ),
        focusedBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(12),
          borderSide: BorderSide(
            color: LunarColors.ice.withValues(alpha: 0.6),
            width: 1,
          ),
        ),
      ),
    );
  }
}

class RarityStyle {
  const RarityStyle({
    required this.label,
    required this.dotColor,
    required this.textColor,
  });

  final String label;
  final Color dotColor;
  final Color textColor;

  static RarityStyle of(String raw) {
    final normalized = raw.trim().toLowerCase();
    return switch (normalized) {
      'mythic' || 'mitic' => const RarityStyle(
          label: 'Mythic',
          dotColor: LunarColors.mythic,
          textColor: Color(0xFFFCA5A5),
        ),
      'legendary' || 'legendar' => const RarityStyle(
          label: 'Legendary',
          dotColor: LunarColors.warning,
          textColor: Color(0xFFFCD34D),
        ),
      'epic' => const RarityStyle(
          label: 'Epic',
          dotColor: LunarColors.epic,
          textColor: Color(0xFFC4B5FD),
        ),
      'rare' || 'rar' || 'uncommon' => const RarityStyle(
          label: 'Rare',
          dotColor: LunarColors.ice,
          textColor: LunarColors.iceLight,
        ),
      _ => RarityStyle(
          label: raw.trim().isEmpty ? 'Common' : _capitalize(raw.trim()),
          dotColor: LunarColors.textMuted,
          textColor: LunarColors.textMuted,
        ),
    };
  }
}

class RoleStyle {
  const RoleStyle({
    required this.label,
    required this.backgroundColor,
    required this.borderColor,
    required this.textColor,
  });

  final String label;
  final Color backgroundColor;
  final Color borderColor;
  final Color textColor;

  static RoleStyle of(String role) {
    return switch (role.trim().toLowerCase()) {
      'owner' => RoleStyle(
          label: 'Owner',
          backgroundColor: LunarColors.ice.withValues(alpha: 0.15),
          borderColor: LunarColors.ice.withValues(alpha: 0.30),
          textColor: LunarColors.iceLight,
        ),
      'admin' => RoleStyle(
          label: 'Admin',
          backgroundColor: const Color(0xFF0EA5E9).withValues(alpha: 0.12),
          borderColor: const Color(0xFF38BDF8).withValues(alpha: 0.25),
          textColor: const Color(0xFF7DD3FC),
        ),
      'mod' => RoleStyle(
          label: 'Mod',
          backgroundColor: Colors.white.withValues(alpha: 0.08),
          borderColor: Colors.white.withValues(alpha: 0.14),
          textColor: LunarColors.textSecondary,
        ),
      _ => RoleStyle(
          label: 'Player',
          backgroundColor: Colors.white.withValues(alpha: 0.05),
          borderColor: LunarColors.border,
          textColor: LunarColors.textMuted,
        ),
    };
  }
}

String _capitalize(String value) {
  if (value.isEmpty) return value;
  return value[0].toUpperCase() + value.substring(1).toLowerCase();
}

String formatNumber(num value) {
  final rounded = value.round();
  final negative = rounded < 0;
  final digits = rounded.abs().toString();
  final buffer = StringBuffer();
  for (var i = 0; i < digits.length; i++) {
    if (i > 0 && (digits.length - i) % 3 == 0) {
      buffer.write(',');
    }
    buffer.write(digits[i]);
  }
  return negative ? '-$buffer' : buffer.toString();
}

String formatHours(double value) {
  if (value == value.roundToDouble()) {
    return value.round().toString();
  }
  return value.toStringAsFixed(1);
}

String formatRelativeTime(String rawIso) {
  final date = DateTime.tryParse(rawIso)?.toLocal();
  if (date == null) return '';
  final diff = DateTime.now().difference(date);
  if (diff.isNegative || diff.inSeconds < 45) return 'acum';
  if (diff.inMinutes < 60) return '${diff.inMinutes}m';
  if (diff.inHours < 24) return '${diff.inHours}h';
  if (diff.inDays < 30) return '${diff.inDays}z';
  final day = date.day.toString().padLeft(2, '0');
  final month = date.month.toString().padLeft(2, '0');
  return '$day.$month';
}

String formatClockTime(String rawIso) {
  final date = DateTime.tryParse(rawIso)?.toLocal();
  if (date == null) return '';
  final hour = date.hour.toString().padLeft(2, '0');
  final minute = date.minute.toString().padLeft(2, '0');
  return '$hour:$minute';
}

void showLunarToast(
  BuildContext context,
  String message, {
  bool isError = false,
}) {
  final messenger = ScaffoldMessenger.maybeOf(context);
  if (messenger == null) return;
  messenger.hideCurrentSnackBar();
  messenger.showSnackBar(
    SnackBar(
      duration: Duration(milliseconds: isError ? 3400 : 2400),
      backgroundColor: isError ? const Color(0xFF1C1416) : LunarColors.elevated,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(12),
        side: BorderSide(
          color: isError
              ? LunarColors.dangerSolid.withValues(alpha: 0.30)
              : LunarColors.borderStrong,
        ),
      ),
      content: Row(
        children: [
          Icon(
            isError
                ? CupertinoIcons.exclamationmark_circle
                : CupertinoIcons.checkmark_circle,
            size: 16,
            color: isError ? LunarColors.danger : LunarColors.ice,
          ),
          const SizedBox(width: 10),
          Expanded(
            child: Text(
              message,
              style: LunarTheme.body(
                size: 13,
                weight: FontWeight.w500,
                color: isError ? const Color(0xFFFECACA) : LunarColors.textPrimary,
              ),
            ),
          ),
        ],
      ),
    ),
  );
}
