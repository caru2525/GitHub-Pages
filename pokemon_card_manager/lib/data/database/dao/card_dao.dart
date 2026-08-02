import 'package:sqflite/sqflite.dart';

import '../../models/card.dart';
import '../app_database.dart';

/// `cards` テーブルへのCRUD操作を提供するDAO。
class CardDao {
  static const String table = 'cards';

  Future<Database> get _db => AppDatabase.instance.database;

  Future<int> insert(CardModel card) async {
    final db = await _db;
    return db.insert(table, card.toMap(includeId: false));
  }

  Future<int> update(CardModel card) async {
    final db = await _db;
    return db.update(
      table,
      card.toMap(includeId: false),
      where: 'id = ?',
      whereArgs: [card.id],
    );
  }

  Future<int> updateCount(int id, int count) async {
    final db = await _db;
    return db.update(
      table,
      {'count': count, 'updated_at': DateTime.now().toIso8601String()},
      where: 'id = ?',
      whereArgs: [id],
    );
  }

  Future<int> delete(int id) async {
    final db = await _db;
    return db.delete(table, where: 'id = ?', whereArgs: [id]);
  }

  Future<CardModel?> findById(int id) async {
    final db = await _db;
    final rows =
        await db.query(table, where: 'id = ?', whereArgs: [id], limit: 1);
    if (rows.isEmpty) return null;
    return CardModel.fromMap(rows.first);
  }

  /// 完全一致でカード名を検索する（ネットデッキ照合用）。
  Future<CardModel?> findByName(String name) async {
    final db = await _db;
    final rows = await db.query(
      table,
      where: 'name = ?',
      whereArgs: [name],
      limit: 1,
    );
    if (rows.isEmpty) return null;
    return CardModel.fromMap(rows.first);
  }

  /// 複数のカード名をまとめて検索し、カード名をキーにしたマップで返す。
  ///
  /// ネットデッキの照合でカード1枚ごとにクエリを発行すると
  /// デッキ枚数分のラウンドトリップが発生するため、一括で取得する。
  Future<Map<String, CardModel>> findByNames(List<String> names) async {
    if (names.isEmpty) return {};
    final db = await _db;
    final uniqueNames = names.toSet().toList();
    final result = <String, CardModel>{};

    // SQLiteの変数上限(既定999)を超えないよう分割して問い合わせる。
    const chunkSize = 500;
    for (var start = 0; start < uniqueNames.length; start += chunkSize) {
      final end = (start + chunkSize).clamp(0, uniqueNames.length);
      final chunk = uniqueNames.sublist(start, end);
      final placeholders = List.filled(chunk.length, '?').join(',');
      final rows = await db.query(
        table,
        where: 'name IN ($placeholders)',
        whereArgs: chunk,
      );
      for (final row in rows) {
        final card = CardModel.fromMap(row);
        result[card.name] = card;
      }
    }
    return result;
  }

  Future<List<CardModel>> findAll({String? searchQuery}) async {
    final db = await _db;
    final rows = await db.query(
      table,
      where:
          searchQuery != null && searchQuery.isNotEmpty ? 'name LIKE ?' : null,
      whereArgs: searchQuery != null && searchQuery.isNotEmpty
          ? ['%$searchQuery%']
          : null,
      orderBy: 'updated_at DESC',
    );
    return rows.map(CardModel.fromMap).toList();
  }

  Future<List<CardModel>> findByIds(List<int> ids) async {
    if (ids.isEmpty) return [];
    final db = await _db;
    final placeholders = List.filled(ids.length, '?').join(',');
    final rows = await db.query(
      table,
      where: 'id IN ($placeholders)',
      whereArgs: ids,
    );
    return rows.map(CardModel.fromMap).toList();
  }
}
