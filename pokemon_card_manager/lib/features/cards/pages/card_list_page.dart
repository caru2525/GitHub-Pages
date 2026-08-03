import 'dart:async';

import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../../core/constants/app_colors.dart';
import '../../../core/constants/app_sizes.dart';
import '../../../core/constants/app_text_styles.dart';
import '../../../router/app_router.dart';
import '../../../ui/components/app_input.dart';
import '../../../ui/components/game_type_selector.dart';
import '../controllers/card_controller.dart';
import '../widgets/card_item.dart';

/// 所持カード一覧を表示するページ。
class CardListPage extends StatefulWidget {
  const CardListPage({super.key});

  @override
  State<CardListPage> createState() => _CardListPageState();
}

class _CardListPageState extends State<CardListPage> {
  final TextEditingController _searchController = TextEditingController();
  Timer? _searchDebounce;

  static const Duration _searchDebounceDuration = Duration(milliseconds: 300);

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      context.read<CardController>().loadCards();
    });
  }

  @override
  void dispose() {
    _searchDebounce?.cancel();
    _searchController.dispose();
    super.dispose();
  }

  /// 1文字入力するたびにDBへ問い合わせると入力が重くなるため、
  /// 入力が落ち着いてから検索する。
  void _onSearchChanged(String value) {
    _searchDebounce?.cancel();
    _searchDebounce = Timer(_searchDebounceDuration, () {
      if (!mounted) return;
      context.read<CardController>().search(value);
    });
  }

  @override
  Widget build(BuildContext context) {
    return Column(
      children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(
            AppSizes.spacingMd,
            AppSizes.spacingMd,
            AppSizes.spacingMd,
            AppSizes.spacingSm,
          ),
          child: AppInput(
            label: 'カードを検索',
            controller: _searchController,
            hintText: 'カード名で検索',
            suffixIcon:
                const Icon(Icons.search, color: AppColors.textSecondary),
            onChanged: _onSearchChanged,
          ),
        ),
        Consumer<CardController>(
          builder: (context, controller, _) => GameTypeFilterBar(
            selected: controller.gameTypeFilter,
            available: controller.availableGameTypes,
            onChanged: controller.filterByGameType,
          ),
        ),
        const SizedBox(height: AppSizes.spacingSm),
        Expanded(
          child: Consumer<CardController>(
            builder: (context, controller, _) {
              if (controller.isLoading && controller.cards.isEmpty) {
                return const Center(child: CircularProgressIndicator());
              }
              if (controller.cards.isEmpty) {
                return _EmptyState(
                    isFiltered: controller.gameTypeFilter != null);
              }
              return RefreshIndicator(
                onRefresh: controller.loadCards,
                child: ListView.builder(
                  padding: const EdgeInsets.symmetric(
                    horizontal: AppSizes.spacingMd,
                  ),
                  itemCount: controller.cards.length,
                  itemBuilder: (context, index) {
                    final card = controller.cards[index];
                    return CardItem(
                      card: card,
                      index: index,
                      onTap: () => Navigator.of(context).pushNamed(
                        AppRoutes.cardDetail,
                        arguments: card.id,
                      ),
                    );
                  },
                ),
              );
            },
          ),
        ),
      ],
    );
  }
}

class _EmptyState extends StatelessWidget {
  /// 絞り込み中は「条件に合うカードがない」旨を案内する。
  final bool isFiltered;

  const _EmptyState({this.isFiltered = false});

  @override
  Widget build(BuildContext context) {
    return Center(
      child: Padding(
        padding: const EdgeInsets.all(AppSizes.spacingLg),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            const Icon(Icons.style_outlined,
                size: 64, color: AppColors.textSecondary),
            const SizedBox(height: AppSizes.spacingMd),
            Text(
              isFiltered
                  ? 'この条件に合うカードがありません。\n絞り込みを変えてみてください。'
                  : 'カードがまだ登録されていません。\n右下のカメラボタンから読み取りましょう。',
              textAlign: TextAlign.center,
              style:
                  AppTextStyles.body.copyWith(color: AppColors.textSecondary),
            ),
          ],
        ),
      ),
    );
  }
}
