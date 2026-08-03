import '../constants/game_types.dart';

/// OCRで認識された1行分のテキストと、その画像上での位置・大きさ。
///
/// カード名は「上部にある大きな文字」という共通の特徴を持つため、
/// 文字列だけでなく座標と文字高も使って推定する。
class OcrLine {
  final String text;
  final double top;
  final double left;
  final double width;
  final double height;

  const OcrLine({
    required this.text,
    this.top = 0,
    this.left = 0,
    this.width = 0,
    this.height = 0,
  });
}

/// OCRで抽出したテキストから解析されたカード情報。
class ParsedCardData {
  final String name;
  final String number;
  final String type;
  final String text;
  final String rarity;

  /// 推定されたゲーム種別。判別できない場合は [GameType.other]。
  final GameType gameType;

  const ParsedCardData({
    this.name = '',
    this.number = '',
    this.type = '',
    this.text = '',
    this.rarity = '',
    this.gameType = GameType.other,
  });
}

/// ML KitのOCR結果からカード情報を推定するパーサー。
///
/// 抽出結果はあくまで初期値であり、編集画面でユーザーが修正することを前提とする。
class OcrParser {
  OcrParser._();

  // 例: "123/456", "S1a 012/069", "SV1a 001/078"
  static final RegExp _numberPattern = RegExp(
    r'([A-Za-z]{0,4}\s?\d{1,3}\s*/\s*[A-Za-z]{0,4}\d{1,3})',
  );

  // 例: "P-001", "DM23-EX1 1/77"
  static final RegExp _altNumberPattern = RegExp(
    r'\b([A-Z]{1,4}\d{0,2}-[A-Z]?\d{1,4})\b',
  );

  static const List<String> _rarityKeywords = [
    'SEC',
    'UR',
    'HR',
    'SR',
    'RRR',
    'RR',
    'AR',
    'CHR',
    'CSR',
    'SAR',
    'VSTAR',
    'PROMO',
    'R',
    'U',
    'C',
    'N',
    'L',
    'P',
  ];

  /// ゲーム種別ごとの判定キーワード。出現数でスコアリングする。
  static const Map<GameType, List<String>> _gameKeywords = {
    GameType.pokemon: [
      'HP',
      'たね',
      'ポケモン',
      'ワザ',
      '弱点',
      '抵抗力',
      'にげる',
      '進化',
      'エネルギー',
      'VMAX',
      'VSTAR',
      'GX',
      'たねポケモン',
      'スタジアム',
      'トレーナーズ',
    ],
    GameType.duelMasters: [
      'クリーチャー',
      '文明',
      'マナ',
      'バトルゾーン',
      'シールド',
      'ブロッカー',
      'スピードアタッカー',
      'ブレイカー',
      '呪文',
      'タップ',
      'アンタップ',
      'デュエル',
      'コスト',
    ],
    GameType.yugioh: [
      '効果モンスター',
      '通常モンスター',
      '融合',
      'シンクロ',
      'エクシーズ',
      'リンク',
      '攻撃力',
      '守備力',
      'ATK',
      'DEF',
      '魔法カード',
      '罠カード',
      '儀式',
      'ペンデュラム',
    ],
    GameType.onePiece: [
      'リーダー',
      'ドン',
      'DON',
      'カウンター',
      'ライフ',
      '登場時',
      'アタック時',
      'ブロッカー',
      'ONE PIECE',
    ],
    GameType.magic: [
      'インスタント',
      'ソーサリー',
      'エンチャント',
      'プレインズウォーカー',
      'アーティファクト',
      '基本土地',
      '伝説のクリーチャー',
      '飛行',
      '速攻',
    ],
  };

