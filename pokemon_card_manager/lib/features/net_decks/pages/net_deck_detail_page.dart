import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../../core/constants/app_colors.dart';
import '../../../core/constants/app_sizes.dart';
import '../../../core/constants/app_text_styles.dart';
import '../../../data/models/net_deck.dart';
import '../../../ui/components/app_button.dart';
import '../../../ui/layout/app_scaffold.dart';
import '../controllers/net_deck_controller.dart';
import '../widgets/net_deck_card_item.dart';

/// ネットデッキ詳細ページ。所持枚数との照合結果と、デッキとしての保存を行う。
class NetDeckDetailPage extends StatefulWidget {
  final int netDeckId;

  const NetDeckDetailPage({super.key, required this.netDeckId});

  @override
  State<NetDeckDetailPage> createState() => _NetDeckDetailPageState();
}

class _NetDeckDetailPageState extends State<NetDeckDetailPage> {
  NetDeckModel? _netDeck;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) async {
      final controller = context.read<NetDeckController>();
      final netDeck = await controller.findNetDeckById(widget.netDeckId);
      await controller.loadNetDeckDetail(widget.netDeckId);
      if (mounted) setState(() => _netDeck = netDeck);
    });
  }

  Future<void> _importAsDeck() async {
    final controller = context.read<NetDeckController>();
    final netDeck = _netDeck;
    if (netDeck == null) return;
    final deck = await controller.importAsDeck(netDeck);
    if (!mounted) return;
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
        content: Text(
          deck == null ? 'デッキへの保存に失敗しました' : '「${deck.name}」としてデッキに保存しました',
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    return AppScaffold(
      title: _netDeck?.name ?? 'ネットデッキ詳細',
      showBackButton: true,
      body: Consumer<NetDeckController>(
        builder: (context, controller, _) {
          if (controller.isLoadingDetail && controller.detailCards.isEmpty) {
            return const Center(child: CircularProgressIndicator());
          }
          final shortageCount =
              controller.detailCards.where((c) => c.isShort).length;
          return Column(
            children: [
              Padding(
                padding: const EdgeInsets.all(AppSizes.spacingMd),
                child: Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    Text(
                      shortageCount == 0
                          ? '全カード所持済み'
                          : '不足カード: $shortageCount種類',
                      style: AppTextStyles.heading3.copyWith(
                        color: shortageCount == 0
                            ? AppColors.success
                            : AppColors.danger,
                      ),
                    ),
                    AppButton(
                      label: 'デッキとして保存',
                      expand: false,
                      onPressed: _importAsDeck,
                    ),
                  ],
                ),
              ),
              Expanded(
                child: ListView.builder(
                  padding: const EdgeInsets.symmetric(
                      horizontal: AppSizes.spacingMd),
                  itemCount: controller.detailCards.length,
                  itemBuilder: (context, index) => NetDeckCardItem(
                    status: controller.detailCards[index],
                    index: index,
                  ),
                ),
              ),
            ],
          );
        },
      ),
    );
  }
}
