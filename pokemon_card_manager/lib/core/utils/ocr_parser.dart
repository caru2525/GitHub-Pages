/// OCRで抽出したテキストから解析されたカード情報。
class ParsedCardData {
  final String name;
  final String number;
  final String type;
  final String text;
  final String rarity;

  const ParsedCardData({
    this.name = '',
    this.number = '',
    this.type = '',
    this.text = '',
    this.rarity = '',
  });
}

/// ML KitのOCR結果（生テキスト）からカード名・番号・種類・効果テキスト・
/// レアリティを推定して抽出するパーサー。
///
/// ポケモンカード・デュエルマスターズのカードレイアウトを想定した
/// ヒューリスティックな抽出を行う。抽出結果はあくまで初期値であり、
/// 編集画面でユーザーが修正することを前提とする。
class OcrParser {
  OcrParser._();

  // 例: "123/456", "S1a 012/069", "RG12"
  static final RegExp _numberPattern = RegExp(
    r'([A-Za-z]{0,4}\d{1,3}\s*/\s*[A-Za-z]{0,4}\d{1,3})',
  );

  static final List<String> _rarityKeywords = [
    'SEC',
    'UR',
    'HR',
    'SR',
    'RR',
    'R',
    'U',
    'C',
    'AR',
    'PSA',
  ];

  static final List<String> _typeKeywords = [
    'たね',
    '1進化',
    '2進化',
    'V',
    'VMAX',
    'VSTAR',
    'ex',
    'GX',
    'クリーチャー',
    '呪文',
    '城',
    'クロスギア',
    'ジョーカーズ',
    'サポート',
    'グッズ',
    'エネルギー',
  ];

  static ParsedCardData parse(String rawText) {
    final lines = rawText
        .split('\n')
        .map((line) => line.trim())
        .where((line) => line.isNotEmpty)
        .toList();

    if (lines.isEmpty) {
      return const ParsedCardData();
    }

    final name = _extractName(lines);
    final number = _extractNumber(lines);
    final rarity = _extractRarity(lines);
    final type = _extractType(lines);
    final text = _extractBodyText(lines);

    return ParsedCardData(
      name: name,
      number: number,
      type: type,
      text: text,
      rarity: rarity,
    );
  }

  /// カード名は通常カード最上部の1行目にあることが多い。
  static String _extractName(List<String> lines) {
    for (final line in lines) {
      if (_numberPattern.hasMatch(line)) continue;
      if (line.length <= 1) continue;
      return line;
    }
    return lines.first;
  }

  static String _extractNumber(List<String> lines) {
    for (final line in lines) {
      final match = _numberPattern.firstMatch(line);
      if (match != null) {
        return match.group(1)!.replaceAll(RegExp(r'\s+'), '');
      }
    }
    return '';
  }

  static String _extractRarity(List<String> lines) {
    for (final line in lines.reversed) {
      final upper = line.toUpperCase().trim();
      if (_rarityKeywords.contains(upper)) {
        return upper;
      }
    }
    return '';
  }

  static String _extractType(List<String> lines) {
    for (final line in lines) {
      for (final keyword in _typeKeywords) {
        if (line.contains(keyword)) {
          return keyword;
        }
      }
    }
    return '';
  }

  /// カード名・番号・レアリティ以外の行を効果テキストとして結合する。
  static String _extractBodyText(List<String> lines) {
    final name = _extractName(lines);
    final bodyLines = lines.where((line) {
      if (line == name) return false;
      if (_numberPattern.hasMatch(line)) return false;
      if (_rarityKeywords.contains(line.toUpperCase().trim())) return false;
      return true;
    }).toList();
    return bodyLines.join('\n');
  }
}
