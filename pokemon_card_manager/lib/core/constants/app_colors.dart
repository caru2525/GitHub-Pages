import 'package:flutter/material.dart';

/// アプリ全体で使用する共通カラーパレット。
class AppColors {
  AppColors._();

  static const Color primary = Color(0xFF3D5AFE);
  static const Color primaryDark = Color(0xFF2A3EB1);
  static const Color secondary = Color(0xFF00BFA5);
  static const Color danger = Color(0xFFE53935);
  static const Color warning = Color(0xFFFFB300);
  static const Color success = Color(0xFF43A047);

  static const Color background = Color(0xFFF5F6FA);
  static const Color surface = Color(0xFFFFFFFF);
  static const Color border = Color(0xFFE0E0E0);

  static const Color textPrimary = Color(0xFF212121);
  static const Color textSecondary = Color(0xFF757575);
  static const Color textOnPrimary = Color(0xFFFFFFFF);

  static const Color shortage = Color(0xFFE53935);
  static const Color shortageBackground = Color(0x1AE53935);

  static const Map<String, Color> rarityColors = {
    'C': Color(0xFF9E9E9E),
    'U': Color(0xFF4CAF50),
    'R': Color(0xFF2196F3),
    'RR': Color(0xFF9C27B0),
    'SR': Color(0xFFFF9800),
    'HR': Color(0xFFE91E63),
    'UR': Color(0xFFFFC107),
    'SEC': Color(0xFF212121),
  };

  static Color rarityColor(String? rarity) {
    if (rarity == null) return textSecondary;
    return rarityColors[rarity.toUpperCase()] ?? textSecondary;
  }
}
