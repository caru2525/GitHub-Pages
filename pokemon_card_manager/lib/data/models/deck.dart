/// デッキ情報モデル (`decks` テーブルに対応)。
class DeckModel {
  final int? id;
  final String name;
  final String gameType;

  /// 'manual'（手動作成）または 'net_deck'（ネットデッキ由来）。
  final String sourceType;
  final DateTime createdAt;
  final DateTime updatedAt;

  const DeckModel({
    this.id,
    required this.name,
    this.gameType = '',
    this.sourceType = 'manual',
    required this.createdAt,
    required this.updatedAt,
  });

  factory DeckModel.fromMap(Map<String, Object?> map) {
    return DeckModel(
      id: map['id'] as int?,
      name: map['name'] as String? ?? '',
      gameType: map['game_type'] as String? ?? '',
      sourceType: map['source_type'] as String? ?? 'manual',
      createdAt: DateTime.parse(map['created_at'] as String),
      updatedAt: DateTime.parse(map['updated_at'] as String),
    );
  }

  Map<String, Object?> toMap({bool includeId = true}) {
    return {
      if (includeId && id != null) 'id': id,
      'name': name,
      'game_type': gameType,
      'source_type': sourceType,
      'created_at': createdAt.toIso8601String(),
      'updated_at': updatedAt.toIso8601String(),
    };
  }

  DeckModel copyWith({
    int? id,
    String? name,
    String? gameType,
    String? sourceType,
    DateTime? createdAt,
    DateTime? updatedAt,
  }) {
    return DeckModel(
      id: id ?? this.id,
      name: name ?? this.name,
      gameType: gameType ?? this.gameType,
      sourceType: sourceType ?? this.sourceType,
      createdAt: createdAt ?? this.createdAt,
      updatedAt: updatedAt ?? this.updatedAt,
    );
  }
}
