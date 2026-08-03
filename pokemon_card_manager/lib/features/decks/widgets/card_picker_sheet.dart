import 'dart:async';
import 'dart:io';

import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../../core/constants/app_colors.dart';
import '../../../core/constants/app_sizes.dart';
import '../../../core/constants/app_text_styles.dart';
import '../../../core/constants/game_types.dart';
import '../../../data/models/card.dart';
import '../../../ui/components/app_input.dart';
import '../../../ui/components/game_type_selector.dart';
import '../../cards/controllers/card_controller.dart';

/// デッキへ追加するカードを選ぶボトムシート。
///
/// デッキと同じゲーム種別のカードだけを対象にし、カード名で検索できる。
/// 各行はサムネイル・カード名・所持枚数で構成し、既にデッキへ入っている
/// 枚数も表示する。
class CardPickerSheet extends StatefulWidget {
  final GameType gameType;

  /// カードIDごとの現在のデッキ採用枚数。
  final Map<int, int> deckCounts;

  final ValueChanged<CardModel> onSelected;

  const CardPickerSheet({
    super.key,
    required this.gameType,
    required this.deckCounts,
    required this.onSelected,
  });

  @override
  State<CardPickerSheet> createState() => _CardPickerSheetState();
}

class _CardPickerSheetState extends State<CardPickerSheet> {
  final TextEditingController _searchController = TextEditingController();
  Timer? _searchDebounce;

  List<CardModel> _cards = [];
  bool _isLoading = true;

  static const Duration _debounceDuration = Duration(milliseconds: 250);

  @override
  void initState() {
    super.initState();
    _load();
  }

  @override
  void dispose() {
    _searchDebounce?.cancel();
    _searchController.dispose();
    super.dispose();
  }

  Future<void> _load() async {
    final controller = context.read<CardController>();
    final cards = await controller.findCardsForPicker(
      gameType: widget.gameType,
      searchQuery: _searchController.text.trim(),
    );
    if (!mounted) return;
    setState(() {
      _cards = cards;
      _isLoading = false;
    });
  }

  void _onSearchChanged(String _) {
    _searchDebounce?.cancel();
    _searchDebounce = Timer(_debounceDuration, () {
      if (mounted) _load();
    });
  }

  @override
  Widget build(BuildContext context) {
    return DraggableScrollableSheet(
      initialChildSize: 0.75,
      minChildSize: 0.4,
      maxChildSize: 0.95,
      expand: false,
      builder: (context, scrollController) {
        return Column(
          children: [
            const SizedBox(height: AppSizes.spacingSm),
            // ドラッグ用のつまみ。
            Container(
              width: 40,
              height: 4,
              decoration: BoxDecoration(
                color: AppColors.border,
                borderRadius: BorderRadius.circular(2),
              ),
            ),
            Padding(
              padding: const EdgeInsets.fromLTRB(
                AppSizes.spacingMd,
                AppSizes.spacingMd,
                AppSizes.spacingMd,
                AppSizes.spacingSm,
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    children: [
                      const Text('カードを追加', style: AppTextStyles.heading3),
                      const SizedBox(width: AppSizes.spacingSm),
                      GameTypeBadge(type: widget.gameType),
                    ],
                  ),
                  const SizedBox(height: AppSizes.spacingSm),
                  AppInput(
                    label: 'カードを検索',
                    controller: _searchController,
                    hintText: 'カード名で検索',
                    suffixIcon: const Icon(
                      Icons.search,
                      color: AppColors.textSecondary,
                    ),
                    onChanged: _onSearchChanged,
                  ),
                ],
              ),
            ),
            Expanded(child: _buildList(scrollController)),
          ],
        );
      },
    );
  }

  Widget _buildList(ScrollController scrollController) {
    if (_isLoading) {
      return const Center(child: CircularProgressIndicator());
    }
    if (_cards.isEmpty) {
      return Center(
        child: Padding(
          padding: const EdgeInsets.all(AppSizes.spacingLg),
          child: Text(
            _searchController.text.trim().isEmpty
                ? '${widget.gameType.label}のカードがまだ登録されていません。\n'
                    'カード一覧から読み取って登録しましょう。'
                : '条件に合うカードが見つかりませんでした。',
            textAlign: TextAlign.center,
            style: AppTextStyles.body.copyWith(color: AppColors.textSecondary),
          ),
        ),
      );
    }

    return ListView.separated(
      controller: scrollController,
      padding: const EdgeInsets.fromLTRB(
        AppSizes.spacingMd,
        0,
        AppSizes.spacingMd,
        AppSizes.spacingLg,
      ),
      itemCount: _cards.length,
      separatorBuilder: (_, __) => const Divider(height: 1),
      itemBuilder: (context, index) {
        final card = _cards[index];
        final inDeck = widget.deckCounts[card.id] ?? 0;
        return _PickerRow(
          card: card,
          inDeckCount: inDeck,
          onTap: () {
            widget.onSelected(card);
            Navigator.of(context).pop();
          },
        );
      },
    );
  }
}

/// カード選択シートの1行。行全体をタップで追加できるようにする。
class _PickerRow extends StatelessWidget {
  final CardModel card;
  final int inDeckCount;
  final VoidCallback onTap;

  const _PickerRow({
    required this.card,
    required this.inDeckCount,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    return InkWell(
      onTap: onTap,
      child: Padding(
        padding: const EdgeInsets.symmetric(vertical: AppSizes.spacingSm),
        child: Row(
          children: [
            _Thumbnail(imagePath: card.imagePath),
            const SizedBox(width: AppSizes.spacingMd),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                mainAxisSize: MainAxisSize.min,
                children: [
                  Text(
                    card.name.isEmpty ? '(名称未設定)' : card.name,
                    style: AppTextStyles.bodyBold,
                    maxLines: 2,
                    overflow: TextOverflow.ellipsis,
                  ),
                  const SizedBox(height: AppSizes.spacingXs),
                  Text(
                    inDeckCount > 0
                        ? '所持 ${card.count}枚 ・ デッキに $inDeckCount枚'
                        : '所持 ${card.count}枚',
                    style: AppTextStyles.caption,
                  ),
                ],
              ),
            ),
            const SizedBox(width: AppSizes.spacingSm),
            const Icon(Icons.add_circle, color: AppColors.primary),
          ],
        ),
      ),
    );
  }
}

/// カードのサムネイル。画像が無い場合はプレースホルダを表示する。
class _Thumbnail extends StatelessWidget {
  final String? imagePath;

  const _Thumbnail({this.imagePath});

  @override
  Widget build(BuildContext context) {
    final hasImage = imagePath != null && imagePath!.isNotEmpty;
    return ClipRRect(
      borderRadius: BorderRadius.circular(AppSizes.radiusSm),
      child: SizedBox(
        width: 40,
        height: 56,
        child: hasImage
            ? Image.file(
                File(imagePath!),
                fit: BoxFit.cover,
                // 一覧では小さく表示するため、デコードも縮小して行う。
                cacheWidth: 120,
                errorBuilder: (_, __, ___) => const _PlaceholderThumbnail(),
              )
            : const _PlaceholderThumbnail(),
      ),
    );
  }
}

class _PlaceholderThumbnail extends StatelessWidget {
  const _PlaceholderThumbnail();

  @override
  Widget build(BuildContext context) {
    return Container(
      color: AppColors.background,
      alignment: Alignment.center,
      child: const Icon(
        Icons.image_not_supported_outlined,
        color: AppColors.textSecondary,
        size: AppSizes.iconSm,
      ),
    );
  }
}
