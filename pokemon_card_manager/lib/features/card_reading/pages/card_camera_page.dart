import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../../core/constants/app_colors.dart';
import '../../../core/constants/app_sizes.dart';
import '../../../router/app_router.dart';
import '../../../ui/layout/app_scaffold.dart';
import '../controllers/card_reading_controller.dart';
import '../widgets/camera_view.dart';

/// カード撮影ページ。撮影後、OCR解析を経てカード編集画面へ遷移する。
class CardCameraPage extends StatelessWidget {
  const CardCameraPage({super.key});

  Future<void> _onImageCaptured(BuildContext context, String path) async {
    final controller = context.read<CardReadingController>();
    await controller.processCapturedImage(path);
    if (!context.mounted) return;

    if (controller.errorMessage != null) {
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(controller.errorMessage!)),
      );
    }

    // OCRに失敗しても撮影自体は成功しているので、手動入力できるよう
    // 編集画面には進める（画像が保存できていない場合のみ撮影しなおす）。
    if (controller.imagePath == null) return;

    await Navigator.of(context).pushNamed(AppRoutes.cardEdit);
    controller.reset();
  }

  @override
  Widget build(BuildContext context) {
    return AppScaffold(
      title: 'カード撮影',
      showBackButton: true,
      body: Consumer<CardReadingController>(
        builder: (context, controller, _) {
          return Stack(
            children: [
              CameraView(
                onImageCaptured: (path) => _onImageCaptured(context, path),
              ),
              if (controller.isProcessing)
                Container(
                  color: Colors.black54,
                  alignment: Alignment.center,
                  child: const Column(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      CircularProgressIndicator(color: AppColors.surface),
                      SizedBox(height: AppSizes.spacingMd),
                      Text(
                        'カードを読み取っています...',
                        style: TextStyle(color: AppColors.surface),
                      ),
                    ],
                  ),
                ),
            ],
          );
        },
      ),
    );
  }
}
