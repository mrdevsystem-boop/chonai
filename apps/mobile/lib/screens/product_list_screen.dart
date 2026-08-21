import 'dart:async';
import 'package:flutter/material.dart';
import '../api_client.dart';
import '../models.dart';
import '../tokens.dart';
import 'product_widgets.dart';
import 'product_detail_screen.dart';

/// Screen: productList (Mobile.dc.html CN08, route /shopping/search) —
/// GET /shopping/products?q=. CHONAI_API_DB_CONTRACT.md §1, seeded data
/// only (Owner Decision 1) — no real merchant/price ingestion.
class ProductListScreen extends StatefulWidget {
  const ProductListScreen({super.key});
  @override
  State<ProductListScreen> createState() => _ProductListScreenState();
}

class _ProductListScreenState extends State<ProductListScreen> {
  final _searchController = TextEditingController();
  Timer? _debounce;
  List<Product>? _items;
  bool _loading = true;
  String? _error;

  @override
  void initState() {
    super.initState();
    _search('');
  }

  @override
  void dispose() {
    _debounce?.cancel();
    _searchController.dispose();
    super.dispose();
  }

  void _onQueryChanged(String q) {
    _debounce?.cancel();
    _debounce = Timer(const Duration(milliseconds: 400), () => _search(q));
  }

  Future<void> _search(String q) async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final path = q.isEmpty ? '/shopping/products' : '/shopping/products?q=${Uri.encodeQueryComponent(q)}';
      final res = await ApiClient.get(path) as Map<String, dynamic>;
      final items = (res['items'] as List).map((e) => Product.fromJson(e)).toList();
      if (mounted) setState(() => _items = items);
    } on ApiException catch (e) {
      if (mounted) setState(() => _error = e.message);
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Tìm sản phẩm')),
      body: Column(
        children: [
          Padding(
            padding: const EdgeInsets.all(ChonaiSpacing.s16),
            child: TextField(
              controller: _searchController,
              onChanged: _onQueryChanged,
              decoration: const InputDecoration(hintText: 'Tìm kiếm sản phẩm...', prefixIcon: Icon(Icons.search), border: OutlineInputBorder()),
            ),
          ),
          Expanded(
            child: Builder(builder: (context) {
              if (_loading && _items == null) return const Center(child: CircularProgressIndicator());
              if (_error != null) return Center(child: Text(_error!, style: const TextStyle(color: ChonaiColors.statusError)));
              if (_items == null || _items!.isEmpty) return const Center(child: Text('Không có sản phẩm', style: TextStyle(color: ChonaiColors.textTertiary)));
              return ListView(
                padding: const EdgeInsets.symmetric(horizontal: ChonaiSpacing.s16),
                children: [
                  for (final p in _items!)
                    ProductCard(
                      product: p,
                      onTap: () => Navigator.of(context).push(MaterialPageRoute(builder: (_) => ProductDetailScreen(productId: p.id))),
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
