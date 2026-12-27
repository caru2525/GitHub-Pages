import 'package:flutter/material.dart';

import '../../../core/constants/app_colors.dart';
import '../../../core/constants/app_sizes.dart';
import '../../../core/constants/app_text_styles.dart';
import '../../../data/models/net_deck_card.dart';
import '../../../ui/components/fade_slide_in.dart';
import '../../../ui/components/shortage_container.dart';

/// ネットデッキ内のカード1件を表示する行。不足している場合は赤枠フェードインで強調表示する。
class NetDeckCardItem extends StatelessWidget {
  final NetDeckCardWithStatus status;
  final int index;

  const NetDeckCardItem({super.key, required this.status, this.index = 0});

  @override
  Widget build(BuildContext context) {
    final card = status.netDeckCard;
    return FadeSlideIn(
      index: index,
      child: Padding(
        padding: const EdgeInsets.only(bottom: AppSizes.spacingSm),
        child: ShortageContainer(
          isShort: status.isShort,
          child: Row(
            children: [
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(card.cardName, style: AppTextStyles.bodyBold),
                    const SizedBox(height: AppSizes.spacingXs),
                    Text(
                      '必要: ${card.requiredCount}枚 / 所持: ${status.ownedCount}枚',
                      style: AppTextStyles.caption,
                    ),
                  ],
                ),
              ),
              if (status.isShort)
                Container(
                  padding:
                      const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
                  decoration: BoxDecoration(
                    color: AppColors.shortage,
                    borderRadius: BorderRadius.circular(AppSizes.radiusSm),
                  ),
                  child: Text(
                    '不足 ${status.shortage}',
                    style: AppTextStyles.caption.copyWith(
                      color: AppColors.textOnPrimary,
                      fontWeight: FontWeight.bold,
                    ),
                  ),
                )
              else
                const Icon(Icons.check_circle, color: AppColors.success),
            ],
          ),
        ),
      ),
    );
  }
}
