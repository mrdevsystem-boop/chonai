import 'package:flutter/material.dart';
import '../api_client.dart';
import '../tokens.dart';
import 'product_widgets.dart';

/// Screen: priceAlert (Mobile.dc.html CN10, route
/// /shopping/products/[id]/price-alert) — POST /deal-radar/price-alerts.
/// Only `target_reached` alerts are created here (the only slider shown in
/// the approved design); `price_drop_amount`/`price_increase` alert types
/// exist in the API but have no corresponding UI entry point anywhere in
/// the canonical screen registry — not invented here.
class PriceAlertScreen extends StatefulWidget {
  final String productId;
  final String? currentPrice;
  const PriceAlertScreen({super.key, required this.productId, this.currentPrice});
  @override
  State<PriceAlertScreen> createState() => _PriceAlertScreenState();
}

class _PriceAlertScreenState extends State<PriceAlertScreen> {
  late double _targetPrice;
  final Set<String> _channels = {'app'};
  bool _saving = false;
  String? _error;

  @override
  void initState() {
    super.initState();
    final current = double.tryParse(widget.currentPrice ?? '') ?? 10000000;
    _targetPrice = current * 0.9;
  }

  void _toggleChannel(String channel) {
    setState(() {
      if (_channels.contains(channel)) {
        _channels.remove(channel);
      } else {
        _channels.add(channel);
      }
    });
  }

  Future<void> _save() async {
    if (_channels.isEmpty) {
      setState(() => _error = 'Chọn ít nhất một kênh nhận cảnh báo');
      return;
    }
    setState(() {
      _saving = true;
      _error = null;
    });
    try {
      await ApiClient.post('/deal-radar/price-alerts', {
        'productId': widget.productId,
        'alertType': 'target_reached',
        'targetPrice': _targetPrice.round(),
        'channels': _channels.toList(),
        'frequency': 'immediate',
      });
      if (mounted) Navigator.of(context).pop(true);
    } on ApiException catch (e) {
      setState(() => _error = e.message);
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final maxPrice = (double.tryParse(widget.currentPrice ?? '') ?? 10000000) * 1.2;
    return Scaffold(
      appBar: AppBar(title: const Text('Đặt cảnh báo giá')),
      body: Padding(
        padding: const EdgeInsets.all(ChonaiSpacing.s16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            const Text('Giá mục tiêu', style: TextStyle(color: ChonaiColors.textSecondary, fontSize: 13)),
            Text(formatVndPrice(_targetPrice.round().toString()), style: const TextStyle(color: ChonaiColors.actionPrimary, fontWeight: FontWeight.bold, fontSize: 18)),
            Slider(
              value: _targetPrice.clamp(0, maxPrice),
              min: 0,
              max: maxPrice,
              onChanged: (v) => setState(() => _targetPrice = v),
            ),
            const SizedBox(height: ChonaiSpacing.s16),
            const Text('Kênh nhận cảnh báo', style: TextStyle(color: ChonaiColors.textTertiary, fontSize: 12, fontWeight: FontWeight.w600)),
            const SizedBox(height: ChonaiSpacing.s8),
            Wrap(
              spacing: ChonaiSpacing.s8,
              children: [
                for (final c in const [('app', 'App'), ('email', 'Email'), ('sms', 'SMS')])
                  FilterChip(label: Text(c.$2), selected: _channels.contains(c.$1), onSelected: (_) => _toggleChannel(c.$1)),
              ],
            ),
            const SizedBox(height: ChonaiSpacing.s24),
            if (_error != null) Padding(padding: const EdgeInsets.only(bottom: ChonaiSpacing.s12), child: Text(_error!, style: const TextStyle(color: ChonaiColors.statusError))),
            ElevatedButton(onPressed: _saving ? null : _save, child: Text(_saving ? 'Đang lưu...' : 'Lưu')),
          ],
        ),
      ),
    );
  }
}
