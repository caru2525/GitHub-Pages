import 'package:sqflite/sqflite.dart';

import '../../models/net_deck.dart';
import '../app_database.dart';

/// `net_decks` テーブルへのCRUD操作を提供するDAO。
class NetDeckDao {
  static const String table = 'net_decks';

  Future<Database> get _db => AppDatabase.instance.database;

  Future<int> insert(NetDeckModel netDeck) async {
    final db = await _db;
    return db.insert(table, netDeck.toMap(includeId: false));
  }

  Future<int> delete(int id) async {
    final db = await _db;
    return db.delete(table, where: 'id = ?', whereArgs: [id]);
  }

  Future<NetDeckModel?> findById(int id) async {
    final db = await _db;
    final rows =
        await db.query(table, where: 'id = ?', whereArgs: [id], limit: 1);
    if (rows.isEmpty) return null;
    return NetDeckModel.fromMap(rows.first);
  }

  Future<List<NetDeckModel>> findAll() async {
    final db = await _db;
    final rows = await db.query(table, orderBy: 'created_at DESC');
    return rows.map(NetDeckModel.fromMap).toList();
  }
}
