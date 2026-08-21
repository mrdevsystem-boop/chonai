import 'package:flutter/material.dart';
import '../api_client.dart';
import '../tokens.dart';
import 'business_lead_screen.dart';

/// Screen: business (Mobile.dc.html `is.business`, AI advisor chat) —
/// GET /business/solutions?sort=ai_fit_score for the ranked catalog cards,
/// POST /ai/business/advisor for the chat input. `aiFitScore`/`rating`/
/// `trustedByCount` are static/seeded per Owner Decision 5 — never computed
/// here. The mockup's secondary "So sánh" button has no bound handler
/// (only `goToBusinessLead` is wired on the primary button) and Mobile
/// scope for Slice 07 covers only /toi/business + /toi/business/lead, so
/// it is rendered disabled rather than wired to an unspecified flow.
class BusinessScreen extends StatefulWidget {
  const BusinessScreen({super.key});
  @override
  State<BusinessScreen> createState() => _BusinessScreenState();
}

class _ChatMessage {
  final bool fromUser;
  final String text;
  _ChatMessage(this.fromUser, this.text);
}

class _BusinessScreenState extends State<BusinessScreen> {
  List<Map<String, dynamic>> _solutions = [];
  bool _loadingCatalog = true;
  String? _catalogError;

  final _inputController = TextEditingController();
  final List<_ChatMessage> _messages = [];
  bool _asking = false;
  String? _askError;

  @override
  void initState() {
    super.initState();
    _loadCatalog();
  }

  @override
  void dispose() {
    _inputController.dispose();
    super.dispose();
  }

  Future<void> _loadCatalog() async {
    try {
      final res = await ApiClient.get('/business/solutions?sort=ai_fit_score') as Map<String, dynamic>;
      final items = (res['items'] as List).cast<Map<String, dynamic>>();
      setState(() {
        _solutions = items;
        _loadingCatalog = false;
      });
    } on ApiException catch (e) {
      setState(() {
        _catalogError = e.message;
        _loadingCatalog = false;
      });
    }
  }

  Future<void> _ask() async {
    final text = _inputController.text.trim();
    if (text.isEmpty) return;
    setState(() {
      _messages.add(_ChatMessage(true, text));
      _asking = true;
      _askError = null;
    });
    _inputController.clear();
    try {
      final res = await ApiClient.post('/ai/business/advisor', {'needs': text}) as Map<String, dynamic>;
      setState(() => _messages.add(_ChatMessage(false, res['recommendations'] as String? ?? '')));
    } on ApiException catch (e) {
      setState(() => _askError = e.message);
    } finally {
      if (mounted) setState(() => _asking = false);
    }
  }

