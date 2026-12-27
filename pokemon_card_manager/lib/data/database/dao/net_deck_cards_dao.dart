import 'package:sqflite/sqflite.dart';

import '../../models/net_deck_card.dart';
import '../app_database.dart';

/// `net_deck_cards` テーブルへのCRUD操作を提供するDAO。
class NetDeckCardsDao {
  static const String table = 'net_deck_cards';

  Future<Database> get _db => AppDatabase.instance.database;

  Future<int> insert(NetDeckCardModel netDeckCard) async {
    final db = await _db;
    return db.insert(table, netDeckCard.toMap(includeId: false));
  }

  Future<void> insertAll(List<NetDeckCardModel> cards) async {
    final db = await _db;
    final batch = db.batch();
    for (final card in cards) {
      batch.insert(table, card.toMap(includeId: false));
    }
    await batch.commit(noResult: true);
  }

  Future<List<NetDeckCardModel>> findByNetDeckId(int netDeckId) async {
    final db = await _db;
    final rows = await db.query(
      table,
      where: 'net_deck_id = ?',
      whereArgs: [netDeckId],
    );
    return rows.map(NetDeckCardModel.fromMap).toList();
  }

  Future<int> deleteAllForNetDeck(int netDeckId) async {
    final db = await _db;
    return db.delete(table, where: 'net_deck_id = ?', whereArgs: [netDeckId]);
  }
}
