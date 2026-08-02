import 'package:flutter/material.dart';

import 'core/constants/app_colors.dart';
import 'core/constants/app_text_styles.dart';
import 'router/app_router.dart';

/// アプリのルートウィジェット。
class PokemonCardManagerApp extends StatelessWidget {
  const PokemonCardManagerApp({super.key});

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'カードコレクション',
      debugShowCheckedModeBanner: false,
      theme: _buildTheme(),
      initialRoute: AppRoutes.home,
      onGenerateRoute: AppRouter.onGenerateRoute,
    );
  }

  ThemeData _buildTheme() {
    return ThemeData(
      useMaterial3: true,
      scaffoldBackgroundColor: AppColors.background,
      colorScheme: ColorScheme.fromSeed(
        seedColor: AppColors.primary,
        primary: AppColors.primary,
        secondary: AppColors.secondary,
        error: AppColors.danger,
      ),
      textTheme: const TextTheme(
        headlineSmall: AppTextStyles.heading1,
        titleLarge: AppTextStyles.heading2,
        titleMedium: AppTextStyles.heading3,
        bodyMedium: AppTextStyles.body,
        bodySmall: AppTextStyles.caption,
      ),
      appBarTheme: const AppBarTheme(
        backgroundColor: AppColors.surface,
        foregroundColor: AppColors.textPrimary,
        elevation: 0,
      ),
      splashFactory: NoSplash.splashFactory,
    );
  }
}
