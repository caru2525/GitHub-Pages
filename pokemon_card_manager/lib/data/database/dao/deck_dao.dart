import 'package:sqflite/sqflite.dart';

import '../../models/deck.dart';
import '../app_database.dart';

/// `decks` テーブルへのCRUD操作を提供するDAO。
class DeckDao {
  static const String table = 'decks';

  Future<Database> get _db => AppDatabase.instance.database;

  Future<int> insert(DeckModel deck) async {
    final db = await _db;
    return db.insert(table, deck.toMap(includeId: false));
  }

  Future<int> update(DeckModel deck) async {
    final db = await _db;
    return db.update(
      table,
      deck.toMap(includeId: false),
      where: 'id = ?',
      whereArgs: [deck.id],
    );
  }

  Future<int> delete(int id) async {
    final db = await _db;
    return db.delete(table, where: 'id = ?', whereArgs: [id]);
  }

  Future<DeckModel?> findById(int id) async {
    final db = await _db;
    final rows =
        await db.query(table, where: 'id = ?', whereArgs: [id], limit: 1);
    if (rows.isEmpty) return null;
    return DeckModel.fromMap(rows.first);
  }

  Future<List<DeckModel>> findAll() async {
    final db = await _db;
    final rows = await db.query(table, orderBy: 'updated_at DESC');
    return rows.map(DeckModel.fromMap).toList();
  }
}
