import 'package:sqflite/sqflite.dart';

import '../../models/deck_card.dart';
import '../app_database.dart';

/// `deck_cards` テーブルへのCRUD操作を提供するDAO。
class DeckCardsDao {
  static const String table = 'deck_cards';

  Future<Database> get _db => AppDatabase.instance.database;

  Future<int> insert(DeckCardModel deckCard) async {
    final db = await _db;
    return db.insert(table, deckCard.toMap(includeId: false));
  }

  /// 複数のデッキカードをまとめて登録する（ネットデッキ取り込み用）。
  Future<void> insertAll(List<DeckCardModel> deckCards) async {
    if (deckCards.isEmpty) return;
    final db = await _db;
    final batch = db.batch();
    for (final deckCard in deckCards) {
      batch.insert(table, deckCard.toMap(includeId: false));
    }
    await batch.commit(noResult: true);
  }

  Future<int> updateCount(int id, int count) async {
    final db = await _db;
    return db.update(table, {'count': count}, where: 'id = ?', whereArgs: [id]);
  }

  Future<int> delete(int id) async {
    final db = await _db;
    return db.delete(table, where: 'id = ?', whereArgs: [id]);
  }

  Future<int> deleteByDeckAndCard(int deckId, int cardId) async {
    final db = await _db;
    return db.delete(
      table,
      where: 'deck_id = ? AND card_id = ?',
      whereArgs: [deckId, cardId],
    );
  }

  Future<DeckCardModel?> findByDeckAndCard(int deckId, int cardId) async {
    final db = await _db;
    final rows = await db.query(
      table,
      where: 'deck_id = ? AND card_id = ?',
      whereArgs: [deckId, cardId],
      limit: 1,
    );
    if (rows.isEmpty) return null;
    return DeckCardModel.fromMap(rows.first);
  }

  Future<List<DeckCardModel>> findByDeckId(int deckId) async {
    final db = await _db;
    final rows =
        await db.query(table, where: 'deck_id = ?', whereArgs: [deckId]);
    return rows.map(DeckCardModel.fromMap).toList();
  }

  Future<int> deleteAllForDeck(int deckId) async {
    final db = await _db;
    return db.delete(table, where: 'deck_id = ?', whereArgs: [deckId]);
  }
}
