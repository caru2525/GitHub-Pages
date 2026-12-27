import 'package:flutter/foundation.dart';

import '../../../core/constants/game_types.dart';
import '../../../core/services/http_service.dart';
import '../../../core/utils/html_parser.dart';
import '../../../data/database/dao/card_dao.dart';
import '../../../data/database/dao/deck_cards_dao.dart';
import '../../../data/database/dao/deck_dao.dart';
import '../../../data/database/dao/net_deck_cards_dao.dart';
import '../../../data/database/dao/net_deck_dao.dart';
import '../../../data/models/deck.dart';
import '../../../data/models/deck_card.dart';
import '../../../data/models/net_deck.dart';
import '../../../data/models/net_deck_card.dart';

/// ネットデッキの取り込み（URL→HTML解析→所持枚数照合）を担当するコントローラ。
class NetDeckController extends ChangeNotifier {
  final HttpService _httpService;
  final NetDeckDao _netDeckDao;
  final NetDeckCardsDao _netDeckCardsDao;
  final CardDao _cardDao;
  final DeckDao _deckDao;
  final DeckCardsDao _deckCardsDao;

  NetDeckController({
    HttpService? httpService,
    NetDeckDao? netDeckDao,
    NetDeckCardsDao? netDeckCardsDao,
    CardDao? cardDao,
    DeckDao? deckDao,
    DeckCardsDao? deckCardsDao,
  })  : _httpService = httpService ?? HttpService(),
        _netDeckDao = netDeckDao ?? NetDeckDao(),
        _netDeckCardsDao = netDeckCardsDao ?? NetDeckCardsDao(),
        _cardDao = cardDao ?? CardDao(),
        _deckDao = deckDao ?? DeckDao(),
        _deckCardsDao = deckCardsDao ?? DeckCardsDao();

  List<NetDeckModel> _netDecks = [];
  bool _isLoadingList = false;

  bool _isFetching = false;
  String? _previewUrl;
  GameType _previewGameType = GameType.other;
  List<NetDeckCardWithStatus> _previewCards = [];
  String? _errorMessage;

  List<NetDeckCardWithStatus> _detailCards = [];
  bool _isLoadingDetail = false;

  List<NetDeckModel> get netDecks => _netDecks;
  bool get isLoadingList => _isLoadingList;

  bool get isFetching => _isFetching;
  String? get previewUrl => _previewUrl;
  List<NetDeckCardWithStatus> get previewCards => _previewCards;
  String? get errorMessage => _errorMessage;
  int get shortageCount => _previewCards.where((c) => c.isShort).length;

  List<NetDeckCardWithStatus> get detailCards => _detailCards;
  bool get isLoadingDetail => _isLoadingDetail;

  Future<void> loadNetDecks() async {
    _isLoadingList = true;
    notifyListeners();
    try {
      _netDecks = await _netDeckDao.findAll();
    } finally {
      _isLoadingList = false;
      notifyListeners();
    }
  }

  GameType get previewGameType => _previewGameType;

  /// URLからHTMLを取得し、カード名と必要枚数を解析。所持枚数と照合してプレビューを作る。
  ///
  /// 別ゲームに同名カードが存在しても誤判定しないよう、
  /// [gameType] を指定して所持枚数を照合する。
  Future<void> fetchAndParse(
    String url, {
    GameType gameType = GameType.other,
  }) async {
    _isFetching = true;
    _errorMessage = null;
    _previewCards = [];
    notifyListeners();

    try {
      final html = await _httpService.fetchHtml(url);
      final parsed = HtmlDeckParser.parse(html);

      if (parsed.isEmpty) {
        _errorMessage = 'カード情報を抽出できませんでした。対応していないページの可能性があります。';
        return;
      }

      final ownedByName = await _cardDao.findByNames(
        parsed.map((c) => c.cardName).toList(),
        gameTypeId: gameType == GameType.other ? null : gameType.id,
      );
      final statuses = parsed
          .map(
            (card) => NetDeckCardWithStatus(
              netDeckCard: NetDeckCardModel(
                netDeckId: 0,
                cardName: card.cardName,
                requiredCount: card.requiredCount,
              ),
              ownedCount: ownedByName[card.cardName]?.count ?? 0,
            ),
          )
          .toList();

      _previewUrl = url;
      _previewGameType = gameType;
      _previewCards = statuses;
    } on HttpServiceException catch (e) {
      _errorMessage = e.message;
    } catch (e) {
      _errorMessage = '取り込み中にエラーが発生しました: $e';
    } finally {
      _isFetching = false;
      notifyListeners();
    }
  }

