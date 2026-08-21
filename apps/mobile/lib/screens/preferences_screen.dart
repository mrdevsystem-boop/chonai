import 'package:flutter/material.dart';
import '../api_client.dart';
import '../tokens.dart';

/// Screen: preferences (Mobile.dc.html `is.preferences`) —
/// GET/PATCH /ai-memory/preferences. Owner Decision 5: only interests,
/// budgetRange, preferredChannels are editable — the 4 reserved
/// `user_preferences` columns are never requested or rendered here.
/// `interests`/`preferredChannels` are free-text arrays with no fixed
/// catalog specified anywhere in the canonical docs (unlike Business's
/// chip-selected `needs`, which maps onto a real category enum) — edited
/// here as a simple add/remove chip list rather than inventing a catalog.
class PreferencesScreen extends StatefulWidget {
  const PreferencesScreen({super.key});
  @override
  State<PreferencesScreen> createState() => _PreferencesScreenState();
}

class _PreferencesScreenState extends State<PreferencesScreen> {
  List<String> _interests = [];
  List<String> _channels = [];
  final _budgetController = TextEditingController();
  final _interestController = TextEditingController();
  final _channelController = TextEditingController();
  bool _loading = true;
  bool _saving = false;
  String? _error;
  String? _saved;

  @override
  void initState() {
    super.initState();
    _load();
  }

  @override
  void dispose() {
    _budgetController.dispose();
    _interestController.dispose();
    _channelController.dispose();
    super.dispose();
  }

  Future<void> _load() async {
    try {
      final res = await ApiClient.get('/ai-memory/preferences') as Map<String, dynamic>;
      setState(() {
        _interests = (res['interests'] as List? ?? []).cast<String>();
        _channels = (res['preferredChannels'] as List? ?? []).cast<String>();
        _budgetController.text = res['budgetRange'] as String? ?? '';
        _loading = false;
      });
    } on ApiException catch (e) {
      setState(() {
        _error = e.message;
        _loading = false;
      });
    }
  }

  Future<void> _save() async {
    setState(() {
      _saving = true;
      _error = null;
      _saved = null;
    });
    try {
      await ApiClient.patch('/ai-memory/preferences', {
        'interests': _interests,
        'budgetRange': _budgetController.text.trim(),
        'preferredChannels': _channels,
      });
      setState(() => _saved = 'Đã lưu.');
    } on ApiException catch (e) {
      setState(() => _error = e.message);
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  void _addInterest() {
    final value = _interestController.text.trim();
    if (value.isEmpty || _interests.contains(value)) return;
    setState(() => _interests = [..._interests, value]);
    _interestController.clear();
  }

  void _addChannel() {
    final value = _channelController.text.trim();
    if (value.isEmpty || _channels.contains(value)) return;
    setState(() => _channels = [..._channels, value]);
    _channelController.clear();
  }

  @override
  Widget build(BuildContext context) {
    if (_loading) return const Scaffold(body: Center(child: CircularProgressIndicator()));

    return Scaffold(
      appBar: AppBar(title: const Text('Sở thích & thói quen')),
      body: ListView(
        padding: const EdgeInsets.all(ChonaiSpacing.s16),
        children: [
          const Text('Sở thích', style: TextStyle(color: ChonaiColors.textTertiary, fontSize: 12, fontWeight: FontWeight.w600)),
          const SizedBox(height: ChonaiSpacing.s8),
          Wrap(
            spacing: ChonaiSpacing.s8,
            runSpacing: ChonaiSpacing.s8,
            children: [
              for (final interest in _interests)
                Chip(label: Text(interest), onDeleted: () => setState(() => _interests = _interests.where((i) => i != interest).toList())),
            ],
          ),
          const SizedBox(height: ChonaiSpacing.s8),
          Row(
            children: [
              Expanded(child: TextField(controller: _interestController, decoration: const InputDecoration(hintText: 'Thêm sở thích'), onSubmitted: (_) => _addInterest())),
              IconButton(icon: const Icon(Icons.add_circle, color: ChonaiColors.actionPrimary), onPressed: _addInterest),
            ],
          ),
          const SizedBox(height: ChonaiSpacing.s16),
          const Text('Ngân sách phổ biến', style: TextStyle(color: ChonaiColors.textTertiary, fontSize: 12, fontWeight: FontWeight.w600)),
          const SizedBox(height: ChonaiSpacing.s8),
          TextField(controller: _budgetController, decoration: const InputDecoration(hintText: 'Ví dụ: 5-20 triệu')),
          const SizedBox(height: ChonaiSpacing.s16),
          const Text('Kênh mua sắm ưa thích', style: TextStyle(color: ChonaiColors.textTertiary, fontSize: 12, fontWeight: FontWeight.w600)),
          const SizedBox(height: ChonaiSpacing.s8),
          Wrap(
            spacing: ChonaiSpacing.s8,
            runSpacing: ChonaiSpacing.s8,
            children: [
              for (final channel in _channels)
                Chip(label: Text(channel), onDeleted: () => setState(() => _channels = _channels.where((c) => c != channel).toList())),
            ],
          ),
          const SizedBox(height: ChonaiSpacing.s8),
          Row(
            children: [
              Expanded(child: TextField(controller: _channelController, decoration: const InputDecoration(hintText: 'Thêm kênh (Shopee, Tiki...)'), onSubmitted: (_) => _addChannel())),
              IconButton(icon: const Icon(Icons.add_circle, color: ChonaiColors.actionPrimary), onPressed: _addChannel),
            ],
          ),
          const SizedBox(height: ChonaiSpacing.s24),
          if (_error != null) Padding(padding: const EdgeInsets.only(bottom: ChonaiSpacing.s12), child: Text(_error!, style: const TextStyle(color: ChonaiColors.statusError))),
          if (_saved != null) Padding(padding: const EdgeInsets.only(bottom: ChonaiSpacing.s12), child: Text(_saved!, style: const TextStyle(color: ChonaiColors.statusSuccess))),
          ElevatedButton(onPressed: _saving ? null : _save, child: Text(_saving ? 'Đang lưu...' : 'Lưu')),
        ],
      ),
    );
  }
}
