import 'package:flutter/material.dart';

import '../../core/constants/app_colors.dart';
import '../../core/constants/app_sizes.dart';

/// ネットデッキの不足カードを示す、赤枠フェードインのコンテナ。
class ShortageContainer extends StatefulWidget {
  final Widget child;
  final bool isShort;
  final EdgeInsetsGeometry padding;

  const ShortageContainer({
    super.key,
    required this.child,
    required this.isShort,
    this.padding = const EdgeInsets.all(AppSizes.spacingMd),
  });

  @override
  State<ShortageContainer> createState() => _ShortageContainerState();
}

class _ShortageContainerState extends State<ShortageContainer> {
  @override
  Widget build(BuildContext context) {
    return AnimatedContainer(
      duration: AppDurations.shortageFade,
      curve: Curves.easeIn,
      padding: widget.padding,
      decoration: BoxDecoration(
        color:
            widget.isShort ? AppColors.shortageBackground : AppColors.surface,
        borderRadius: BorderRadius.circular(AppSizes.radiusMd),
        border: Border.all(
          color: widget.isShort ? AppColors.shortage : Colors.transparent,
          width: widget.isShort ? 1.5 : 0,
        ),
      ),
      child: widget.child,
    );
  }
}