  /// ゲーム種別ごとの「種類」候補。
  static const Map<GameType, List<String>> _typeKeywords = {
    GameType.pokemon: [
      'たねポケモン',
      '1進化',
      '2進化',
      'たね',
      'グッズ',
      'サポート',
      'スタジアム',
      '基本エネルギー',
      '特殊エネルギー',
      'エネルギー',
    ],
    GameType.duelMasters: [
      '進化クリーチャー',
      'クリーチャー',
      '呪文',
      'クロスギア',
      '城',
      'フィールド',
      'オレガ・オーラ',
    ],
    GameType.yugioh: [
      '効果モンスター',
      '通常モンスター',
      '融合モンスター',
      'シンクロモンスター',
      'エクシーズモンスター',
      'リンクモンスター',
      '魔法カード',
      '罠カード',
    ],
    GameType.onePiece: ['リーダー', 'キャラ', 'イベント', 'ステージ'],
    GameType.magic: [
      'インスタント',
      'ソーサリー',
      'エンチャント',
      'アーティファクト',
      'プレインズウォーカー',
      'クリーチャー',
      '土地',
    ],
  };

  /// 位置情報つきの行からカード情報を推定する。
  static ParsedCardData parseLines(List<OcrLine> rawLines) {
    final lines = _normalize(rawLines);
    if (lines.isEmpty) return const ParsedCardData();

    final gameType = _detectGameType(lines);
    final number = _extractNumber(lines);
    final rarity = _extractRarity(lines);
    final name = _extractName(lines);
    final type = _extractType(lines, gameType);
    final text = _extractBodyText(lines, name: name);

    return ParsedCardData(
      name: name,
      number: number,
      type: type,
      text: text,
      rarity: rarity,
      gameType: gameType,
    );
  }

  /// 位置情報が得られない場合に使う、プレーンテキストからの推定。
  static ParsedCardData parse(String rawText) {
    final lines =
        rawText.split('\n').map((line) => OcrLine(text: line)).toList();
    return parseLines(lines);
  }

  static List<OcrLine> _normalize(List<OcrLine> lines) {
    final result = <OcrLine>[];
    for (final line in lines) {
      final text =
          line.text.replaceAll('　', ' ').replaceAll(RegExp(r'\s+'), ' ').trim();
      if (text.isEmpty) continue;
      result.add(
        OcrLine(
          text: text,
          top: line.top,
          left: line.left,
          width: line.width,
          height: line.height,
        ),
      );
    }
    return result;
  }

  /// キーワードの出現数が最も多いゲーム種別を返す。
  static GameType _detectGameType(List<OcrLine> lines) {
    final joined = lines.map((l) => l.text).join('\n');
    var bestType = GameType.other;
    var bestScore = 0;

    _gameKeywords.forEach((type, keywords) {
      var score = 0;
      for (final keyword in keywords) {
        if (joined.contains(keyword)) score++;
      }
      if (score > bestScore) {
        bestScore = score;
        bestType = type;
      }
    });

    // 1個だけの一致は誤検出しやすいので採用しない。
    return bestScore >= 2 ? bestType : GameType.other;
  }

  /// カード名を推定する。
  ///
  /// カード名はカード上部に他より大きな文字で書かれているため、
  /// 「上部にある」「文字が大きい」の2点でスコアリングする。
  /// 文字高が取れない（位置情報なしの）場合は最初の有効な行を使う。
  static String _extractName(List<OcrLine> lines) {
    final candidates = lines.where(_canBeName).toList();
    if (candidates.isEmpty) return lines.first.text;

    final hasGeometry = candidates.any((l) => l.height > 0);
    if (!hasGeometry) return candidates.first.text;

    final tops = candidates.map((l) => l.top).toList()..sort();
    final minTop = tops.first;
    final maxTop = tops.last;
    final span = (maxTop - minTop).abs();

    OcrLine? best;
    var bestScore = double.negativeInfinity;
    for (final line in candidates) {
      // 上部にあるほど高得点（0.0〜1.0）。
      final positionScore =
          span == 0 ? 1.0 : 1.0 - ((line.top - minTop) / span);
      // 文字高は最大値で正規化する。
      final maxHeight =
          candidates.map((l) => l.height).reduce((a, b) => a > b ? a : b);
      final sizeScore = maxHeight == 0 ? 0.0 : line.height / maxHeight;

      // カード名は「大きさ」がより強い手がかりになるので重み付けする。
      final score = sizeScore * 2.0 + positionScore;
      if (score > bestScore) {
        bestScore = score;
        best = line;
      }
    }
    return best?.text ?? candidates.first.text;
  }

