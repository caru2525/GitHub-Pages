import 'package:google_mlkit_text_recognition/google_mlkit_text_recognition.dart';

import '../utils/ocr_parser.dart';

/// ML Kitを利用したカード画像のテキスト認識(OCR)サービス。
class OcrService {
  final TextRecognizer _recognizer = TextRecognizer(
    script: TextRecognitionScript.japanese,
  );

  // 端末上でのモデルダウンロードが完了していない場合等に処理が無期限に
  // 待機状態になるのを防ぐためのタイムアウト。
  static const Duration _recognitionTimeout = Duration(seconds: 20);

  /// 指定された画像ファイルからテキストを認識し、カード情報として解析する。
  Future<ParsedCardData> recognizeCard(String imagePath) async {
    final text = await recognizeRawText(imagePath);
    return OcrParser.parse(text);
  }

  /// 画像から認識した生のテキストのみを取得する。
  Future<String> recognizeRawText(String imagePath) async {
    final inputImage = InputImage.fromFilePath(imagePath);
    final recognizedText =
        await _recognizer.processImage(inputImage).timeout(_recognitionTimeout);
    return recognizedText.text;
  }

  void dispose() {
    _recognizer.close();
  }
}
