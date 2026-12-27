import 'dart:io';

import 'package:flutter/material.dart';

import '../../../core/constants/app_colors.dart';
import '../../../core/constants/app_sizes.dart';
import '../../../core/constants/app_text_styles.dart';
import '../../../data/models/deck_card.dart';
import '../../../ui/components/animated_count.dart';
import '../../../ui/components/app_card.dart';
import '../../../ui/components/fade_slide_in.dart';

/// デッキ編集画面で表示する、カードごとの採用枚数調整行。
///
/// カード名が長くても崩れないよう、名前と枚数調整を上下2段に分けて配置する。
class DeckCardItem extends StatelessWidget {
  final DeckCardWithCard item;
  final int index;
  final VoidCallback onIncrement;
  final VoidCallback onDecrement;
  final VoidCallback onRemove;

  const DeckCardItem({
    super.key,
    required this.item,
    this.index = 0,
    required this.onIncrement,
    required this.onDecrement,
    required this.onRemove,
  });

  @override
  Widget build(BuildContext context) {
    final count = item.deckCard.count;
    final isOverOwned = count > item.ownedCount;

    return FadeSlideIn(
      index: index,
      child: Padding(
        padding: const EdgeInsets.only(bottom: AppSizes.spacingSm),
        child: AppCard(
          padding: const EdgeInsets.all(AppSizes.spacingSm),
          child: Row(
            crossAxisAlignment: CrossAxisAlignment.center,
            children: [
              _Thumbnail(imagePath: item.imagePath),
              const SizedBox(width: AppSizes.spacingMd),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Text(
                      item.cardName.isEmpty ? '(名称未設定)' : item.cardName,
                      style: AppTextStyles.bodyBold,
                      maxLines: 2,
                      overflow: TextOverflow.ellipsis,
                    ),
                    const SizedBox(height: AppSizes.spacingXs),
                    Row(
                      children: [
                        if (isOverOwned)
                          const Icon(
                            Icons.warning_amber_rounded,
                            size: AppSizes.iconSm,
                            color: AppColors.danger,
                          ),
                        Flexible(
                          child: Text(
                            '所持 ${item.ownedCount}枚',
                            style: AppTextStyles.caption.copyWith(
                              color: isOverOwned
                                  ? AppColors.danger
                                  : AppColors.textSecondary,
                            ),
                            overflow: TextOverflow.ellipsis,
                          ),
                        ),
                      ],
                    ),
                  ],
                ),
              ),
              const SizedBox(width: AppSizes.spacingSm),
              _CountStepper(
                count: count,
                onIncrement: onIncrement,
                onDecrement: onDecrement,
              ),
              IconButton(
                icon: const Icon(Icons.close, size: AppSizes.iconSm),
                color: AppColors.textSecondary,
                visualDensity: VisualDensity.compact,
                tooltip: 'デッキから外す',
                onPressed: onRemove,
              ),
            ],
          ),
        ),
      ),
    );
  }
}

/// 枚数の増減コントロール。タップ領域を確保しつつ横幅を抑える。
class _CountStepper extends StatelessWidget {
  final int count;
  final VoidCallback onIncrement;
  final VoidCallback onDecrement;

  const _CountStepper({
    required this.count,
    required this.onIncrement,
    required this.onDecrement,
  });

  @override
  Widget build(BuildContext context) {
    return Container(
      decoration: BoxDecoration(
        color: AppColors.background,
        borderRadius: BorderRadius.circular(AppSizes.radiusLg),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          _StepButton(icon: Icons.remove, onTap: onDecrement),
          SizedBox(
            width: 28,
            child: Center(child: AnimatedCount(count: count)),
          ),
          _StepButton(icon: Icons.add, onTap: onIncrement),
        ],
      ),
    );
  }
}

class _StepButton extends StatelessWidget {
  final IconData icon;
  final VoidCallback onTap;

  const _StepButton({required this.icon, required this.onTap});

  @override
  Widget build(BuildContext context) {
    return InkWell(
      onTap: onTap,
      customBorder: const CircleBorder(),
      child: Padding(
        padding: const EdgeInsets.all(AppSizes.spacingSm),
        child: Icon(icon, size: AppSizes.iconSm, color: AppColors.primary),
      ),
    );
  }
}

class _Thumbnail extends StatelessWidget {
  final String? imagePath;

  const _Thumbnail({this.imagePath});

  @override
  Widget build(BuildContext context) {
    final hasImage = imagePath != null && imagePath!.isNotEmpty;
    return ClipRRect(
      borderRadius: BorderRadius.circular(AppSizes.radiusSm),
      child: SizedBox(
        width: 36,
        height: 50,
        child: hasImage
            ? Image.file(
                File(imagePath!),
                fit: BoxFit.cover,
                // 小さく表示するのでデコードも縮小し、メモリ使用を抑える。
                cacheWidth: 108,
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