  /// カード名になり得ない行（番号・レアリティ・数値のみ等）を除外する。
  static bool _canBeName(OcrLine line) {
    final text = line.text;
    if (text.length < 2) return false;
    if (_numberPattern.hasMatch(text)) return false;
    if (_altNumberPattern.hasMatch(text)) return false;
    if (_isRarityToken(text)) return false;
    // 数字・記号のみの行（HP表記やコストなど）は名前ではない。
    if (RegExp(r'^[\d\s\-+*/#.,:;()\[\]{}<>|~^`"]+$').hasMatch(text)) {
      return false;
    }
    // "HP 120" のような表記も除外する。
    if (RegExp(r'^(HP|ＨＰ)\s*\d+$', caseSensitive: false).hasMatch(text)) {
      return false;
    }
    // 著作権表記はカード下部の定型文なので除外する。
    if (text.contains('©') || text.contains('(C)')) return false;
    return true;
  }

  static bool _isRarityToken(String text) {
    final upper = text.toUpperCase().replaceAll(RegExp(r'[^A-Z]'), '');
    if (upper.isEmpty || upper.length > 5) return false;
    return _rarityKeywords.contains(upper) &&
        upper.length == text.trim().length;
  }

  static String _extractNumber(List<OcrLine> lines) {
    for (final line in lines) {
      final match = _numberPattern.firstMatch(line.text);
      if (match != null) {
        return match.group(1)!.replaceAll(RegExp(r'\s+'), '');
      }
    }
    for (final line in lines) {
      final match = _altNumberPattern.firstMatch(line.text);
      if (match != null) return match.group(1)!;
    }
    return '';
  }

  static String _extractRarity(List<OcrLine> lines) {
    // レアリティはカード下部に単独で書かれることが多いため下から探す。
    for (final line in lines.reversed) {
      if (_isRarityToken(line.text)) {
        return line.text.toUpperCase().trim();
      }
    }
    // 番号の直後に付くパターン（"025/078 RR"）にも対応する。
    for (final line in lines) {
      final match = RegExp(
        r'\d{1,3}\s*/\s*\d{1,3}\s+([A-Z]{1,3})\b',
      ).firstMatch(line.text);
      if (match != null) {
        final candidate = match.group(1)!;
        if (_rarityKeywords.contains(candidate)) return candidate;
      }
    }
    return '';
  }

  static String _extractType(List<OcrLine> lines, GameType gameType) {
    // 推定できたゲームの候補を優先し、次に全ゲームの候補で探す。
    final ordered = <String>[
      ...?_typeKeywords[gameType],
      for (final entry in _typeKeywords.entries)
        if (entry.key != gameType) ...entry.value,
    ];
    for (final keyword in ordered) {
      for (final line in lines) {
        if (line.text.contains(keyword)) return keyword;
      }
    }
    return '';
  }

  /// カード名・番号・レアリティ以外の行を効果テキストとして結合する。
  static String _extractBodyText(List<OcrLine> lines, {required String name}) {
    final body = lines.where((line) {
      final text = line.text;
      if (text == name) return false;
      if (_numberPattern.hasMatch(text)) return false;
      if (_isRarityToken(text)) return false;
      if (text.contains('©') || text.contains('(C)')) return false;
      // 1文字だけの行はOCRのノイズであることが多い。
      if (text.length < 2) return false;
      return true;
    }).map((line) => line.text);
    return body.join('\n');
  }
}
