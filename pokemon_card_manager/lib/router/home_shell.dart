import 'package:flutter/material.dart';

import '../core/constants/app_colors.dart';
import '../features/cards/pages/card_list_page.dart';
import '../features/decks/pages/deck_list_page.dart';
import '../features/net_decks/pages/net_deck_import_page.dart';
import '../ui/components/app_bottom_nav_bar.dart';
import '../ui/layout/app_header.dart';
import 'app_router.dart';

/// ボトムナビゲーションで「カード」「デッキ」「ネットデッキ」の
/// 3タブを切り替えるホーム画面。
class HomeShell extends StatefulWidget {
  const HomeShell({super.key});

  @override
  State<HomeShell> createState() => _HomeShellState();
}

class _HomeShellState extends State<HomeShell> {
  int _currentIndex = 0;

  static const List<String> _titles = ['カード一覧', 'デッキ一覧', 'ネットデッキ'];

  static const List<Widget> _pages = [
    CardListPage(),
    DeckListPage(),
    NetDeckImportPage(),
  ];

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: AppColors.background,
      appBar: AppHeader(title: _titles[_currentIndex]),
      body: SafeArea(
        child: IndexedStack(index: _currentIndex, children: _pages),
      ),
      floatingActionButton: _currentIndex == 0
          ? FloatingActionButton(
              backgroundColor: AppColors.primary,
              onPressed: () =>
                  Navigator.of(context).pushNamed(AppRoutes.cardCamera),
              child:
                  const Icon(Icons.camera_alt, color: AppColors.textOnPrimary),
            )
          : null,
      bottomNavigationBar: AppBottomNavBar(
        currentIndex: _currentIndex,
        onTap: (index) => setState(() => _currentIndex = index),
      ),
    );
  }
}
