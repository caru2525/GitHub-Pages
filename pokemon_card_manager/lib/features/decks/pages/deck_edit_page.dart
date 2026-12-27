import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../../core/constants/app_colors.dart';
import '../../../core/constants/app_sizes.dart';
import '../../../core/constants/app_text_styles.dart';
import '../../../core/constants/game_types.dart';
import '../../../data/models/deck.dart';
import '../../../ui/components/app_input.dart';
import '../../../ui/components/game_type_selector.dart';
import '../../../ui/layout/app_scaffold.dart';
import '../controllers/deck_controller.dart';
import '../widgets/card_picker_sheet.dart';
import '../widgets/deck_card_item.dart';

/// デッキ編集ページ。カードの追加・削除・枚数調整、デッキ名の変更を行う。
class DeckEditPage extends StatefulWidget {
  final int deckId;

  const DeckEditPage({super.key, required this.deckId});

  @override
  State<DeckEditPage> createState() => _DeckEditPageState();
}

class _DeckEditPageState extends State<DeckEditPage> {
  DeckModel? _deck;

  GameType get _gameType => GameType.fromId(_deck?.gameType);

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) async {
      final deckController = context.read<DeckController>();
      final deck = await deckController.findDeckById(widget.deckId);
      await deckController.loadDeckCards(widget.deckId);
      if (mounted) setState(() => _deck = deck);
    });
  }

  Future<void> _renameDeck() async {
    final deck = _deck;
    if (deck == null) return;
    final controller = TextEditingController(text: deck.name);
    final newName = await showDialog<String>(
      context: context,
      builder: (context) => AlertDialog(
        title: const Text('デッキ名を編集'),
        content: AppInput(label: 'デッキ名', controller: controller),
        actions: [
          TextButton(
            onPressed: () => Navigator.of(context).pop(),
            child: const Text('キャンセル'),
          ),
          TextButton(
            onPressed: () => Navigator.of(context).pop(controller.text.trim()),
            child: const Text('保存'),
          ),
        ],
      ),
    );
    if (newName != null && newName.isNotEmpty && mounted) {
      await context.read<DeckController>().renameDeck(deck, newName);
      setState(() => _deck = deck.copyWith(name: newName));
    }
  }

  Future<void> _openCardPicker() async {
    final deckController = context.read<DeckController>();

    // 既にデッキへ入っている枚数を渡し、選択画面でも把握できるようにする。
    final deckCounts = <int, int>{
      for (final item in deckController.deckCards)
        item.deckCard.cardId: item.deckCard.count,
    };

    await showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      backgroundColor: AppColors.surface,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(
          top: Radius.circular(AppSizes.radiusLg),
        ),
      ),
      builder: (_) => CardPickerSheet(
        gameType: _gameType,
        deckCounts: deckCounts,
        onSelected: (card) {
          final cardId = card.id;
          if (cardId == null) return;
          deckController.addCardToDeck(widget.deckId, cardId);
        },
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final deck = _deck;
    return AppScaffold(
      title: deck?.name ?? 'デッキ編集',
      showBackButton: true,
      actions: [
        IconButton(
          icon: const Icon(Icons.edit_outlined),
          onPressed: _renameDeck,
        ),
      ],
      floatingActionButton: FloatingActionButton.extended(
        onPressed: _openCardPicker,
        backgroundColor: AppColors.primary,
        icon: const Icon(Icons.add, color: AppColors.textOnPrimary),
        label: const Text(
          'カードを追加',
          style: TextStyle(color: AppColors.textOnPrimary),
        ),
      ),
      body: Consumer<DeckController>(
        builder: (context, controller, _) {
          if (controller.isLoadingDeckCards && controller.deckCards.isEmpty) {
            return const Center(child: CircularProgressIndicator());
          }
          return Column(
            children: [
              _DeckSummary(
                gameType: _gameType,
                totalCount: controller.totalCardCount,
                kindCount: controller.deckCards.length,
                shortageCount: controller.shortageCardCount,
              ),
              Expanded(
                child: controller.deckCards.isEmpty
                    ? Center(
                        child: Padding(
                          padding: const EdgeInsets.all(AppSizes.spacingLg),
                          child: Text(
                            'カードが追加されていません。\n'
                            '右下のボタンから${_gameType.label}のカードを追加しましょう。',
                            textAlign: TextAlign.center,
                            style: AppTextStyles.body
                                .copyWith(color: AppColors.textSecondary),
                          ),
                        ),
                      )
                    : ListView.builder(
                        padding: const EdgeInsets.fromLTRB(
                          AppSizes.spacingMd,
                          0,
                          AppSizes.spacingMd,
                          // FABに隠れないよう下部に余白を確保する。
                          AppSizes.spacingXl * 2,
                        ),
                        itemCount: controller.deckCards.length,
                        itemBuilder: (context, index) {
                          final item = controller.deckCards[index];
                          return DeckCardItem(
                            item: item,
                            index: index,
                            onIncrement: () => controller.updateDeckCardCount(
                              item.deckCard.id!,
                              item.deckCard.count + 1,
                            ),
                            onDecrement: () => controller.updateDeckCardCount(
                              item.deckCard.id!,
                              item.deckCard.count - 1,
                            ),
                            onRemove: () => controller
                                .removeCardFromDeck(item.deckCard.id!),
                          );
                        },
                      ),
              ),
            ],
          );
        },
      ),
    );
  }
}

/// デッキ上部の集計表示（合計枚数・種類数・所持不足）。
class _DeckSummary extends StatelessWidget {
  final GameType gameType;
  final int totalCount;
  final int kindCount;
  final int shortageCount;

  const _DeckSummary({
    required this.gameType,
    required this.totalCount,
    required this.kindCount,
    required this.shortageCount,
  });

  @override
  Widget build(BuildContext context) {
    return Container(
      width: double.infinity,
      padding: const EdgeInsets.all(AppSizes.spacingMd),
      color: AppColors.surface,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              GameTypeBadge(type: gameType),
              const Spacer(),
              Text('$totalCount枚', style: AppTextStyles.heading2),
            ],
          ),
          const SizedBox(height: AppSizes.spacingXs),
          Row(
            children: [
              Text('$kindCount種類', style: AppTextStyles.caption),
              if (shortageCount > 0) ...[
                const SizedBox(width: AppSizes.spacingSm),
                const Icon(
                  Icons.warning_amber_rounded,
                  size: AppSizes.iconSm,
                  color: AppColors.danger,
                ),
                const SizedBox(width: 2),
                Text(
                  '所持枚数が足りないカード $shortageCount種類',
                  style:
                      AppTextStyles.caption.copyWith(color: AppColors.danger),
                ),
              ],
            ],
          ),
        ],
      ),
    );
  }
}
