/// アプリ全体で使用する余白・角丸・アイコンサイズなどの共通定数。
class AppSizes {
  AppSizes._();

  static const double spacingXs = 4;
  static const double spacingSm = 8;
  static const double spacingMd = 16;
  static const double spacingLg = 24;
  static const double spacingXl = 32;

  static const double radiusSm = 6;
  static const double radiusMd = 12;
  static const double radiusLg = 20;

  static const double iconSm = 16;
  static const double iconMd = 24;
  static const double iconLg = 32;

  static const double cardImageWidth = 96;
  static const double cardImageHeight = 134;

  static const double buttonHeight = 48;
}

/// アプリ全体で使用するアニメーション時間の共通定数。
class AppDurations {
  AppDurations._();

  static const Duration pageTransition = Duration(milliseconds: 200);
  static const Duration buttonScale = Duration(milliseconds: 100);
  static const Duration countSlide = Duration(milliseconds: 120);
  static const Duration cardEntrance = Duration(milliseconds: 300);
  static const Duration shortageFade = Duration(milliseconds: 300);
  static const Duration cardStagger = Duration(milliseconds: 40);
}
