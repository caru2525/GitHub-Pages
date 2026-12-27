/// カード情報モデル (`cards` テーブルに対応)。
class CardModel {
  final int? id;
  final String name;
  final String number;
  final String gameType;
  final String type;
  final String text;
  final String rarity;
  final int count;
  final String? imagePath;
  final DateTime createdAt;
  final DateTime updatedAt;

  const CardModel({
    this.id,
    required this.name,
    this.number = '',
    this.gameType = '',
    this.type = '',
    this.text = '',
    this.rarity = '',
    this.count = 1,
    this.imagePath,
    required this.createdAt,
    required this.updatedAt,
  });

  factory CardModel.fromMap(Map<String, Object?> map) {
    return CardModel(
      id: map['id'] as int?,
      name: map['name'] as String? ?? '',
      number: map['number'] as String? ?? '',
      gameType: map['game_type'] as String? ?? '',
      type: map['type'] as String? ?? '',
      text: map['text'] as String? ?? '',
      rarity: map['rarity'] as String? ?? '',
      count: map['count'] as int? ?? 0,
      imagePath: map['image_path'] as String?,
      createdAt: DateTime.parse(map['created_at'] as String),
      updatedAt: DateTime.parse(map['updated_at'] as String),
    );
  }

  Map<String, Object?> toMap({bool includeId = true}) {
    return {
      if (includeId && id != null) 'id': id,
      'name': name,
      'number': number,
      'game_type': gameType,
      'type': type,
      'text': text,
      'rarity': rarity,
      'count': count,
      'image_path': imagePath,
      'created_at': createdAt.toIso8601String(),
      'updated_at': updatedAt.toIso8601String(),
    };
  }

  CardModel copyWith({
    int? id,
    String? name,
    String? number,
    String? gameType,
    String? type,
    String? text,
    String? rarity,
    int? count,
    String? imagePath,
    DateTime? createdAt,
    DateTime? updatedAt,
  }) {
    return CardModel(
      id: id ?? this.id,
      name: name ?? this.name,
      number: number ?? this.number,
      gameType: gameType ?? this.gameType,
      type: type ?? this.type,
      text: text ?? this.text,
      rarity: rarity ?? this.rarity,
      count: count ?? this.count,
      imagePath: imagePath ?? this.imagePath,
      createdAt: createdAt ?? this.createdAt,
      updatedAt: updatedAt ?? this.updatedAt,
    );
  }
}
