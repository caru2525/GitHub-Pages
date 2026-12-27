/// デッキ内カードの採用枚数モデル (`deck_cards` テーブルに対応)。
class DeckCardModel {
  final int? id;
  final int deckId;
  final int cardId;
  final int count;

  const DeckCardModel({
    this.id,
    required this.deckId,
    required this.cardId,
    this.count = 1,
  });

  factory DeckCardModel.fromMap(Map<String, Object?> map) {
    return DeckCardModel(
      id: map['id'] as int?,
      deckId: map['deck_id'] as int,
      cardId: map['card_id'] as int,
      count: map['count'] as int? ?? 0,
    );
  }

  Map<String, Object?> toMap({bool includeId = true}) {
    return {
      if (includeId && id != null) 'id': id,
      'deck_id': deckId,
      'card_id': cardId,
      'count': count,
    };
  }

  DeckCardModel copyWith({int? id, int? deckId, int? cardId, int? count}) {
    return DeckCardModel(
      id: id ?? this.id,
      deckId: deckId ?? this.deckId,
      cardId: cardId ?? this.cardId,
      count: count ?? this.count,
    );
  }
}

/// デッキ編集画面で表示するための、カード情報と採用枚数を結合したView用モデル。
class DeckCardWithCard {
  final DeckCardModel deckCard;
  final String cardName;
  final String? imagePath;
  final int ownedCount;

  const DeckCardWithCard({
    required this.deckCard,
    required this.cardName,
    this.imagePath,
    required this.ownedCount,
  });
}
