import 'package:flutter/material.dart';
import '../api_client.dart';
import '../auth_prompt.dart';
import '../models.dart';
import '../tokens.dart';
import 'product_widgets.dart';
import 'product_detail_screen.dart';
import 'product_list_screen.dart';

/// Screen: dealRadar (Mobile.dc.html CN02, route /deal) — canonical 3rd
/// top-level tab. GET /deal-radar/watchlist?status=. Replaces the Slice 05
/// coming-soon placeholder now that the approved CRUD/read surface exists
/// (Owner Decision 1, Slice 06). Real seed-data-backed content — no price
/// ingestion, billing, or subscription-upgrade behavior.
///
/// The two filter chips in Mobile.dc.html ("Đang có deal"/"Đang theo dõi")
/// map directly onto the two real, non-terminal watchlist statuses
/// (target_reached/watching) — no invented grouping. The mockup's
/// per-item progress bar (target price vs. live price) and its "AI chọn
/// giúp tôi" CTA both require data/behavior this slice doesn't build
/// (a live current-price-vs-target ratio per row, and an unspecified
/// "AI picks for me" action with no approved endpoint) — omitted rather
/// than fabricated; see SLICE_06_IMPLEMENTATION_REPORT.md.
class DealRadarScreen extends StatefulWidget {
  const DealRadarScreen({super.key});
  @override
  State<DealRadarScreen> createState() => _DealRadarScreenState();
}

class _DealRadarScreenState extends State<DealRadarScreen> {
  String _statusFilter = 'target_reached';
  List<WatchlistItem>? _items;
  final Map<String, Product> _products = {};
  bool _loading = true;
  bool _needsAuth = false;
  String? _error;

  @override
  void initState() {
    super.initState();
    _load();
  }

  /// Phase 7B (Mobile public-first audit): Deal is a top-level tab reachable
  /// without ever passing through Family. A guest's 401 here now sets
  /// `_needsAuth` (checked below the always-rendered header/filter chips —
  /// see nav_shell_test.dart, which asserts those render regardless of
  /// load state) instead of the raw `_error` text.
  Future<void> _load() async {
    setState(() {
      _loading = true;
      _error = null;
      _needsAuth = false;
    });
    try {
      final res = await ApiClient.get('/deal-radar/watchlist?status=$_statusFilter') as Map<String, dynamic>;
      final items = (res['items'] as List).map((e) => WatchlistItem.fromJson(e)).toList();
      await Future.wait(items.map((item) async {
        if (_products.containsKey(item.productId)) return;
        try {
          final p = await ApiClient.get('/shopping/products/${item.productId}') as Map<String, dynamic>;
          _products[item.productId] = Product.fromJson(p);
        } on ApiException {
          // Product lookup failing for one row must not break the whole list.
        }
      }));
      if (mounted) setState(() => _items = items);
    } on ApiException catch (e) {
      setState(() {
        if (e.code == 'UNAUTHORIZED') {
          _needsAuth = true;
        } else {
          _error = e.message;
        }
      });
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  void _selectFilter(String status) {
    setState(() => _statusFilter = status);
    _load();
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      body: Column(
        children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(ChonaiSpacing.s16, ChonaiSpacing.s16, ChonaiSpacing.s16, ChonaiSpacing.s8),
            child: Row(
              children: [
                Expanded(child: Text('Deal Radar', style: Theme.of(context).textTheme.headlineSmall)),
                IconButton(
                  icon: const Icon(Icons.add, color: ChonaiColors.actionPrimary),
                  tooltip: 'Tìm sản phẩm để theo dõi',
                  onPressed: () => Navigator.of(context).push(MaterialPageRoute(builder: (_) => const ProductListScreen())),
                ),
              ],
            ),
          ),
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: ChonaiSpacing.s16),
            child: Row(
              children: [
                ChoiceChip(label: const Text('Đang có deal'), selected: _statusFilter == 'target_reached', onSelected: (_) => _selectFilter('target_reached')),
                const SizedBox(width: ChonaiSpacing.s8),
                ChoiceChip(label: const Text('Đang theo dõi'), selected: _statusFilter == 'watching', onSelected: (_) => _selectFilter('watching')),
              ],
            ),
          ),
          Expanded(
            child: Builder(builder: (context) {
              if (_loading) return const Center(child: CircularProgressIndicator());
              if (_needsAuth) {
                return AuthRequiredPrompt(message: 'Đăng nhập để xem Deal Radar của bạn.', onAuthenticated: _load);
              }
              if (_error != null) return Center(child: Text(_error!, style: const TextStyle(color: ChonaiColors.statusError)));
              if (_items == null || _items!.isEmpty) {
                return const Center(child: Text('Chưa theo dõi sản phẩm nào', style: TextStyle(color: ChonaiColors.textTertiary)));
              }
              return ListView(
                padding: const EdgeInsets.all(ChonaiSpacing.s16),
                children: [
                  for (final item in _items!)
                    if (_products[item.productId] != null)
                      ProductCard(
                        product: _products[item.productId]!,
                        priceLabel: item.targetPrice != null ? 'Mục tiêu: ${formatVndPrice(item.targetPrice!)}' : null,
                        onTap: () => Navigator.of(context).push(MaterialPageRoute(builder: (_) => ProductDetailScreen(productId: item.productId))),
                      ),
                ],
              );
            }),
          ),
        ],
      ),
    );
  }
}
