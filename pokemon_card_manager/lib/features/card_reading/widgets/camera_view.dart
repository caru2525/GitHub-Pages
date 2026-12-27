import 'package:camera/camera.dart';
import 'package:flutter/material.dart';

import '../../../core/constants/app_colors.dart';
import '../../../core/constants/app_sizes.dart';

/// カード撮影用のカメラプレビューウィジェット。
///
/// 初期化・プレビュー表示・シャッター操作・フラッシュ切り替えを担当し、
/// 撮影が完了すると [onImageCaptured] に一時保存された画像パスを渡す。
class CameraView extends StatefulWidget {
  final ValueChanged<String> onImageCaptured;

  const CameraView({super.key, required this.onImageCaptured});

  @override
  State<CameraView> createState() => _CameraViewState();
}

class _CameraViewState extends State<CameraView> with WidgetsBindingObserver {
  CameraController? _controller;
  Future<void>? _initializeFuture;
  bool _isCapturing = false;
  bool _isTorchOn = false;
  String? _errorMessage;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    _setupCamera();
  }

  // アプリがバックグラウンドに回ったとき等にカメラを解放し、フォアグラウンド
  // 復帰時に再初期化する。これを行わないと、撮影中に通知や他アプリの割り込みが
  // 発生した際に破棄済みのカメラを操作してクラッシュすることがある。
  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    final controller = _controller;
    if (controller == null || !controller.value.isInitialized) return;

    if (state == AppLifecycleState.inactive ||
        state == AppLifecycleState.paused) {
      _disposeCamera();
    } else if (state == AppLifecycleState.resumed) {
      _setupCamera();
    }
  }

  Future<void> _setupCamera() async {
    try {
      final cameras = await availableCameras();
      if (!mounted) return;
      if (cameras.isEmpty) {
        setState(() => _errorMessage = '利用可能なカメラが見つかりませんでした。');
        return;
      }
      final backCamera = cameras.firstWhere(
        (c) => c.lensDirection == CameraLensDirection.back,
        orElse: () => cameras.first,
      );
      final controller = CameraController(
        backCamera,
        ResolutionPreset.high,
        enableAudio: false,
      );
      _controller = controller;
      final initializeFuture = controller.initialize();
      _initializeFuture = initializeFuture;
      await initializeFuture;
      if (!mounted) {
        await controller.dispose();
        return;
      }
      _isTorchOn = false;
      setState(() {});
    } catch (e) {
      if (mounted) setState(() => _errorMessage = 'カメラの初期化に失敗しました: $e');
    }
  }

  Future<void> _disposeCamera() async {
    final controller = _controller;
    _controller = null;
    _initializeFuture = null;
    if (controller != null) {
      await controller.dispose();
    }
  }

  Future<void> _toggleFlash() async {
    final controller = _controller;
    if (controller == null || !controller.value.isInitialized) return;
    final nextTorchOn = !_isTorchOn;
    try {
      await controller
          .setFlashMode(nextTorchOn ? FlashMode.torch : FlashMode.off);
      if (mounted) setState(() => _isTorchOn = nextTorchOn);
    } catch (e) {
      if (mounted) setState(() => _errorMessage = 'フラッシュの切り替えに失敗しました: $e');
    }
  }

  Future<void> _capture() async {
    final controller = _controller;
    if (controller == null ||
        !controller.value.isInitialized ||
        controller.value.isTakingPicture ||
        _isCapturing) {
      return;
    }
    setState(() => _isCapturing = true);
    try {
      final file = await controller.takePicture();
      widget.onImageCaptured(file.path);
    } catch (e) {
      if (mounted) setState(() => _errorMessage = '撮影に失敗しました: $e');
    } finally {
      if (mounted) setState(() => _isCapturing = false);
    }
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    _controller?.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    if (_errorMessage != null) {
      return Center(
        child: Padding(
          padding: const EdgeInsets.all(AppSizes.spacingLg),
          child: Text(
            _errorMessage!,
            textAlign: TextAlign.center,
            style: const TextStyle(color: AppColors.danger),
          ),
        ),
      );
    }

    final controller = _controller;
    final initializeFuture = _initializeFuture;
    if (controller == null || initializeFuture == null) {
      return const Center(child: CircularProgressIndicator());
    }

    return FutureBuilder<void>(
      future: initializeFuture,
      builder: (context, snapshot) {
        if (snapshot.connectionState != ConnectionState.done) {
          return const Center(child: CircularProgressIndicator());
        }
        if (snapshot.hasError || !controller.value.isInitialized) {
          return const Center(child: CircularProgressIndicator());
        }
        return Stack(
          alignment: Alignment.bottomCenter,
          children: [
            Positioned.fill(child: CameraPreview(controller)),
            Positioned(
              top: AppSizes.spacingMd,
              right: AppSizes.spacingMd,
              child: _FlashButton(isOn: _isTorchOn, onTap: _toggleFlash),
            ),
            Positioned(
              bottom: AppSizes.spacingXl,
              child: _ShutterButton(isCapturing: _isCapturing, onTap: _capture),
            ),
          ],
        );
      },
    );
  }
}

class _FlashButton extends StatelessWidget {
  final bool isOn;
  final VoidCallback onTap;

  const _FlashButton({required this.isOn, required this.onTap});

  @override
  Widget build(BuildContext context) {
    return GestureDetector(
      onTap: onTap,
      child: AnimatedContainer(
        duration: const Duration(milliseconds: 150),
        width: 44,
        height: 44,
        decoration: BoxDecoration(
          shape: BoxShape.circle,
          color: isOn ? AppColors.primary : Colors.black45,
        ),
        child: Icon(
          isOn ? Icons.flash_on : Icons.flash_off,
          color: Colors.white,
        ),
      ),
    );
  }
}

class _ShutterButton extends StatelessWidget {
  final bool isCapturing;
  final VoidCallback onTap;

  const _ShutterButton({required this.isCapturing, required this.onTap});

  @override
  Widget build(BuildContext context) {
    return GestureDetector(
      onTap: isCapturing ? null : onTap,
      child: AnimatedScale(
        scale: isCapturing ? 0.9 : 1.0,
        duration: const Duration(milliseconds: 100),
        child: Container(
          width: 72,
          height: 72,
          decoration: BoxDecoration(
            shape: BoxShape.circle,
            color: Colors.white,
            border: Border.all(color: AppColors.primary, width: 4),
          ),
          child: isCapturing
              ? const Padding(
                  padding: EdgeInsets.all(20),
                  child: CircularProgressIndicator(strokeWidth: 2),
                )
              : null,
        ),
      ),
    );
  }
}
