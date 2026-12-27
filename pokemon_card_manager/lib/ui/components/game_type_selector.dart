import 'package:flutter/material.dart';

import '../../core/constants/app_colors.dart';
import '../../core/constants/app_sizes.dart';
import '../../core/constants/app_text_styles.dart';
import '../../core/constants/game_types.dart';

/// ゲーム種別を1つ選ぶためのチップ列（登録・編集画面用）。
class GameTypeSelector extends StatelessWidget {
  final GameType selected;
  final ValueChanged<GameType> onChanged;
  final String label;

  const GameTypeSelector({
    super.key,
    required this.selected,
    required this.onChanged,
    this.label = 'ゲーム種別',
  });

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(label, style: AppTextStyles.caption),
        const SizedBox(height: AppSizes.spacingXs),
        Wrap(
          spacing: AppSizes.spacingSm,
          runSpacing: AppSizes.spacingSm,
          children: [
            for (final type in GameType.selectable)
              _GameChip(
                type: type,
                isSelected: type == selected,
                onTap: () => onChanged(type),
              ),
          ],
        ),
      ],
    );
  }
}

/// カード一覧をゲーム種別で絞り込むためのフィルタ列。
///
/// [selected] が null のときは「すべて」を選択している状態。
class GameTypeFilterBar extends StatelessWidget {
  final GameType? selected;
  final ValueChanged<GameType?> onChanged;

  /// 絞り込み候補。所持カードが存在する種別だけを渡すと使いやすい。
  final List<GameType> available;

  const GameTypeFilterBar({
    super.key,
    required this.selected,
    required this.onChanged,
    required this.available,
  });

  @override
  Widget build(BuildContext context) {
    if (available.isEmpty) return const SizedBox.shrink();

    return SizedBox(
      height: 40,
      child: ListView(
        scrollDirection: Axis.horizontal,
        padding: const EdgeInsets.symmetric(horizontal: AppSizes.spacingMd),
        children: [
          _FilterChipButton(
            label: 'すべて',
            color: AppColors.primary,
            isSelected: selected == null,
            onTap: () => onChanged(null),
          ),
          for (final type in available) ...[
            const SizedBox(width: AppSizes.spacingSm),
            _FilterChipButton(
              label: type.shortLabel,
              color: type.color,
              isSelected: selected == type,
              onTap: () => onChanged(type),
            ),
          ],
        ],
      ),
    );
  }
}

class _GameChip extends StatelessWidget {
  final GameType type;
  final bool isSelected;
  final VoidCallback onTap;

  const _GameChip({
    required this.type,
    required this.isSelected,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    return _FilterChipButton(
      label: type.label,
      color: type.color,
      isSelected: isSelected,
      onTap: onTap,
    );
  }
}

class _FilterChipButton extends StatelessWidget {
  final String label;
  final Color color;
  final bool isSelected;
  final VoidCallback onTap;

  const _FilterChipButton({
    required this.label,
    required this.color,
    required this.isSelected,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    return Material(
      color: Colors.transparent,
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(AppSizes.radiusLg),
        child: AnimatedContainer(
          duration: const Duration(milliseconds: 150),
          padding: const EdgeInsets.symmetric(
            horizontal: AppSizes.spacingMd,
            vertical: AppSizes.spacingSm,
          ),
          decoration: BoxDecoration(
            color: isSelected ? color : AppColors.surface,
            borderRadius: BorderRadius.circular(AppSizes.radiusLg),
            border: Border.all(color: isSelected ? color : AppColors.border),
          ),
          alignment: Alignment.center,
          child: Text(
            label,
            style: AppTextStyles.caption.copyWith(
              color:
                  isSelected ? AppColors.textOnPrimary : AppColors.textPrimary,
              fontWeight: isSelected ? FontWeight.bold : FontWeight.normal,
            ),
          ),
        ),
      ),
    );
  }
}

/// ゲーム種別を示す小さなバッジ（カード一覧などで使用）。
class GameTypeBadge extends StatelessWidget {
  final GameType type;

  const GameTypeBadge({super.key, required this.type});

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
      decoration: BoxDecoration(
        color: type.color.withOpacity(0.12),
        borderRadius: BorderRadius.circular(AppSizes.radiusSm),
        border: Border.all(color: type.color),
      ),
      child: Text(
        type.shortLabel,
        style: AppTextStyles.caption.copyWith(
          color: type.color,
          fontWeight: FontWeight.bold,
        ),
      ),
    );
  }
}
