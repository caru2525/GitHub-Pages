import 'package:flutter/foundation.dart';

import '../../../core/services/ocr_service.dart';
import '../../../core/utils/image_utils.dart';
import '../../../core/utils/ocr_parser.dart';

/// カメラ撮影〜OCR解析までの状態を管理するコントローラ。
///
/// 実際のカード保存処理は [CardController] が担当し、このコントローラは
/// 撮影した画像の永続化とOCR結果の保持のみを行う。
class CardReadingController extends ChangeNotifier {
  final OcrService _ocrService;

  CardReadingController({OcrService? ocrService})
      : _ocrService = ocrService ?? OcrService();

  bool _isProcessing = false;
  String? _imagePath;
  ParsedCardData? _parsedData;
  String? _errorMessage;

  bool get isProcessing => _isProcessing;
  String? get imagePath => _imagePath;
  ParsedCardData? get parsedData => _parsedData;
  String? get errorMessage => _errorMessage;

  /// 撮影済み画像を永続化し、OCRでカード情報を抽出する。
  Future<void> processCapturedImage(String temporaryImagePath) async {
    _isProcessing = true;
    _errorMessage = null;
    notifyListeners();

    try {
      final persistedPath =
          await ImageUtils.persistCapturedImage(temporaryImagePath);
      final parsed = await _ocrService.recognizeCard(persistedPath);
      _imagePath = persistedPath;
      _parsedData = parsed;
    } catch (e) {
      _errorMessage = 'カードの読み取りに失敗しました: $e';
    } finally {
      _isProcessing = false;
      notifyListeners();
    }
  }

  void reset() {
    _imagePath = null;
    _parsedData = null;
    _errorMessage = null;
    notifyListeners();
  }

  @override
  void dispose() {
    _ocrService.dispose();
    super.dispose();
  }
}