  /// プレビュー中のネットデッキをDBに保存する。
  Future<NetDeckModel?> savePreviewAsNetDeck({
    required String name,
    String tags = '',
  }) async {
    if (_previewCards.isEmpty || _previewUrl == null) return null;

    final netDeck = NetDeckModel(
      name: name,
      gameType: _previewGameType.id,
      url: _previewUrl!,
      tags: tags,
      createdAt: DateTime.now(),
    );
    final id = await _netDeckDao.insert(netDeck);

    await _netDeckCardsDao.insertAll(
      _previewCards
          .map((c) => NetDeckCardModel(
                netDeckId: id,
                cardName: c.netDeckCard.cardName,
                requiredCount: c.netDeckCard.requiredCount,
              ))
          .toList(),
    );

    final result =
        NetDeckModel.fromMap({...netDeck.toMap(includeId: false), 'id': id});
    _netDecks.insert(0, result);
    _previewCards = [];
    _previewUrl = null;
    notifyListeners();
    return result;
  }

  Future<NetDeckModel?> findNetDeckById(int id) async {
    final cached = _netDecks.where((d) => d.id == id);
    if (cached.isNotEmpty) return cached.first;
    return _netDeckDao.findById(id);
  }

  Future<void> loadNetDeckDetail(int netDeckId) async {
    _isLoadingDetail = true;
    notifyListeners();
    try {
      final cards = await _netDeckCardsDao.findByNetDeckId(netDeckId);
      final netDeck = await findNetDeckById(netDeckId);
      final gameType = GameType.fromId(netDeck?.gameType);
      final ownedByName = await _cardDao.findByNames(
        cards.map((c) => c.cardName).toList(),
        gameTypeId: gameType == GameType.other ? null : gameType.id,
      );
      _detailCards = cards
          .map(
            (card) => NetDeckCardWithStatus(
              netDeckCard: card,
              ownedCount: ownedByName[card.cardName]?.count ?? 0,
            ),
          )
          .toList();
    } finally {
      _isLoadingDetail = false;
      notifyListeners();
    }
  }

  Future<int> deleteNetDeck(NetDeckModel netDeck) async {
    if (netDeck.id == null) return 0;
    await _netDeckCardsDao.deleteAllForNetDeck(netDeck.id!);
    final result = await _netDeckDao.delete(netDeck.id!);
    _netDecks.removeWhere((d) => d.id == netDeck.id);
    notifyListeners();
    return result;
  }

  /// ネットデッキのレシピをもとに、通常のデッキとして保存する。
  ///
  /// 所持していないカードはデッキに登録できないためスキップされる。
  Future<DeckModel?> importAsDeck(NetDeckModel netDeck) async {
    final netDeckId = netDeck.id;
    if (netDeckId == null) return null;

    final now = DateTime.now();
    final deck = DeckModel(
      name: netDeck.name,
      gameType: netDeck.gameType,
      sourceType: 'net_deck',
      createdAt: now,
      updatedAt: now,
    );
    final deckId = await _deckDao.insert(deck);

    final netDeckCards = await _netDeckCardsDao.findByNetDeckId(netDeckId);
    final gameType = GameType.fromId(netDeck.gameType);
    final ownedByName = await _cardDao.findByNames(
      netDeckCards.map((c) => c.cardName).toList(),
      gameTypeId: gameType == GameType.other ? null : gameType.id,
    );

    final deckCards = <DeckCardModel>[];
    for (final card in netDeckCards) {
      final ownedId = ownedByName[card.cardName]?.id;
      if (ownedId == null) continue;
      deckCards.add(
        DeckCardModel(
          deckId: deckId,
          cardId: ownedId,
          count: card.requiredCount,
        ),
      );
    }
    await _deckCardsDao.insertAll(deckCards);

    return deck.copyWith(id: deckId);
  }

  @override
  void dispose() {
    _httpService.dispose();
    super.dispose();
  }
}
