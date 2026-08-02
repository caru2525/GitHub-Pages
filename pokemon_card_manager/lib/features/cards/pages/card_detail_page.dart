import 'dart:io';

import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../../core/constants/app_colors.dart';
import '../../../core/constants/app_sizes.dart';
import '../../../core/constants/app_text_styles.dart';
import '../../../data/models/card.dart';
import '../../../router/app_router.dart';
import '../../../ui/components/animated_count.dart';
import '../../../ui/components/app_card.dart';
import '../../../ui/layout/app_scaffold.dart';
import '../controllers/card_controller.dart';

/// カード詳細・所持枚数管理ページ。
class CardDetailPage extends StatefulWidget {
  final int cardId;

  const CardDetailPage({super.key, required this.cardId});

  @override
  State<CardDetailPage> createState() => _CardDetailPageState();
}

class _CardDetailPageState extends State<CardDetailPage> {
  CardModel? _card;
  bool _loading = true;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    final controller = context.read<CardController>();
    final card = controller.cards.where((c) => c.id == widget.cardId).isNotEmpty
        ? controller.cards.firstWhere((c) => c.id == widget.cardId)
        : await controller.findById(widget.cardId);
    if (!mounted) return;
    setState(() {
      _card = card;
      _loading = false;
    });
  }

  Future<void> _confirmDelete() async {
    final card = _card;
    if (card == null) return;
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (context) => AlertDialog(
        title: const Text('カードを削除'),
        content: Text('「${card.name}」を削除しますか？この操作は取り消せません。'),
        actions: [
          TextButton(
            onPressed: () => Navigator.of(context).pop(false),
            child: const Text('キャンセル'),
          ),
          TextButton(
            onPressed: () => Navigator.of(context).pop(true),
            child: const Text('削除', style: TextStyle(color: AppColors.danger)),
          ),
        ],
      ),
    );
    if (confirmed == true && mounted) {
      await context.read<CardController>().deleteCard(card);
      if (mounted) Navigator.of(context).pop();
    }
  }

  @override
  Widget build(BuildContext context) {
    if (_loading) {
      return const AppScaffold(
        title: 'カード詳細',
        showBackButton: true,
        body: Center(child: CircularProgressIndicator()),
      );
    }

    final card = _card;
    if (card == null) {
      return const AppScaffold(
        title: 'カード詳細',
        showBackButton: true,
        body: Center(child: Text('カードが見つかりませんでした。')),
      );
    }

    return AppScaffold(
      title: card.name.isEmpty ? 'カード詳細' : card.name,
      showBackButton: true,
      actions: [
        IconButton(
          icon: const Icon(Icons.edit_outlined),
          onPressed: () async {
            final updated = await Navigator.of(context).pushNamed(
              AppRoutes.cardEdit,
              arguments: card,
            );
            if (updated == true) _load();
          },
        ),
        IconButton(
          icon: const Icon(Icons.delete_outline, color: AppColors.danger),
          onPressed: _confirmDelete,
        ),
      ],
      body: SingleChildScrollView(
        padding: const EdgeInsets.all(AppSizes.spacingMd),
        child: Column(
          children: [
            _CardImage(imagePath: card.imagePath),
            const SizedBox(height: AppSizes.spacingMd),
            AppCard(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  _InfoRow(label: '番号', value: card.number),
                  _InfoRow(label: 'ゲーム', value: card.gameType),
                  _InfoRow(label: '種類', value: card.type),
                  _InfoRow(label: 'レアリティ', value: card.rarity),
                  const SizedBox(height: AppSizes.spacingSm),
                  const Text('効果テキスト', style: AppTextStyles.caption),
                  const SizedBox(height: AppSizes.spacingXs),
                  Text(
                    card.text.isEmpty ? '(未入力)' : card.text,
                    style: AppTextStyles.body,
                  ),
                ],
              ),
            ),
            const SizedBox(height: AppSizes.spacingMd),
            AppCard(
              child: Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  const Text('所持枚数', style: AppTextStyles.heading3),
                  Row(
                    children: [
                      IconButton(
                        icon: const Icon(Icons.remove_circle_outline),
                        color: AppColors.primary,
                        onPressed: card.count <= 0
                            ? null
                            : () => context
                                .read<CardController>()
                                .decrementCount(card.id!)
                                .then((_) => _syncFromController()),
                      ),
                      SizedBox(
                        width: 32,
                        child: Center(
                          child: AnimatedCount(count: _liveCard(context).count),
                        ),
                      ),
                      IconButton(
                        icon: const Icon(Icons.add_circle_outline),
                        color: AppColors.primary,
                        onPressed: () => context
                            .read<CardController>()
                            .incrementCount(card.id!)
                            .then((_) => _syncFromController()),
                      ),
                    ],
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }

  CardModel _liveCard(BuildContext context) {
    final controller = context.watch<CardController>();
    final match = controller.cards.where((c) => c.id == widget.cardId);
    return match.isNotEmpty ? match.first : _card!;
  }

  void _syncFromController() {
    if (!mounted) return;
    setState(() {});
  }
}

class _CardImage extends StatelessWidget {
  final String? imagePath;

  const _CardImage({this.imagePath});

  @override
  Widget build(BuildContext context) {
    final hasImage = imagePath != null && imagePath!.isNotEmpty;
    return ClipRRect(
      borderRadius: BorderRadius.circular(AppSizes.radiusMd),
      child: Container(
        width: AppSizes.cardImageWidth * 2,
        height: AppSizes.cardImageHeight * 2,
        color: AppColors.background,
        child: hasImage
            ? Image.file(File(imagePath!), fit: BoxFit.cover)
            : const Icon(Icons.image_not_supported_outlined,
                size: AppSizes.iconLg, color: AppColors.textSecondary),
      ),
    );
  }
}

class _InfoRow extends StatelessWidget {
  final String label;
  final String value;

  const _InfoRow({required this.label, required this.value});

  @override
  Widget build(BuildContext context) {
    if (value.isEmpty) return const SizedBox.shrink();
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: AppSizes.spacingXs),
      child: Row(
        children: [
          SizedBox(width: 80, child: Text(label, style: AppTextStyles.caption)),
          Expanded(child: Text(value, style: AppTextStyles.bodyBold)),
        ],
      ),
    );
  }
}
