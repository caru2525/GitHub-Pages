import 'package:flutter/material.dart';

import '../../core/constants/app_sizes.dart';
import '../../core/constants/app_text_styles.dart';

/// 枚数変更時に数字が上下にスライドするアニメーション付きテキスト。
class AnimatedCount extends StatelessWidget {
  final int count;
  final TextStyle? style;

  const AnimatedCount({super.key, required this.count, this.style});

  @override
  Widget build(BuildContext context) {
    return AnimatedSwitcher(
      duration: AppDurations.countSlide,
      transitionBuilder: (child, animation) {
        final isIncoming = child.key == ValueKey(count);
        final offsetTween = Tween<Offset>(
          begin: Offset(0, isIncoming ? 0.6 : -0.6),
          end: Offset.zero,
        );
        return ClipRect(
          child: SlideTransition(
            position: offsetTween.animate(animation),
            child: FadeTransition(opacity: animation, child: child),
          ),
        );
      },
      child: Text(
        '$count',
        key: ValueKey(count),
        style: style ?? AppTextStyles.count,
      ),
    );
  }
}
