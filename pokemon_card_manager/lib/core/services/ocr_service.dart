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
    final recognizedText = await _process(imagePath);
    return OcrParser.parseLines(_toOcrLines(recognizedText));
  }

  /// 画像から認識した生のテキストのみを取得する。
  Future<String> recognizeRawText(String imagePath) async {
    final recognizedText = await _process(imagePath);
    return recognizedText.text;
  }

  Future<RecognizedText> _process(String imagePath) {
    final inputImage = InputImage.fromFilePath(imagePath);
    return _recognizer.processImage(inputImage).timeout(_recognitionTimeout);
  }

  /// ML Kitの認識結果を、位置・文字高つきの行データへ変換する。
  ///
  /// カード名は「上部にある大きな文字」という特徴で判別するため、
  /// テキストだけでなく境界矩形の情報もパーサーへ渡す。
  static List<OcrLine> _toOcrLines(RecognizedText recognizedText) {
    final lines = <OcrLine>[];
    for (final block in recognizedText.blocks) {
      for (final line in block.lines) {
        final box = line.boundingBox;
        lines.add(
          OcrLine(
            text: line.text,
            top: box.top.toDouble(),
            left: box.left.toDouble(),
            width: box.width.toDouble(),
            height: box.height.toDouble(),
          ),
        );
      }
    }
    // 読み順に近づけるため、上から下へ並べ替える。
    lines.sort((a, b) => a.top.compareTo(b.top));
    return lines;
  }

  void dispose() {
    _recognizer.close();
  }
}
