import 'dart:io';

import 'package:flutter/material.dart';

import '../../../core/constants/app_colors.dart';
import '../../../core/constants/app_sizes.dart';
import '../../../core/constants/app_text_styles.dart';
import '../../../core/constants/game_types.dart';
import '../../../data/models/card.dart';
import '../../../ui/components/animated_count.dart';
import '../../../ui/components/app_card.dart';
import '../../../ui/components/fade_slide_in.dart';
import '../../../ui/components/game_type_selector.dart';

/// カード一覧の1行分を表示するウィジェット。
class CardItem extends StatelessWidget {
  final CardModel card;
  final int index;
  final VoidCallback? onTap;

  const CardItem({super.key, required this.card, this.index = 0, this.onTap});

  @override
  Widget build(BuildContext context) {
    return FadeSlideIn(
      index: index,
      child: Padding(
        padding: const EdgeInsets.only(bottom: AppSizes.spacingSm),
        child: AppCard(
          onTap: onTap,
          child: Row(
            children: [
              _Thumbnail(imagePath: card.imagePath),
              const SizedBox(width: AppSizes.spacingMd),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      card.name.isEmpty ? '(名称未設定)' : card.name,
                      style: AppTextStyles.heading3,
                      overflow: TextOverflow.ellipsis,
                    ),
                    const SizedBox(height: AppSizes.spacingXs),
                    // バッジ類は種類が増えると1行に収まらないため折り返す。
                    Wrap(
                      spacing: AppSizes.spacingSm,
                      runSpacing: AppSizes.spacingXs,
                      crossAxisAlignment: WrapCrossAlignment.center,
                      children: [
                        GameTypeBadge(type: GameType.fromId(card.gameType)),
                        if (card.number.isNotEmpty)
                          Text(card.number, style: AppTextStyles.caption),
                        if (card.rarity.isNotEmpty)
                          _RarityBadge(rarity: card.rarity),
                      ],
                    ),
                  ],
                ),
              ),
              const SizedBox(width: AppSizes.spacingSm),
              Column(
                mainAxisAlignment: MainAxisAlignment.center,
                children: [
                  AnimatedCount(count: card.count),
                  const Text('枚', style: AppTextStyles.caption),
                ],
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
        width: AppSizes.cardImageWidth * 0.5,
        height: AppSizes.cardImageHeight * 0.5,
        child: hasImage
            ? Image.file(
                File(imagePath!),
                fit: BoxFit.cover,
                // 一覧のサムネイルは小さいため、フル解像度で復号せず
                // 縮小してメモリ使用量とスクロール負荷を抑える。
                cacheWidth: 200,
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
          color: AppColors.textSecondary, size: AppSizes.iconMd),
    );
  }
}

class _RarityBadge extends StatelessWidget {
  final String rarity;

  const _RarityBadge({required this.rarity});

  @override
  Widget build(BuildContext context) {
    final color = AppColors.rarityColor(rarity);
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
      decoration: BoxDecoration(
        color: color.withOpacity(0.12),
        borderRadius: BorderRadius.circular(AppSizes.radiusSm),
        border: Border.all(color: color),
      ),
      child: Text(
        rarity,
        style: AppTextStyles.caption
            .copyWith(color: color, fontWeight: FontWeight.bold),
      ),
    );
  }
}
