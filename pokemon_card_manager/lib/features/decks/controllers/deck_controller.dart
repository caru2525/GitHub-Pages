import 'package:flutter/foundation.dart';

import '../../../core/constants/game_types.dart';
import '../../../data/database/dao/card_dao.dart';
import '../../../data/database/dao/deck_cards_dao.dart';
import '../../../data/database/dao/deck_dao.dart';
import '../../../data/models/deck.dart';
import '../../../data/models/deck_card.dart';

/// デッキ一覧・デッキ編集（カードの追加・削除・枚数調整）を担当するコントローラ。
class DeckController extends ChangeNotifier {
  final DeckDao _deckDao;
  final DeckCardsDao _deckCardsDao;
  final CardDao _cardDao;

  DeckController({
    DeckDao? deckDao,
    DeckCardsDao? deckCardsDao,
    CardDao? cardDao,
  })  : _deckDao = deckDao ?? DeckDao(),
        _deckCardsDao = deckCardsDao ?? DeckCardsDao(),
        _cardDao = cardDao ?? CardDao();

  List<DeckModel> _decks = [];
  bool _isLoading = false;

  List<DeckModel> get decks => _decks;
  bool get isLoading => _isLoading;

  int? _currentDeckId;
  List<DeckCardWithCard> _deckCards = [];
  bool _isLoadingDeckCards = false;

  int? get currentDeckId => _currentDeckId;
  List<DeckCardWithCard> get deckCards => _deckCards;
  bool get isLoadingDeckCards => _isLoadingDeckCards;
  int get totalCardCount =>
      _deckCards.fold(0, (sum, item) => sum + item.deckCard.count);

  /// 採用枚数が所持枚数を超えているカードの種類数。
  int get shortageCardCount =>
      _deckCards.where((item) => item.deckCard.count > item.ownedCount).length;

  Future<void> loadDecks() async {
    _isLoading = true;
    notifyListeners();
    try {
      _decks = await _deckDao.findAll();
    } finally {
      _isLoading = false;
      notifyListeners();
    }
  }

  Future<DeckModel> createDeck(
    String name, {
    GameType gameType = GameType.other,
  }) async {
    final now = DateTime.now();
    final deck = DeckModel(
      name: name,
      gameType: gameType.id,
      sourceType: 'manual',
      createdAt: now,
      updatedAt: now,
    );
    final id = await _deckDao.insert(deck);
    final saved = deck.copyWith(id: id);
    _decks.insert(0, saved);
    notifyListeners();
    return saved;
  }

  Future<DeckModel?> findDeckById(int id) async {
    final cached = _decks.where((d) => d.id == id);
    if (cached.isNotEmpty) return cached.first;
    return _deckDao.findById(id);
  }

  Future<void> renameDeck(DeckModel deck, String newName) async {
    final updated = deck.copyWith(name: newName, updatedAt: DateTime.now());
    await _deckDao.update(updated);
    final index = _decks.indexWhere((d) => d.id == deck.id);
    if (index != -1) _decks[index] = updated;
    notifyListeners();
  }

  Future<void> deleteDeck(DeckModel deck) async {
    if (deck.id == null) return;
    await _deckCardsDao.deleteAllForDeck(deck.id!);
    await _deckDao.delete(deck.id!);
    _decks.removeWhere((d) => d.id == deck.id);
    notifyListeners();
  }

  /// デッキを複製する。デッキ内カードの採用枚数もすべてコピーする。
  Future<DeckModel> duplicateDeck(DeckModel deck) async {
    final now = DateTime.now();
    final copy = DeckModel(
      name: '${deck.name}のコピー',
      gameType: deck.gameType,
      sourceType: deck.sourceType,
      createdAt: now,
      updatedAt: now,
    );
    final newId = await _deckDao.insert(copy);
    final savedCopy = copy.copyWith(id: newId);

    final originalCards = await _deckCardsDao.findByDeckId(deck.id!);
    for (final card in originalCards) {
      await _deckCardsDao.insert(
        DeckCardModel(deckId: newId, cardId: card.cardId, count: card.count),
      );
    }

    _decks.insert(0, savedCopy);
    notifyListeners();
    return savedCopy;
  }

  Future<void> loadDeckCards(int deckId) async {
    _currentDeckId = deckId;
    _isLoadingDeckCards = true;
    notifyListeners();
    try {
      final deckCards = await _deckCardsDao.findByDeckId(deckId);
      final cardIds = deckCards.map((dc) => dc.cardId).toList();
      final cards = await _cardDao.findByIds(cardIds);
      final cardById = {for (final c in cards) c.id: c};

      _deckCards =
          deckCards.where((dc) => cardById.containsKey(dc.cardId)).map((dc) {
        final card = cardById[dc.cardId]!;
        return DeckCardWithCard(
          deckCard: dc,
          cardName: card.name,
          imagePath: card.imagePath,
          ownedCount: card.count,
        );
      }).toList();
    } finally {
      _isLoadingDeckCards = false;
      notifyListeners();
    }
  }

  Future<void> addCardToDeck(int deckId, int cardId) async {
    final existing = await _deckCardsDao.findByDeckAndCard(deckId, cardId);
    if (existing != null) {
      await _deckCardsDao.updateCount(existing.id!, existing.count + 1);
    } else {
      await _deckCardsDao.insert(
        DeckCardModel(deckId: deckId, cardId: cardId, count: 1),
      );
    }
    await loadDeckCards(deckId);
  }

  Future<void> updateDeckCardCount(int deckCardId, int count) async {
    if (count <= 0) {
      await _deckCardsDao.delete(deckCardId);
    } else {
      await _deckCardsDao.updateCount(deckCardId, count);
    }
    if (_currentDeckId != null) await loadDeckCards(_currentDeckId!);
  }

  Future<void> removeCardFromDeck(int deckCardId) async {
    await _deckCardsDao.delete(deckCardId);
    if (_currentDeckId != null) await loadDeckCards(_currentDeckId!);
  }
}
