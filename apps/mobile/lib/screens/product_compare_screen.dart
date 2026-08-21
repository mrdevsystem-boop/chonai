import 'package:flutter/material.dart';
import '../api_client.dart';
import '../models.dart';
import '../tokens.dart';
import 'product_widgets.dart';

/// Screen: productCompare (Mobile.dc.html CN11, route /shopping/compare) —
/// POST /shopping/products/compare. The design's comparison table also
/// shows a "Rating" row — no rating field exists anywhere in the Slice 06
/// backend (CHONAI_API_DB_CONTRACT.md §1's `products` shape has none), so
/// that row is omitted rather than fabricated. "Price" is resolved via a
/// per-product merchant-prices lookup after compare returns, since
/// POST /shopping/products/compare itself returns bare Product rows (price
/// lives on product_merchant_prices, not on Product).
class ProductCompareScreen extends StatefulWidget {
  final String initialProductId;
  const ProductCompareScreen({super.key, required this.initialProductId});
  @override
  State<ProductCompareScreen> createState() => _ProductCompareScreenState();
}

class _ProductCompareScreenState extends State<ProductCompareScreen> {
  List<Product>? _candidates;
  List<Product>? _compared;
  final Map<String, String?> _lowestPrices = {};
  bool _loading = true;
  String? _error;

  @override
  void initState() {
    super.initState();
    _loadCandidates();
  }

  Future<void> _loadCandidates() async {
    try {
      final res = await ApiClient.get('/shopping/products') as Map<String, dynamic>;
      final all = (res['items'] as List).map((e) => Product.fromJson(e)).toList();
      setState(() => _candidates = all.where((p) => p.id != widget.initialProductId).toList());
    } on ApiException catch (e) {
      setState(() => _error = e.message);
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _compareWith(String otherProductId) async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final res = await ApiClient.post('/shopping/products/compare', {
        'productIds': [widget.initialProductId, otherProductId],
      }) as Map<String, dynamic>;
      final items = (res['items'] as List).map((e) => Product.fromJson(e)).toList();
      for (final p in items) {
        final pricesRes = await ApiClient.get('/shopping/products/${p.id}/merchant-prices') as Map<String, dynamic>;
        final rows = (pricesRes['items'] as List).map((e) => MerchantPriceRow.fromJson(e)).toList();
        rows.sort((a, b) => (double.tryParse(a.price) ?? 0).compareTo(double.tryParse(b.price) ?? 0));
        _lowestPrices[p.id] = rows.isNotEmpty ? rows.first.price : null;
      }
      setState(() => _compared = items);
    } on ApiException catch (e) {
      setState(() => _error = e.message);
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('So sánh sản phẩm')),
      body: _loading
          ? const Center(child: CircularProgressIndicator())
          : _error != null
              ? Center(child: Text(_error!, style: const TextStyle(color: ChonaiColors.statusError)))
              : _compared != null
                  ? _buildTable(_compared!)
                  : _buildPicker(),
    );
  }

  Widget _buildPicker() {
    if (_candidates == null || _candidates!.isEmpty) {
      return const Center(child: Text('Không có sản phẩm khác để so sánh', style: TextStyle(color: ChonaiColors.textTertiary)));
    }
    return ListView(
      padding: const EdgeInsets.all(ChonaiSpacing.s16),
      children: [
        const Text('Chọn một sản phẩm để so sánh', style: TextStyle(color: ChonaiColors.textTertiary, fontSize: 13)),
        const SizedBox(height: ChonaiSpacing.s12),
        for (final p in _candidates!) ProductCard(product: p, onTap: () => _compareWith(p.id)),
      ],
    );
  }

  Widget _buildTable(List<Product> items) {
    return Padding(
      padding: const EdgeInsets.all(ChonaiSpacing.s16),
      child: Table(
        border: TableBorder.all(color: ChonaiColors.borderDefault),
        columnWidths: const {0: FlexColumnWidth(1)},
        children: [
          TableRow(children: [
            const Padding(padding: EdgeInsets.all(ChonaiSpacing.s8), child: Text('')),
            for (final p in items) Padding(padding: const EdgeInsets.all(ChonaiSpacing.s8), child: Text(p.name, style: const TextStyle(fontWeight: FontWeight.bold))),
          ]),
          TableRow(children: [
            const Padding(padding: EdgeInsets.all(ChonaiSpacing.s8), child: Text('Giá', style: TextStyle(color: ChonaiColors.textTertiary))),
            for (final p in items)
              Padding(padding: const EdgeInsets.all(ChonaiSpacing.s8), child: Text(_lowestPrices[p.id] != null ? formatVndPrice(_lowestPrices[p.id]!) : '—')),
          ]),
          TableRow(children: [
            const Padding(padding: EdgeInsets.all(ChonaiSpacing.s8), child: Text('Deal Score', style: TextStyle(color: ChonaiColors.textTertiary))),
            for (final p in items) Padding(padding: const EdgeInsets.all(ChonaiSpacing.s8), child: Text(p.dealScore?.toString() ?? '—')),
          ]),
        ],
      ),
    );
  }
}
