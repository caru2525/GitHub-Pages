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
    final overOwned = count > item.ownedCount;

    return FadeSlideIn(
      index: index,
      child: Padding(
        padding: const EdgeInsets.only(bottom: AppSizes.spacingSm),
        child: AppCard(
          child: Row(
            children: [
              _Thumbnail(imagePath: item.imagePath),
              const SizedBox(width: AppSizes.spacingMd),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      item.cardName,
                      style: AppTextStyles.bodyBold,
                      overflow: TextOverflow.ellipsis,
                    ),
                    const SizedBox(height: AppSizes.spacingXs),
                    Text(
                      '所持: ${item.ownedCount}枚',
                      style: AppTextStyles.caption.copyWith(
                        color: overOwned
                            ? AppColors.danger
                            : AppColors.textSecondary,
                      ),
                    ),
                  ],
                ),
              ),
              IconButton(
                icon: const Icon(Icons.remove_circle_outline),
                color: AppColors.primary,
                onPressed: onDecrement,
              ),
              SizedBox(
                  width: 28, child: Center(child: AnimatedCount(count: count))),
              IconButton(
                icon: const Icon(Icons.add_circle_outline),
                color: AppColors.primary,
                onPressed: onIncrement,
              ),
              IconButton(
                icon: const Icon(Icons.close, size: AppSizes.iconSm),
                color: AppColors.textSecondary,
                onPressed: onRemove,
              ),
            ],
          ),
        ),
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
        width: AppSizes.cardImageWidth * 0.45,
        height: AppSizes.cardImageHeight * 0.45,
        child: hasImage
            ? Image.file(
                File(imagePath!),
                fit: BoxFit.cover,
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
      child: const Icon(Icons.image_not_supported_outlined,
          color: AppColors.textSecondary, size: AppSizes.iconSm),
    );
  }
}
