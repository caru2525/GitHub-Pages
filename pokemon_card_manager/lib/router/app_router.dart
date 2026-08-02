import 'package:flutter/material.dart';

import '../core/constants/app_sizes.dart';
import '../data/models/card.dart';
import '../features/card_reading/pages/card_camera_page.dart';
import '../features/card_reading/pages/card_edit_page.dart';
import '../features/cards/pages/card_detail_page.dart';
import '../features/decks/pages/deck_edit_page.dart';
import '../features/net_decks/pages/net_deck_detail_page.dart';
import 'home_shell.dart';

/// アプリ内で使用するルート名の定数。
class AppRoutes {
  AppRoutes._();

  static const String home = '/';
  static const String cardDetail = '/card-detail';
  static const String cardCamera = '/card-camera';
  static const String cardEdit = '/card-edit';
  static const String deckEdit = '/deck-edit';
  static const String netDeckDetail = '/net-deck-detail';
}

/// アプリ全体のルーティングを管理するルーター。
///
/// 画面遷移には統一されたフェード＋スライドのアニメーションを適用する。
class AppRouter {
  AppRouter._();

  static Route<dynamic> onGenerateRoute(RouteSettings settings) {
    final builder = _resolveBuilder(settings);
    return _buildPageRoute(settings: settings, builder: builder);
  }

  static WidgetBuilder _resolveBuilder(RouteSettings settings) {
    switch (settings.name) {
      case AppRoutes.home:
        return (_) => const HomeShell();
      case AppRoutes.cardDetail:
        final cardId = settings.arguments as int;
        return (_) => CardDetailPage(cardId: cardId);
      case AppRoutes.cardCamera:
        return (_) => const CardCameraPage();
      case AppRoutes.cardEdit:
        final existingCard = settings.arguments as CardModel?;
        return (_) => CardEditPage(existingCard: existingCard);
      case AppRoutes.deckEdit:
        final deckId = settings.arguments as int;
        return (_) => DeckEditPage(deckId: deckId);
      case AppRoutes.netDeckDetail:
        final netDeckId = settings.arguments as int;
        return (_) => NetDeckDetailPage(netDeckId: netDeckId);
      default:
        return (_) => const HomeShell();
    }
  }

  static PageRouteBuilder<dynamic> _buildPageRoute({
    required RouteSettings settings,
    required WidgetBuilder builder,
  }) {
    return PageRouteBuilder(
      settings: settings,
      transitionDuration: AppDurations.pageTransition,
      reverseTransitionDuration: AppDurations.pageTransition,
      pageBuilder: (context, animation, secondaryAnimation) => builder(context),
      transitionsBuilder: (context, animation, secondaryAnimation, child) {
        final fade = CurvedAnimation(parent: animation, curve: Curves.easeOut);
        final slide = Tween<Offset>(
          begin: const Offset(0, 0.04),
          end: Offset.zero,
        ).animate(CurvedAnimation(parent: animation, curve: Curves.easeOut));
        return FadeTransition(
          opacity: fade,
          child: SlideTransition(position: slide, child: child),
        );
      },
    );
  }
}
