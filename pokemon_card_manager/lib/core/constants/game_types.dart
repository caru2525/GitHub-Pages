import 'package:flutter/material.dart';

/// アプリが対応するカードゲームの種別。
///
/// [id] はDBに保存する値なので、表示名を変更しても互換性が壊れないよう
/// 英字の識別子を使う。既存データやOCRで判別できなかったカードは
/// 空文字のまま保存され、[fromId] では [GameType.other] として扱う。
enum GameType {
  pokemon('pokemon', 'ポケモンカード', 'ポケカ', Color(0xFFFFC107)),
  duelMasters('duel_masters', 'デュエル・マスターズ', 'デュエマ', Color(0xFF1E88E5)),
  yugioh('yugioh', '遊戯王', '遊戯王', Color(0xFF8E24AA)),
  onePiece('one_piece', 'ONE PIECEカードゲーム', 'ワンピ', Color(0xFFE53935)),
  magic('magic', 'マジック:ザ・ギャザリング', 'MTG', Color(0xFF6D4C41)),
  other('other', 'その他', 'その他', Color(0xFF757575));

  const GameType(this.id, this.label, this.shortLabel, this.color);

  /// DBに保存される識別子。
  final String id;

  /// 画面に表示する正式名称。
  final String label;

  /// バッジなど狭い場所で使う短縮名。
  final String shortLabel;

  /// 一覧のバッジなどで使うテーマカラー。
  final Color color;

  /// DBの値から種別を復元する。未設定・不明な値は [GameType.other]。
  static GameType fromId(String? id) {
    if (id == null || id.isEmpty) return GameType.other;
    for (final type in GameType.values) {
      if (type.id == id) return type;
    }
    // 旧バージョンでは表示名がそのまま保存されていた可能性があるため、
    // 表示名でも照合する。
    for (final type in GameType.values) {
      if (type.label == id || type.shortLabel == id) return type;
    }
    return GameType.other;
  }

  /// 選択UIに並べる順序（「その他」を末尾に置く）。
  static List<GameType> get selectable => GameType.values;
}
