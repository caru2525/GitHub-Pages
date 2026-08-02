import 'package:flutter/foundation.dart';

import '../../../core/utils/image_utils.dart';
import '../../../data/database/dao/card_dao.dart';
import '../../../data/models/card.dart';

/// カード一覧・所持枚数管理を担当するコントローラ。
class CardController extends ChangeNotifier {
  final CardDao _cardDao;

  CardController({CardDao? cardDao}) : _cardDao = cardDao ?? CardDao();

  List<CardModel> _cards = [];
  bool _isLoading = false;
  String _searchQuery = '';

  List<CardModel> get cards => _cards;
  bool get isLoading => _isLoading;
  String get searchQuery => _searchQuery;

  Future<void> loadCards() async {
    _isLoading = true;
    notifyListeners();
    try {
      _cards = await _cardDao.findAll(searchQuery: _searchQuery);
    } finally {
      _isLoading = false;
      notifyListeners();
    }
  }

  Future<void> search(String query) async {
    _searchQuery = query;
    await loadCards();
  }

  Future<CardModel?> findById(int id) => _cardDao.findById(id);

  /// カードを新規登録する。カード読み取り(OCR)・手動登録の両方から利用する。
  Future<CardModel> addCard(CardModel card) async {
    final id = await _cardDao.insert(card);
    final saved = card.copyWith(id: id);
    _cards.insert(0, saved);
    notifyListeners();
    return saved;
  }

  /// 既存カードの情報を更新する。
  Future<void> updateCard(CardModel card) async {
    await _cardDao.update(card);
    final index = _cards.indexWhere((c) => c.id == card.id);
    if (index != -1) {
      _cards[index] = card;
    }
    notifyListeners();
  }

  Future<void> updateCount(int cardId, int newCount) async {
    final safeCount = newCount < 0 ? 0 : newCount;
    await _cardDao.updateCount(cardId, safeCount);
    final index = _cards.indexWhere((c) => c.id == cardId);
    if (index != -1) {
      _cards[index] = _cards[index].copyWith(
        count: safeCount,
        updatedAt: DateTime.now(),
      );
    }
    // 検索で絞り込まれている等でメモリ上の一覧に存在しない場合でも、
    // DBは更新済みなので購読側には必ず通知する。
    notifyListeners();
  }

  Future<void> incrementCount(int cardId) async {
    final card = await _findCachedOrStored(cardId);
    if (card == null) return;
    await updateCount(cardId, card.count + 1);
  }

  Future<void> decrementCount(int cardId) async {
    final card = await _findCachedOrStored(cardId);
    if (card == null || card.count <= 0) return;
    await updateCount(cardId, card.count - 1);
  }

  /// メモリ上の一覧を優先しつつ、見つからない場合はDBから取得する。
  ///
  /// 一覧が検索で絞り込まれているとメモリ上に存在しないことがあるため、
  /// ここで必ずフォールバックする（以前は firstWhere が StateError を投げ、
  /// カード詳細画面の枚数変更でクラッシュしていた）。
  Future<CardModel?> _findCachedOrStored(int cardId) async {
    final index = _cards.indexWhere((c) => c.id == cardId);
    if (index != -1) return _cards[index];
    return _cardDao.findById(cardId);
  }

  Future<void> deleteCard(CardModel card) async {
    if (card.id == null) return;
    await _cardDao.delete(card.id!);
    await ImageUtils.deleteImage(card.imagePath);
    _cards.removeWhere((c) => c.id == card.id);
    notifyListeners();
  }
}
