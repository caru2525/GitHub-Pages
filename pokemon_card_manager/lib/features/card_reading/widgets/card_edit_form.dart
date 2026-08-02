import 'package:flutter/material.dart';

import '../../../core/constants/app_sizes.dart';
import '../../../ui/components/animated_count.dart';
import '../../../ui/components/app_input.dart';

/// カード情報の編集フォーム（新規登録・既存編集の両方で使用）。
class CardEditForm extends StatelessWidget {
  final TextEditingController nameController;
  final TextEditingController numberController;
  final TextEditingController gameTypeController;
  final TextEditingController typeController;
  final TextEditingController rarityController;
  final TextEditingController textController;
  final int count;
  final ValueChanged<int> onCountChanged;

  const CardEditForm({
    super.key,
    required this.nameController,
    required this.numberController,
    required this.gameTypeController,
    required this.typeController,
    required this.rarityController,
    required this.textController,
    required this.count,
    required this.onCountChanged,
  });

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        AppInput(
          label: 'カード名',
          controller: nameController,
          hintText: '例: ピカチュウ',
          validator: (value) =>
              (value == null || value.trim().isEmpty) ? 'カード名を入力してください' : null,
        ),
        const SizedBox(height: AppSizes.spacingMd),
        Row(
          children: [
            Expanded(
              child: AppInput(
                label: 'カード番号',
                controller: numberController,
                hintText: '例: 025/078',
              ),
            ),
            const SizedBox(width: AppSizes.spacingMd),
            Expanded(
              child: AppInput(
                label: 'レアリティ',
                controller: rarityController,
                hintText: '例: RR',
              ),
            ),
          ],
        ),
        const SizedBox(height: AppSizes.spacingMd),
        Row(
          children: [
            Expanded(
              child: AppInput(
                label: 'ゲーム種別',
                controller: gameTypeController,
                hintText: '例: ポケモンカード',
              ),
            ),
            const SizedBox(width: AppSizes.spacingMd),
            Expanded(
              child: AppInput(
                label: '種類',
                controller: typeController,
                hintText: '例: たね',
              ),
            ),
          ],
        ),
        const SizedBox(height: AppSizes.spacingMd),
        AppInput(
          label: '効果テキスト',
          controller: textController,
          hintText: 'カードの効果テキスト',
          maxLines: 5,
        ),
        const SizedBox(height: AppSizes.spacingMd),
        Row(
          mainAxisAlignment: MainAxisAlignment.spaceBetween,
          children: [
            const Text('所持枚数'),
            Row(
              children: [
                IconButton(
                  icon: const Icon(Icons.remove_circle_outline),
                  onPressed:
                      count <= 0 ? null : () => onCountChanged(count - 1),
                ),
                SizedBox(
                    width: 32,
                    child: Center(child: AnimatedCount(count: count))),
                IconButton(
                  icon: const Icon(Icons.add_circle_outline),
                  onPressed: () => onCountChanged(count + 1),
                ),
              ],
            ),
          ],
        ),
      ],
    );
  }
}
