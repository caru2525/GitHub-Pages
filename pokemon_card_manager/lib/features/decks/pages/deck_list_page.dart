import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../../core/constants/app_colors.dart';
import '../../../core/constants/app_sizes.dart';
import '../../../core/constants/app_text_styles.dart';
import '../../../core/constants/game_types.dart';
import '../../../data/models/deck.dart';
import '../../../router/app_router.dart';
import '../../../ui/components/app_button.dart';
import '../../../ui/components/app_card.dart';
import '../../../ui/components/app_input.dart';
import '../../../ui/components/fade_slide_in.dart';
import '../../../ui/components/game_type_selector.dart';
import '../controllers/deck_controller.dart';

/// デッキ一覧ページ。デッキの新規作成・複製・削除・編集への遷移を行う。
class DeckListPage extends StatefulWidget {
  const DeckListPage({super.key});

  @override
  State<DeckListPage> createState() => _DeckListPageState();
}

class _DeckListPageState extends State<DeckListPage> {
  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      context.read<DeckController>().loadDecks();
    });
  }

  Future<void> _createDeck() async {
    final result = await showDialog<_NewDeckResult>(
      context: context,
      builder: (context) => const _CreateDeckDialog(),
    );
    if (result == null || !mounted) return;

    final deck = await context.read<DeckController>().createDeck(
          result.name,
          gameType: result.gameType,
        );
    if (!mounted) return;
    Navigator.of(context).pushNamed(AppRoutes.deckEdit, arguments: deck.id);
  }

  Future<void> _confirmDelete(DeckModel deck) async {
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (context) => AlertDialog(
        title: const Text('デッキを削除'),
        content: Text('「${deck.name}」を削除しますか？'),
        actions: [
          TextButton(
            onPressed: () => Navigator.of(context).pop(false),
            child: const Text('キャンセル'),
          ),
          TextButton(
            onPressed: () => Navigator.of(context).pop(true),
            child: const Text('削除', style: TextStyle(color: AppColors.danger)),
          ),
        ],
      ),
    );
    if (confirmed == true && mounted) {
      await context.read<DeckController>().deleteDeck(deck);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Column(
      children: [
        Padding(
          padding: const EdgeInsets.all(AppSizes.spacingMd),
          child: AppButton(
            label: '新しいデッキを作成',
            icon: Icons.add,
            onPressed: _createDeck,
          ),
        ),
        Expanded(
          child: Consumer<DeckController>(
            builder: (context, controller, _) {
              if (controller.isLoading && controller.decks.isEmpty) {
                return const Center(child: CircularProgressIndicator());
              }
              if (controller.decks.isEmpty) {
                return const _EmptyState();
              }
              return ListView.builder(
                padding:
                    const EdgeInsets.symmetric(horizontal: AppSizes.spacingMd),
                itemCount: controller.decks.length,
                itemBuilder: (context, index) {
                  final deck = controller.decks[index];
                  return FadeSlideIn(
                    index: index,
                    child: Padding(
                      padding:
                          const EdgeInsets.only(bottom: AppSizes.spacingSm),
                      child: AppCard(
                        onTap: () => Navigator.of(context).pushNamed(
                          AppRoutes.deckEdit,
                          arguments: deck.id,
                        ),
                        child: Row(
                          children: [
                            const Icon(Icons.dashboard_customize,
                                color: AppColors.primary,
                                size: AppSizes.iconLg),
                            const SizedBox(width: AppSizes.spacingMd),
                            Expanded(
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Text(
                                    deck.name,
                                    style: AppTextStyles.heading3,
                                    maxLines: 1,
                                    overflow: TextOverflow.ellipsis,
                                  ),
                                  const SizedBox(height: AppSizes.spacingXs),
                                  GameTypeBadge(
                                    type: GameType.fromId(deck.gameType),
                                  ),
                                ],
                              ),
                            ),
                            PopupMenuButton<String>(
                              onSelected: (value) async {
                                if (value == 'duplicate') {
                                  await context
                                      .read<DeckController>()
                                      .duplicateDeck(deck);
                                } else if (value == 'delete') {
                                  await _confirmDelete(deck);
                                }
                              },
                              itemBuilder: (context) => const [
                                PopupMenuItem(
                                    value: 'duplicate', child: Text('複製')),
                                PopupMenuItem(
                                    value: 'delete', child: Text('削除')),
                              ],
                            ),
                          ],
                        ),
                      ),
                    ),
                  );
                },
              );
            },
          ),
        ),
      ],
    );
  }
}

/// デッキ作成ダイアログの入力結果。
class _NewDeckResult {
  final String name;
  final GameType gameType;

  const _NewDeckResult(this.name, this.gameType);
}

/// デッキ名とゲーム種別を入力する新規作成ダイアログ。
///
/// ゲーム種別はここで確定し、以降このデッキには同じゲームのカードだけを
/// 追加できるようにする。
class _CreateDeckDialog extends StatefulWidget {
  const _CreateDeckDialog();

  @override
  State<_CreateDeckDialog> createState() => _CreateDeckDialogState();
}

class _CreateDeckDialogState extends State<_CreateDeckDialog> {
  final TextEditingController _nameController = TextEditingController();
  GameType _gameType = GameType.pokemon;

  @override
  void dispose() {
    _nameController.dispose();
    super.dispose();
  }

  void _submit() {
    final name = _nameController.text.trim();
    if (name.isEmpty) return;
    Navigator.of(context).pop(_NewDeckResult(name, _gameType));
  }

  @override
  Widget build(BuildContext context) {
    return AlertDialog(
      title: const Text('新しいデッキ'),
      content: SingleChildScrollView(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            AppInput(
              label: 'デッキ名',
              controller: _nameController,
              hintText: '例: 炎タイプデッキ',
            ),
            const SizedBox(height: AppSizes.spacingMd),
            GameTypeSelector(
              selected: _gameType,
              onChanged: (value) => setState(() => _gameType = value),
            ),
          ],
        ),
      ),
      actions: [
        TextButton(
          onPressed: () => Navigator.of(context).pop(),
          child: const Text('キャンセル'),
        ),
        TextButton(onPressed: _submit, child: const Text('作成')),
      ],
    );
  }
}

class _EmptyState extends StatelessWidget {
  const _EmptyState();

  @override
  Widget build(BuildContext context) {
    return Center(
      child: Padding(
        padding: const EdgeInsets.all(AppSizes.spacingLg),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            const Icon(Icons.dashboard_customize_outlined,
                size: 64, color: AppColors.textSecondary),
            const SizedBox(height: AppSizes.spacingMd),
            Text(
              'デッキがまだありません。\n「新しいデッキを作成」から始めましょう。',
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
