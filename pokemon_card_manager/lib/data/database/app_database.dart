import 'package:path/path.dart';
import 'package:sqflite/sqflite.dart';

/// SQLiteデータベースの初期化とシングルトンインスタンス管理。
class AppDatabase {
  AppDatabase._internal();

  static final AppDatabase instance = AppDatabase._internal();

  static const String dbName = 'pokemon_card_manager.db';

  /// スキーマバージョン。
  /// v2: ゲーム種別での絞り込みを高速化するインデックスを追加。
  static const int dbVersion = 2;

  Database? _database;

  Future<Database> get database async {
    final existing = _database;
    if (existing != null) return existing;
    final created = await _initDatabase();
    _database = created;
    return created;
  }

  Future<Database> _initDatabase() async {
    final databasesPath = await getDatabasesPath();
    final path = join(databasesPath, dbName);
    return openDatabase(
      path,
      version: dbVersion,
      onCreate: _onCreate,
      onUpgrade: _onUpgrade,
      onConfigure: (db) async {
        await db.execute('PRAGMA foreign_keys = ON');
      },
    );
  }

  /// 既存ユーザーのDBを新しいスキーマへ移行する。
  ///
  /// 既にインストール済みの端末では [_onCreate] が再実行されないため、
  /// 追加した索引はここで作る。
  Future<void> _onUpgrade(Database db, int oldVersion, int newVersion) async {
    if (oldVersion < 2) {
      await db.execute(
        'CREATE INDEX IF NOT EXISTS idx_cards_game_type ON cards (game_type)',
      );
      await db.execute(
        'CREATE INDEX IF NOT EXISTS idx_decks_game_type ON decks (game_type)',
      );
    }
  }

  Future<void> _onCreate(Database db, int version) async {
    await db.execute('''
      CREATE TABLE cards (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        number TEXT,
        game_type TEXT,
        type TEXT,
        text TEXT,
        rarity TEXT,
        count INTEGER NOT NULL DEFAULT 0,
        image_path TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      )
    ''');

    await db.execute('''
      CREATE TABLE decks (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        game_type TEXT,
        source_type TEXT NOT NULL DEFAULT 'manual',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      )
    ''');

    await db.execute('''
      CREATE TABLE deck_cards (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        deck_id INTEGER NOT NULL,
        card_id INTEGER NOT NULL,
        count INTEGER NOT NULL DEFAULT 1,
        FOREIGN KEY (deck_id) REFERENCES decks (id) ON DELETE CASCADE,
        FOREIGN KEY (card_id) REFERENCES cards (id) ON DELETE CASCADE
      )
    ''');

    await db.execute('''
      CREATE TABLE net_decks (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        game_type TEXT,
        url TEXT,
        tags TEXT,
        created_at TEXT NOT NULL
      )
    ''');

    await db.execute('''
      CREATE TABLE net_deck_cards (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        net_deck_id INTEGER NOT NULL,
        card_name TEXT NOT NULL,
        required_count INTEGER NOT NULL DEFAULT 1,
        FOREIGN KEY (net_deck_id) REFERENCES net_decks (id) ON DELETE CASCADE
      )
    ''');

    await db.execute('CREATE INDEX idx_cards_name ON cards (name)');
    await db.execute('CREATE INDEX idx_cards_game_type ON cards (game_type)');
    await db.execute('CREATE INDEX idx_decks_game_type ON decks (game_type)');
    await db
        .execute('CREATE INDEX idx_deck_cards_deck_id ON deck_cards (deck_id)');
    await db.execute(
        'CREATE INDEX idx_net_deck_cards_net_deck_id ON net_deck_cards (net_deck_id)');
  }

  Future<void> close() async {
    final db = _database;
    if (db != null) {
      await db.close();
      _database = null;
    }
  }
}
