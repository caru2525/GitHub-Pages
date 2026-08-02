import 'package:html/dom.dart';
import 'package:html/parser.dart' as html_parser;

/// ネットデッキHTMLから抽出した「カード名 + 必要枚数」のペア。
class ParsedNetDeckCard {
  final String cardName;
  final int requiredCount;

  const ParsedNetDeckCard(
      {required this.cardName, required this.requiredCount});
}

/// ネットデッキ紹介サイトのHTMLから、カード名と必要枚数の一覧を抽出するパーサー。
///
/// サイトごとにマークアップが異なるため、複数の一般的なパターンに対応した
/// ヒューリスティックな抽出を行う。
class HtmlDeckParser {
  HtmlDeckParser._();

  // 例: "ピカチュウ ×4", "モンスターボール x2", "英雄の証（3枚）"
  static final RegExp _inlineQuantityPattern = RegExp(
    r'^(.+?)[\s　]*(?:[×xX*]|（|\()[\s　]*(\d{1,2})[\s　]*(?:枚|\)|）)?$',
  );

  static List<ParsedNetDeckCard> parse(String htmlString) {
    final document = html_parser.parse(htmlString);

    final results = <ParsedNetDeckCard>[];
    results.addAll(_parseTableRows(document));
    if (results.isEmpty) {
      results.addAll(_parseListItems(document));
    }
    if (results.isEmpty) {
      results.addAll(_parseElementsWithCardClass(document));
    }

    return _mergeDuplicates(results);
  }

  /// テーブル形式（カード名列・枚数列）で書かれたデッキレシピを抽出する。
  static List<ParsedNetDeckCard> _parseTableRows(Document document) {
    final results = <ParsedNetDeckCard>[];
    for (final row in document.querySelectorAll('tr')) {
      final cells = row.querySelectorAll('td, th');
      if (cells.length < 2) continue;

      final nameText = cells[0].text.trim();
      if (nameText.isEmpty) continue;

      int? count;
      for (final cell in cells.skip(1)) {
        count = _extractCount(cell.text.trim());
        if (count != null) break;
      }
      count ??= _extractCount(nameText);

      final cleanedName = _cleanCardName(nameText);
      if (cleanedName.isNotEmpty && count != null) {
        results.add(
            ParsedNetDeckCard(cardName: cleanedName, requiredCount: count));
      }
    }
    return results;
  }

  /// リスト形式（`<li>カード名 ×n</li>` など）のデッキレシピを抽出する。
  static List<ParsedNetDeckCard> _parseListItems(Document document) {
    final results = <ParsedNetDeckCard>[];
    for (final item in document.querySelectorAll('li')) {
      final text = item.text.trim();
      if (text.isEmpty) continue;
      final match = _inlineQuantityPattern.firstMatch(text);
      if (match == null) continue;
      final name = _cleanCardName(match.group(1)!);
      final count = int.tryParse(match.group(2)!);
      if (name.isNotEmpty && count != null) {
        results.add(ParsedNetDeckCard(cardName: name, requiredCount: count));
      }
    }
    return results;
  }

  /// class名に "card" を含む要素からカード名と枚数を抽出する（サイト独自マークアップ向け）。
  static List<ParsedNetDeckCard> _parseElementsWithCardClass(
      Document document) {
    final results = <ParsedNetDeckCard>[];
    final candidates = document.querySelectorAll(
      '[class*="card"], [class*="Card"]',
    );
    for (final element in candidates) {
      final text = element.text.trim();
      if (text.isEmpty || text.length > 40) continue;
      final match = _inlineQuantityPattern.firstMatch(text);
      if (match == null) continue;
      final name = _cleanCardName(match.group(1)!);
      final count = int.tryParse(match.group(2)!);
      if (name.isNotEmpty && count != null) {
        results.add(ParsedNetDeckCard(cardName: name, requiredCount: count));
      }
    }
    return results;
  }

  static int? _extractCount(String text) {
    final match = RegExp(r'(\d{1,2})\s*(?:枚)?$').firstMatch(text);
    if (match == null) return null;
    return int.tryParse(match.group(1)!);
  }

  static String _cleanCardName(String raw) {
    return raw
        .replaceAll(RegExp(r'[×xX*]\s*\d+\s*$'), '')
        .replaceAll(RegExp(r'[\(（]\s*\d+\s*(?:枚)?\s*[\)）]$'), '')
        .replaceAll(RegExp(r'\d+\s*枚$'), '')
        .trim();
  }

  /// 同名カードの合算（同じ名前が複数箇所に出現した場合は加算する）。
  static List<ParsedNetDeckCard> _mergeDuplicates(
      List<ParsedNetDeckCard> input) {
    final Map<String, int> merged = {};
    for (final card in input) {
      merged.update(
        card.cardName,
        (value) => value + card.requiredCount,
        ifAbsent: () => card.requiredCount,
      );
    }
    return merged.entries
        .map((e) => ParsedNetDeckCard(cardName: e.key, requiredCount: e.value))
        .toList();
  }
}
