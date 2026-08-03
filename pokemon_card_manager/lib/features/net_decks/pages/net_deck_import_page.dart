import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../../core/constants/app_colors.dart';
import '../../../core/constants/app_sizes.dart';
import '../../../core/constants/app_text_styles.dart';
import '../../../core/constants/game_types.dart';
import '../../../router/app_router.dart';
import '../../../ui/components/app_button.dart';
import '../../../ui/components/app_card.dart';
import '../../../ui/components/app_input.dart';
import '../../../ui/components/fade_slide_in.dart';
import '../../../ui/components/game_type_selector.dart';
import '../controllers/net_deck_controller.dart';
import '../widgets/net_deck_card_item.dart';

/// ネットデッキ取り込みページ。URL入力→HTML解析→プレビュー→保存を行う。
/// 過去に取り込んだネットデッキの一覧もあわせて表示する。
class NetDeckImportPage extends StatefulWidget {
  const NetDeckImportPage({super.key});

  @override
  State<NetDeckImportPage> createState() => _NetDeckImportPageState();
}

class _NetDeckImportPageState extends State<NetDeckImportPage> {
  final TextEditingController _urlController = TextEditingController();

  /// 所持枚数の照合対象となるゲーム。別ゲームの同名カードと取り違えないよう
  /// 取得前に選んでもらう。
  GameType _gameType = GameType.pokemon;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      context.read<NetDeckController>().loadNetDecks();
    });
  }

  @override
  void dispose() {
    _urlController.dispose();
    super.dispose();
  }

  Future<void> _fetch() async {
    final url = _urlController.text.trim();
    if (url.isEmpty) return;
    await context
        .read<NetDeckController>()
        .fetchAndParse(url, gameType: _gameType);
  }

  Future<void> _save() async {
    final controller = context.read<NetDeckController>();
    final nameController = TextEditingController();
    final name = await showDialog<String>(
      context: context,
      builder: (context) => AlertDialog(
        title: const Text('ネットデッキを保存'),
        content: AppInput(
          label: 'デッキ名',
          controller: nameController,
          hintText: '例: 大会優勝デッキ',
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.of(context).pop(),
            child: const Text('キャンセル'),
          ),
          TextButton(
            onPressed: () =>
                Navigator.of(context).pop(nameController.text.trim()),
            child: const Text('保存'),
          ),
        ],
      ),
    );
    if (name != null && name.isNotEmpty && mounted) {
      final saved = await controller.savePreviewAsNetDeck(name: name);
      _urlController.clear();
      if (saved != null && mounted) {
        Navigator.of(context)
            .pushNamed(AppRoutes.netDeckDetail, arguments: saved.id);
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    return Consumer<NetDeckController>(
      builder: (context, controller, _) {
        return ListView(
          padding: const EdgeInsets.all(AppSizes.spacingMd),
          children: [
            AppCard(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  const Text('ネットデッキを取り込む', style: AppTextStyles.heading3),
                  const SizedBox(height: AppSizes.spacingSm),
                  AppInput(
                    label: 'デッキ紹介ページのURL',
                    controller: _urlController,
                    hintText: 'https://example.com/decks/123',
                    keyboardType: TextInputType.url,
                  ),
                  const SizedBox(height: AppSizes.spacingMd),
                  GameTypeSelector(
                    selected: _gameType,
                    onChanged: (value) => setState(() => _gameType = value),
                  ),
                  const SizedBox(height: AppSizes.spacingMd),
                  AppButton(
                    label: controller.isFetching ? '取得中...' : '取得する',
                    onPressed: controller.isFetching ? null : _fetch,
                  ),
                  if (controller.errorMessage != null) ...[
                    const SizedBox(height: AppSizes.spacingSm),
                    Text(
                      controller.errorMessage!,
                      style: AppTextStyles.caption
                          .copyWith(color: AppColors.danger),
                    ),
                  ],
                ],
              ),
            ),
            if (controller.previewCards.isNotEmpty) ...[
              const SizedBox(height: AppSizes.spacingMd),
              Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  Text(
                    'プレビュー（不足 ${controller.shortageCount} 種類）',
                    style: AppTextStyles.heading3,
                  ),
                  AppButton(label: '保存', expand: false, onPressed: _save),
                ],
              ),
              const SizedBox(height: AppSizes.spacingSm),
              for (var i = 0; i < controller.previewCards.length; i++)
                NetDeckCardItem(status: controller.previewCards[i], index: i),
            ],
            const SizedBox(height: AppSizes.spacingLg),
            const Text('保存済みのネットデッキ', style: AppTextStyles.heading3),
            const SizedBox(height: AppSizes.spacingSm),
            if (controller.isLoadingList)
              const Center(child: CircularProgressIndicator())
            else if (controller.netDecks.isEmpty)
              Text(
                'まだ取り込んだネットデッキがありません。',
                style:
                    AppTextStyles.body.copyWith(color: AppColors.textSecondary),
              )
            else
              for (var i = 0; i < controller.netDecks.length; i++)
                FadeSlideIn(
                  index: i,
                  child: Padding(
                    padding: const EdgeInsets.only(bottom: AppSizes.spacingSm),
                    child: AppCard(
                      onTap: () => Navigator.of(context).pushNamed(
                        AppRoutes.netDeckDetail,
                        arguments: controller.netDecks[i].id,
                      ),
                      child: Row(
                        children: [
                          const Icon(Icons.public, color: AppColors.primary),
                          const SizedBox(width: AppSizes.spacingMd),
                          Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              mainAxisSize: MainAxisSize.min,
                              children: [
                                Text(
                                  controller.netDecks[i].name,
                                  style: AppTextStyles.bodyBold,
                                  maxLines: 1,
                                  overflow: TextOverflow.ellipsis,
                                ),
                                const SizedBox(height: AppSizes.spacingXs),
                                GameTypeBadge(
                                  type: GameType.fromId(
                                    controller.netDecks[i].gameType,
                                  ),
                                ),
                              ],
                            ),
                          ),
                          const Icon(Icons.chevron_right,
                              color: AppColors.textSecondary),
                        ],
                      ),
                    ),
                  ),
                ),
          ],
        );
      },
    );
  }
}
