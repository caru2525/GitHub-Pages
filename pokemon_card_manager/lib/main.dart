import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import 'app.dart';
import 'features/card_reading/controllers/card_reading_controller.dart';
import 'features/cards/controllers/card_controller.dart';
import 'features/decks/controllers/deck_controller.dart';
import 'features/net_decks/controllers/net_deck_controller.dart';

void main() {
  WidgetsFlutterBinding.ensureInitialized();
  runApp(
    MultiProvider(
      providers: [
        ChangeNotifierProvider(create: (_) => CardController()),
        ChangeNotifierProvider(create: (_) => DeckController()),
        ChangeNotifierProvider(create: (_) => NetDeckController()),
        ChangeNotifierProvider(create: (_) => CardReadingController()),
      ],
      child: const PokemonCardManagerApp(),
    ),
  );
}