  void _goToLead() {
    Navigator.of(context).push(MaterialPageRoute(builder: (_) => const BusinessLeadScreen()));
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('AI Doanh nghiệp')),
      body: Column(
        children: [
          Expanded(
            child: ListView(
              padding: const EdgeInsets.fromLTRB(ChonaiSpacing.s16, ChonaiSpacing.s8, ChonaiSpacing.s16, ChonaiSpacing.s16),
              children: [
                Container(
                  padding: const EdgeInsets.all(ChonaiSpacing.s12),
                  decoration: const BoxDecoration(
                    color: ChonaiColors.backgroundSecondary,
                    borderRadius: BorderRadius.only(
                      topLeft: Radius.circular(ChonaiRadius.xl),
                      topRight: Radius.circular(ChonaiRadius.xl),
                      bottomRight: Radius.circular(ChonaiRadius.xl),
                      bottomLeft: Radius.circular(2),
                    ),
                  ),
                  child: const Text('Tôi có thể giúp gì cho doanh nghiệp của bạn?'),
                ),
                const SizedBox(height: ChonaiSpacing.s12),
                if (_loadingCatalog) const Padding(padding: EdgeInsets.all(ChonaiSpacing.s16), child: Center(child: CircularProgressIndicator())),
                if (_catalogError != null) Text(_catalogError!, style: const TextStyle(color: ChonaiColors.statusError)),
                for (final s in _solutions) _SolutionCard(solution: s, onGetConsultation: _goToLead),
                for (final m in _messages) _ChatBubble(message: m),
                if (_asking) const Padding(padding: EdgeInsets.symmetric(vertical: ChonaiSpacing.s8), child: Center(child: CircularProgressIndicator())),
                if (_askError != null) Text(_askError!, style: const TextStyle(color: ChonaiColors.statusError)),
              ],
            ),
          ),
          SafeArea(
            top: false,
            child: Padding(
              padding: const EdgeInsets.fromLTRB(ChonaiSpacing.s16, ChonaiSpacing.s8, ChonaiSpacing.s16, ChonaiSpacing.s12),
              child: Row(
                children: [
                  Expanded(
                    child: TextField(
                      controller: _inputController,
                      decoration: const InputDecoration(hintText: 'Bạn cần giải pháp gì?'),
                      onSubmitted: (_) => _ask(),
                    ),
                  ),
                  IconButton(icon: const Icon(Icons.send, color: ChonaiColors.actionPrimary), onPressed: _asking ? null : _ask),
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class _SolutionCard extends StatelessWidget {
  final Map<String, dynamic> solution;
  final VoidCallback onGetConsultation;
  const _SolutionCard({required this.solution, required this.onGetConsultation});

  @override
  Widget build(BuildContext context) {
    final name = solution['name'] as String? ?? '';
    final fitScore = solution['aiFitScore'] as int?;
    return Card(
      margin: const EdgeInsets.only(bottom: ChonaiSpacing.s12),
      child: Padding(
        padding: const EdgeInsets.all(ChonaiSpacing.s16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(name, style: const TextStyle(color: ChonaiColors.actionPrimary, fontWeight: FontWeight.w600, fontSize: 13)),
            if (fitScore != null) ...[
              const SizedBox(height: ChonaiSpacing.s8),
              ClipRRect(
                borderRadius: BorderRadius.circular(ChonaiRadius.sm),
                child: LinearProgressIndicator(
                  value: fitScore / 100,
                  minHeight: 6,
                  backgroundColor: ChonaiColors.backgroundSecondary,
                  valueColor: const AlwaysStoppedAnimation(ChonaiColors.actionPrimary),
                ),
              ),
              const SizedBox(height: ChonaiSpacing.s4),
              Text('$fitScore/100', style: const TextStyle(color: ChonaiColors.textSecondary, fontSize: 12)),
            ],
            const SizedBox(height: ChonaiSpacing.s8),
            Row(
              children: [
                Expanded(child: ElevatedButton(onPressed: onGetConsultation, child: const Text('Nhận tư vấn'))),
                const SizedBox(width: ChonaiSpacing.s8),
                Expanded(
                  child: OutlinedButton(
                    onPressed: null,
                    child: const Text('So sánh'),
                  ),
                ),
              ],
            ),
          ],
        ),
      ),
    );
  }
}

class _ChatBubble extends StatelessWidget {
  final _ChatMessage message;
  const _ChatBubble({required this.message});

  @override
  Widget build(BuildContext context) {
    return Align(
      alignment: message.fromUser ? Alignment.centerRight : Alignment.centerLeft,
      child: Container(
        margin: const EdgeInsets.only(top: ChonaiSpacing.s8),
        padding: const EdgeInsets.all(ChonaiSpacing.s12),
        constraints: BoxConstraints(maxWidth: MediaQuery.of(context).size.width * 0.85),
        decoration: BoxDecoration(
          color: message.fromUser ? ChonaiColors.actionSecondary : ChonaiColors.backgroundSecondary,
          borderRadius: BorderRadius.circular(ChonaiRadius.lg),
        ),
        child: Text(message.text),
      ),
    );
  }
}
