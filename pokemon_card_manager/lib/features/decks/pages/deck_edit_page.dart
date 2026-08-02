import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../../core/constants/app_colors.dart';
import '../../../core/constants/app_sizes.dart';
import '../../../core/constants/app_text_styles.dart';
import '../../../data/models/card.dart';
import '../../../data/models/deck.dart';
import '../../../ui/components/app_button.dart';
import '../../../ui/components/app_input.dart';
import '../../../ui/layout/app_scaffold.dart';
import '../../cards/controllers/card_controller.dart';
import '../controllers/deck_controller.dart';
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
    await context.read<CardController>().loadCards();
    if (!mounted) return;
    await showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      builder: (context) => _CardPickerSheet(
        onSelected: (card) {
          context.read<DeckController>().addCardToDeck(widget.deckId, card.id!);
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
            icon: const Icon(Icons.edit_outlined), onPressed: _renameDeck),
      ],
      floatingActionButton: FloatingActionButton(
        onPressed: _openCardPicker,
        backgroundColor: AppColors.primary,
        child: const Icon(Icons.add, color: AppColors.textOnPrimary),
      ),
      body: Consumer<DeckController>(
        builder: (context, controller, _) {
          if (controller.isLoadingDeckCards && controller.deckCards.isEmpty) {
            return const Center(child: CircularProgressIndicator());
          }
          return Column(
            children: [
              Padding(
                padding: const EdgeInsets.all(AppSizes.spacingMd),
                child: Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    const Text('合計枚数', style: AppTextStyles.heading3),
                    Text('${controller.totalCardCount}枚',
                        style: AppTextStyles.heading3),
                  ],
                ),
              ),
              Expanded(
                child: controller.deckCards.isEmpty
                    ? Center(
                        child: Text(
                          'カードが追加されていません。\n右下の＋ボタンから追加しましょう。',
                          textAlign: TextAlign.center,
                          style: AppTextStyles.body
                              .copyWith(color: AppColors.textSecondary),
                        ),
                      )
                    : ListView.builder(
                        padding: const EdgeInsets.symmetric(
                            horizontal: AppSizes.spacingMd),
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

class _CardPickerSheet extends StatelessWidget {
  final ValueChanged<CardModel> onSelected;

  const _CardPickerSheet({required this.onSelected});

  @override
  Widget build(BuildContext context) {
    return DraggableScrollableSheet(
      initialChildSize: 0.7,
      minChildSize: 0.4,
      maxChildSize: 0.95,
      expand: false,
      builder: (context, scrollController) {
        return Consumer<CardController>(
          builder: (context, cardController, _) {
            final cards = cardController.cards;
            return Column(
              children: [
                const Padding(
                  padding: EdgeInsets.all(AppSizes.spacingMd),
                  child: Text('カードを追加', style: AppTextStyles.heading3),
                ),
                Expanded(
                  child: cards.isEmpty
                      ? const Center(child: Text('所持カードがありません'))
                      : ListView.builder(
                          controller: scrollController,
                          itemCount: cards.length,
                          itemBuilder: (context, index) {
                            final card = cards[index];
                            return ListTile(
                              title: Text(card.name),
                              subtitle: Text('所持: ${card.count}枚'),
                              trailing: AppButton(
                                label: '追加',
                                expand: false,
                                onPressed: () {
                                  onSelected(card);
                                  Navigator.of(context).pop();
                                },
                              ),
                            );
                          },
                        ),
                ),
              ],
            );
          },
        );
      },
    );
  }
}
