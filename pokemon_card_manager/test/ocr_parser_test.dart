import 'package:flutter_test/flutter_test.dart';
import 'package:pokemon_card_manager/core/constants/game_types.dart';
import 'package:pokemon_card_manager/core/utils/ocr_parser.dart';

/// 位置情報つきの行を簡潔に作るヘルパー。
OcrLine line(String text, {double top = 0, double height = 10}) =>
    OcrLine(text: text, top: top, height: height, width: 100);

void main() {
  group('OcrParser.parseLines', () {
    test('文字が大きく上部にある行をカード名として採用する', () {
      final result = OcrParser.parseLines([
        line('HP 120', top: 5, height: 12),
        line('ピカチュウ', top: 10, height: 40),
        line('でんきタイプのポケモン', top: 100, height: 12),
        line('025/078', top: 300, height: 10),
      ]);

      expect(result.name, 'ピカチュウ');
      expect(result.number, '025/078');
    });

    test('カード番号・レアリティ・HP表記はカード名に採用しない', () {
      final result = OcrParser.parseLines([
        // 番号が最も大きく写っていてもカード名にはしない。
        line('025/078', top: 0, height: 60),
        line('RR', top: 10, height: 50),
        line('リザードン', top: 20, height: 30),
      ]);

      expect(result.name, 'リザードン');
      expect(result.rarity, 'RR');
    });

    test('ポケモンカードのキーワードからゲーム種別を推定する', () {
      final result = OcrParser.parseLines([
        line('ピカチュウ', top: 0, height: 30),
        line('たねポケモン', top: 40),
        line('HP 60', top: 50),
        line('弱点 闘', top: 200),
        line('にげる 1', top: 220),
      ]);

      expect(result.gameType, GameType.pokemon);
      expect(result.type, 'たねポケモン');
    });

    test('デュエル・マスターズのキーワードからゲーム種別を推定する', () {
      final result = OcrParser.parseLines([
        line('ボルシャック・ドラゴン', top: 0, height: 30),
        line('クリーチャー', top: 40),
        line('火文明', top: 50),
        line('このクリーチャーがバトルゾーンに出たとき', top: 200),
      ]);

      expect(result.gameType, GameType.duelMasters);
      expect(result.type, 'クリーチャー');
    });

    test('キーワードが1つしか一致しない場合はその他とする', () {
      final result = OcrParser.parseLines([
        line('なにかのカード', top: 0, height: 30),
        line('マナ', top: 40),
      ]);

      expect(result.gameType, GameType.other);
    });

    test('効果テキストからカード名と番号を除外する', () {
      final result = OcrParser.parseLines([
        line('ピカチュウ', top: 0, height: 30),
        line('でんきショック 30ダメージ', top: 100),
        line('025/078', top: 300),
      ]);

      expect(result.text, contains('でんきショック'));
      expect(result.text, isNot(contains('ピカチュウ')));
      expect(result.text, isNot(contains('025/078')));
    });

    test('位置情報がない場合でも解析できる', () {
      final result = OcrParser.parse('リザードン\nほのおのポケモン\n004/165');

      expect(result.name, 'リザードン');
      expect(result.number, '004/165');
    });

    test('空文字を渡しても例外にならない', () {
      final result = OcrParser.parse('');

      expect(result.name, '');
      expect(result.gameType, GameType.other);
    });
  });

  group('GameType', () {
    test('未設定・不明なIDはその他として扱う', () {
      expect(GameType.fromId(null), GameType.other);
      expect(GameType.fromId(''), GameType.other);
      expect(GameType.fromId('unknown'), GameType.other);
    });

    test('IDから種別を復元できる', () {
      expect(GameType.fromId('pokemon'), GameType.pokemon);
      expect(GameType.fromId('duel_masters'), GameType.duelMasters);
    });

    test('旧バージョンで保存された表示名からも復元できる', () {
      expect(GameType.fromId('ポケモンカード'), GameType.pokemon);
    });
  });
}
