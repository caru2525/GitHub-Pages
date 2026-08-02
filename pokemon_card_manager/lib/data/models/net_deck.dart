/// ネットデッキ情報モデル (`net_decks` テーブルに対応)。
class NetDeckModel {
  final int? id;
  final String name;
  final String gameType;
  final String url;
  final String tags;
  final DateTime createdAt;

  const NetDeckModel({
    this.id,
    required this.name,
    this.gameType = '',
    required this.url,
    this.tags = '',
    required this.createdAt,
  });

  factory NetDeckModel.fromMap(Map<String, Object?> map) {
    return NetDeckModel(
      id: map['id'] as int?,
      name: map['name'] as String? ?? '',
      gameType: map['game_type'] as String? ?? '',
      url: map['url'] as String? ?? '',
      tags: map['tags'] as String? ?? '',
      createdAt: DateTime.parse(map['created_at'] as String),
    );
  }

  Map<String, Object?> toMap({bool includeId = true}) {
    return {
      if (includeId && id != null) 'id': id,
      'name': name,
      'game_type': gameType,
      'url': url,
      'tags': tags,
      'created_at': createdAt.toIso8601String(),
    };
  }
}
