import 'package:flutter/material.dart';
import '../api_client.dart';
import '../models.dart';
import '../tokens.dart';
import 'product_widgets.dart';
import 'price_alert_screen.dart';
import 'product_compare_screen.dart';

/// Screen: productDetail (Mobile.dc.html CN09, route
/// /shopping/products/[id]) — GET /shopping/products/:id, GET
/// .../merchant-prices, GET /deal-radar/products/:id/price-history. The AI
/// verdict box calls the real POST /ai/shopping/assess (Owner Decision 3),
/// not fabricated text. "Mua ngay" (buy-now external redirect) is not
/// implemented — no external-link package exists in this project yet, and
/// adding one is outside Slice 06's approved scope; see
/// SLICE_06_IMPLEMENTATION_REPORT.md.
class ProductDetailScreen extends StatefulWidget {
  final String productId;
  const ProductDetailScreen({super.key, required this.productId});
  @override
  State<ProductDetailScreen> createState() => _ProductDetailScreenState();
}

class _ProductDetailScreenState extends State<ProductDetailScreen> {
  Product? _product;
  List<MerchantPriceRow>? _prices;
  PriceHistoryStats? _stats;
  String? _verdict;
  bool _loading = true;
  bool _assessing = false;
  String? _error;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    try {
      final results = await Future.wait([
        ApiClient.get('/shopping/products/${widget.productId}'),
        ApiClient.get('/shopping/products/${widget.productId}/merchant-prices'),
        ApiClient.get('/deal-radar/products/${widget.productId}/price-history?range=30d'),
      ]);
      setState(() {
        _product = Product.fromJson(results[0] as Map<String, dynamic>);
        _prices = ((results[1] as Map<String, dynamic>)['items'] as List).map((e) => MerchantPriceRow.fromJson(e)).toList();
        _stats = PriceHistoryStats.fromJson((results[2] as Map<String, dynamic>)['stats']);
      });
    } on ApiException catch (e) {
      setState(() => _error = e.message);
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _assess() async {
    setState(() => _assessing = true);
    try {
      final res = await ApiClient.post('/ai/shopping/assess', {'productId': widget.productId}) as Map<String, dynamic>;
      setState(() => _verdict = res['verdict'] as String?);
    } on ApiException catch (e) {
      setState(() => _verdict = e.message);
    } finally {
      if (mounted) setState(() => _assessing = false);
    }
  }

  String? get _lowestPrice {
    if (_prices == null || _prices!.isEmpty) return null;
    final sorted = [..._prices!]..sort((a, b) => (double.tryParse(a.price) ?? 0).compareTo(double.tryParse(b.price) ?? 0));
    return sorted.first.price;
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: Text(_product?.name ?? 'Chi tiết sản phẩm')),
      body: _loading
          ? const Center(child: CircularProgressIndicator())
          : _error != null
              ? Center(child: Text(_error!, style: const TextStyle(color: ChonaiColors.statusError)))
              : ListView(
                  padding: const EdgeInsets.all(ChonaiSpacing.s16),
                  children: [
                    Container(height: 160, decoration: BoxDecoration(color: ChonaiColors.backgroundSecondary, borderRadius: BorderRadius.circular(ChonaiRadius.lg))),
                    const SizedBox(height: ChonaiSpacing.s16),
                    Text(_product!.name, style: Theme.of(context).textTheme.titleLarge),
                    if (_lowestPrice != null) Text(formatVndPrice(_lowestPrice!), style: const TextStyle(color: ChonaiColors.actionPrimary, fontWeight: FontWeight.bold, fontSize: 16)),
                    if (_product!.dealScore != null) Padding(padding: const EdgeInsets.only(top: ChonaiSpacing.s8), child: DealScoreBadge(score: _product!.dealScore!)),
                    const SizedBox(height: ChonaiSpacing.s16),
                    Container(
                      padding: const EdgeInsets.all(ChonaiSpacing.s12),
                      decoration: BoxDecoration(color: ChonaiColors.actionSecondary, borderRadius: BorderRadius.circular(ChonaiRadius.md)),
                      child: _assessing
                          ? const Center(child: Padding(padding: EdgeInsets.all(4), child: SizedBox(height: 16, width: 16, child: CircularProgressIndicator(strokeWidth: 2))))
                          : _verdict != null
                              ? Text(_verdict!, style: const TextStyle(color: ChonaiColors.textSecondary, fontSize: 13))
                              : TextButton(onPressed: _assess, child: const Text('Xem đánh giá AI')),
                    ),
                    const SizedBox(height: ChonaiSpacing.s16),
                    if (_stats != null) ...[
                      const Text('LỊCH SỬ GIÁ', style: TextStyle(fontWeight: FontWeight.bold, color: ChonaiColors.textTertiary, fontSize: 12)),
                      const SizedBox(height: ChonaiSpacing.s8),
                      Text('Thấp nhất: ${formatVndPrice(_stats!.min.round().toString())}  ·  Cao nhất: ${formatVndPrice(_stats!.max.round().toString())}', style: const TextStyle(fontSize: 12, color: ChonaiColors.textTertiary)),
                      const SizedBox(height: ChonaiSpacing.s16),
                    ],
                    OutlinedButton(
                      onPressed: () => Navigator.of(context).push(MaterialPageRoute(builder: (_) => PriceAlertScreen(productId: widget.productId, currentPrice: _lowestPrice))),
                      child: const Text('Đặt cảnh báo giá'),
                    ),
                    const SizedBox(height: ChonaiSpacing.s8),
                    OutlinedButton(
                      onPressed: () => Navigator.of(context).push(MaterialPageRoute(builder: (_) => ProductCompareScreen(initialProductId: widget.productId))),
                      child: const Text('So sánh sản phẩm'),
                    ),
                  ],
                ),
    );
  }
}
