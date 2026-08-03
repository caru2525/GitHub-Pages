import 'dart:io';

import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../../core/constants/app_colors.dart';
import '../../../core/constants/app_sizes.dart';
import '../../../core/constants/game_types.dart';
import '../../../data/models/card.dart';
import '../../../router/app_router.dart';
import '../../../ui/components/app_button.dart';
import '../../../ui/layout/app_scaffold.dart';
import '../../cards/controllers/card_controller.dart';
import '../controllers/card_reading_controller.dart';
import '../widgets/card_edit_form.dart';

/// カード情報の編集ページ。
///
/// [existingCard] が指定された場合は既存カードの編集、null の場合は
/// [CardReadingController] が保持するOCR解析結果を初期値として新規登録を行う。
class CardEditPage extends StatefulWidget {
  final CardModel? existingCard;

  const CardEditPage({super.key, this.existingCard});

  @override
  State<CardEditPage> createState() => _CardEditPageState();
}

class _CardEditPageState extends State<CardEditPage> {
  final _formKey = GlobalKey<FormState>();
  late final TextEditingController _nameController;
  late final TextEditingController _numberController;
  late final TextEditingController _typeController;
  late final TextEditingController _rarityController;
  late final TextEditingController _textController;

  GameType _gameType = GameType.other;
  int _count = 1;
  String? _imagePath;
  bool _isSaving = false;

  bool get _isEditMode => widget.existingCard != null;

  @override
  void initState() {
    super.initState();
    final existing = widget.existingCard;
    if (existing != null) {
      _nameController = TextEditingController(text: existing.name);
      _numberController = TextEditingController(text: existing.number);
      _typeController = TextEditingController(text: existing.type);
      _rarityController = TextEditingController(text: existing.rarity);
      _textController = TextEditingController(text: existing.text);
      _gameType = GameType.fromId(existing.gameType);
      _count = existing.count;
      _imagePath = existing.imagePath;
    } else {
      final reading = context.read<CardReadingController>();
      final parsed = reading.parsedData;
      _nameController = TextEditingController(text: parsed?.name ?? '');
      _numberController = TextEditingController(text: parsed?.number ?? '');
      _typeController = TextEditingController(text: parsed?.type ?? '');
      _rarityController = TextEditingController(text: parsed?.rarity ?? '');
      _textController = TextEditingController(text: parsed?.text ?? '');
      // OCRで推定できたゲーム種別を初期選択にする。
      _gameType = parsed?.gameType ?? GameType.other;
      _count = 1;
      _imagePath = reading.imagePath;
    }
  }

  @override
  void dispose() {
    _nameController.dispose();
    _numberController.dispose();
    _typeController.dispose();
    _rarityController.dispose();
    _textController.dispose();
    super.dispose();
  }

  Future<void> _save() async {
    if (!_formKey.currentState!.validate()) return;

    setState(() => _isSaving = true);
    final now = DateTime.now();
    final cardController = context.read<CardController>();

    try {
      if (_isEditMode) {
        final updated = widget.existingCard!.copyWith(
          name: _nameController.text.trim(),
          number: _numberController.text.trim(),
          gameType: _gameType.id,
          type: _typeController.text.trim(),
          rarity: _rarityController.text.trim(),
          text: _textController.text.trim(),
          count: _count,
          imagePath: _imagePath,
          updatedAt: now,
        );
        await cardController.updateCard(updated);
        if (!mounted) return;
        Navigator.of(context).pop(true);
      } else {
        final newCard = CardModel(
          name: _nameController.text.trim(),
          number: _numberController.text.trim(),
          gameType: _gameType.id,
          type: _typeController.text.trim(),
          rarity: _rarityController.text.trim(),
          text: _textController.text.trim(),
          count: _count,
          imagePath: _imagePath,
          createdAt: now,
          updatedAt: now,
        );
        await cardController.addCard(newCard);
        if (!mounted) return;
        Navigator.of(context)
            .popUntil((route) => route.settings.name == AppRoutes.home);
      }
    } finally {
      if (mounted) setState(() => _isSaving = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return AppScaffold(
      title: _isEditMode ? 'カードを編集' : 'カードを登録',
      showBackButton: true,
      body: Form(
        key: _formKey,
        child: ListView(
          padding: const EdgeInsets.all(AppSizes.spacingMd),
          children: [
            if (_imagePath != null && _imagePath!.isNotEmpty)
              ClipRRect(
                borderRadius: BorderRadius.circular(AppSizes.radiusMd),
                child: Image.file(
                  File(_imagePath!),
                  height: 180,
                  width: double.infinity,
                  fit: BoxFit.cover,
                  errorBuilder: (_, __, ___) => Container(
                    height: 180,
                    color: AppColors.background,
                    alignment: Alignment.center,
                    child: const Icon(Icons.image_not_supported_outlined),
                  ),
                ),
              ),
            const SizedBox(height: AppSizes.spacingMd),
            CardEditForm(
              nameController: _nameController,
              numberController: _numberController,
              typeController: _typeController,
              rarityController: _rarityController,
              textController: _textController,
              gameType: _gameType,
              onGameTypeChanged: (value) => setState(() => _gameType = value),
              count: _count,
              onCountChanged: (value) => setState(() => _count = value),
            ),
            const SizedBox(height: AppSizes.spacingLg),
            AppButton(
              label: _isSaving ? '保存中...' : '保存する',
              onPressed: _isSaving ? null : _save,
            ),
          ],
        ),
      ),
    );
  }
}
