/// ネットデッキ内のカード必要枚数モデル (`net_deck_cards` テーブルに対応)。
class NetDeckCardModel {
  final int? id;
  final int netDeckId;
  final String cardName;
  final int requiredCount;

  const NetDeckCardModel({
    this.id,
    required this.netDeckId,
    required this.cardName,
    this.requiredCount = 1,
  });

  factory NetDeckCardModel.fromMap(Map<String, Object?> map) {
    return NetDeckCardModel(
      id: map['id'] as int?,
      netDeckId: map['net_deck_id'] as int,
      cardName: map['card_name'] as String? ?? '',
      requiredCount: map['required_count'] as int? ?? 0,
    );
  }

  Map<String, Object?> toMap({bool includeId = true}) {
    return {
      if (includeId && id != null) 'id': id,
      'net_deck_id': netDeckId,
      'card_name': cardName,
      'required_count': requiredCount,
    };
  }
}

/// ネットデッキ詳細画面で表示するための、所持枚数と不足数を結合したView用モデル。
class NetDeckCardWithStatus {
  final NetDeckCardModel netDeckCard;
  final int ownedCount;

  const NetDeckCardWithStatus({
    required this.netDeckCard,
    required this.ownedCount,
  });

  int get shortage =>
      (netDeckCard.requiredCount - ownedCount).clamp(0, 1 << 30);

  bool get isShort => shortage > 0;
}
