import 'package:google_mlkit_text_recognition/google_mlkit_text_recognition.dart';

import '../utils/ocr_parser.dart';

/// ML Kitを利用したカード画像のテキスト認識(OCR)サービス。
class OcrService {
  final TextRecognizer _recognizer = TextRecognizer(
    script: TextRecognitionScript.japanese,
  );

  /// 指定された画像ファイルからテキストを認識し、カード情報として解析する。
  Future<ParsedCardData> recognizeCard(String imagePath) async {
    final inputImage = InputImage.fromFilePath(imagePath);
    final recognizedText = await _recognizer.processImage(inputImage);
    return OcrParser.parse(recognizedText.text);
  }

  /// 画像から認識した生のテキストのみを取得する。
  Future<String> recognizeRawText(String imagePath) async {
    final inputImage = InputImage.fromFilePath(imagePath);
    final recognizedText = await _recognizer.processImage(inputImage);
    return recognizedText.text;
  }

  void dispose() {
    _recognizer.close();
  }
}
