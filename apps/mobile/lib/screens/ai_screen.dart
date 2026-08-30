import 'dart:async';
import 'package:flutter/material.dart';
import '../api_client.dart';
import '../auth_prompt.dart';
import '../current_family.dart';
import '../models.dart';
import '../tokens.dart';

/// Screen: ai (route /ai) — POST /ai/conversations/:id/messages,
/// POST /ai/actions/:id/confirm|cancel, GET /ai/suggestions. Family-scoped.
class AiScreen extends StatefulWidget {
  const AiScreen({super.key});
  @override
  State<AiScreen> createState() => _AiScreenState();
}

class _AiScreenState extends State<AiScreen> {
  String? _conversationId;
  List<AiMessage> _messages = [];
  List<AiSuggestion> _suggestions = [];
  AiAction? _pendingAction;
  final _inputController = TextEditingController();
  bool _loading = true;
  bool _sending = false;
  bool _needsAuth = false;
  String? _error;
  final _scrollController = ScrollController();

  @override
  void initState() {
    super.initState();
    _load();
  }

  /// Phase 7B (Mobile public-first audit): AI is a top-level tab reachable
  /// without ever passing through Family, and `fetchCurrentFamily()` here
  /// keeps its default (gated) behavior — a guest's `/families` call still
  /// 401s. Previously that just became raw `_error` text under the AppBar;
  /// now an UNAUTHORIZED result sets `_needsAuth` so `build()` can show
  /// `AuthRequiredPrompt` instead, same treatment as Family/Deal/Tôi.
  Future<void> _load() async {
    setState(() {
      _error = null;
      _needsAuth = false;
    });
    try {
      final family = await fetchCurrentFamily();
      if (family == null) {
        setState(() => _loading = false);
        return;
      }
      final existing = await ApiClient.get('/ai/conversations?familyId=${family.id}') as List<dynamic>;
      if (existing.isNotEmpty) {
        _conversationId = existing.first['id'];
        final detail = await ApiClient.get('/ai/conversations/$_conversationId') as Map<String, dynamic>;
        _messages = (detail['messages'] as List).map((e) => AiMessage.fromJson(e)).toList();
        if (detail['pendingAction'] != null) {
          _pendingAction = AiAction.fromJson(detail['pendingAction']);
        }
      } else {
        final created = await ApiClient.post('/ai/conversations', {'familyId': family.id}) as Map<String, dynamic>;
        _conversationId = created['id'];
      }

      final suggestions = await ApiClient.get('/ai/suggestions?familyId=${family.id}') as List<dynamic>;
      _suggestions = suggestions.map((e) => AiSuggestion.fromJson(e)).toList();
    } on ApiException catch (e) {
      if (e.code == 'UNAUTHORIZED') {
        _needsAuth = true;
      } else {
        _error = e.message;
      }
    } finally {
      if (mounted) setState(() => _loading = false);
    }
    _scrollToBottom();
  }

  void _scrollToBottom() {
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (_scrollController.hasClients) {
        _scrollController.animateTo(_scrollController.position.maxScrollExtent, duration: const Duration(milliseconds: 200), curve: Curves.easeOut);
      }
    });
  }

  Future<void> _send(String text) async {
    if (_conversationId == null || text.trim().isEmpty || _sending) return;
    setState(() {
      _sending = true;
      _error = null;
    });
    try {
      final res = await ApiClient.post('/ai/conversations/$_conversationId/messages', {'content': text}) as Map<String, dynamic>;
      final newMessages = (res['messages'] as List).map((e) => AiMessage.fromJson(e)).toList();
      setState(() {
        _messages = [..._messages, ...newMessages];
        _pendingAction = res['action'] != null ? AiAction.fromJson(res['action']) : null;
        _inputController.clear();
      });
    } on ApiException catch (e) {
      setState(() => _error = e.message);
    } finally {
      if (mounted) setState(() => _sending = false);
      _scrollToBottom();
    }
  }

  Future<void> _confirmAction() async {
    final action = _pendingAction;
    if (action == null) return;
    try {
      final updated = await ApiClient.post('/ai/actions/${action.id}/confirm') as Map<String, dynamic>;
      setState(() => _pendingAction = AiAction.fromJson(updated));
      _pollAction(action.id);
    } on ApiException catch (e) {
      setState(() => _error = e.message);
    }
  }

  Future<void> _cancelAction() async {
    final action = _pendingAction;
    if (action == null) return;
    try {
      final updated = await ApiClient.post('/ai/actions/${action.id}/cancel') as Map<String, dynamic>;
      setState(() => _pendingAction = AiAction.fromJson(updated));
    } on ApiException catch (e) {
      setState(() => _error = e.message);
    }
  }

  void _pollAction(String id, [int attempt = 0]) {
    if (attempt > 20) return;
    Timer(const Duration(milliseconds: 500), () async {
      if (!mounted) return;
      final updated = await ApiClient.get('/ai/actions/$id') as Map<String, dynamic>;
      final action = AiAction.fromJson(updated);
      if (!mounted) return;
      setState(() => _pendingAction = action);
      if (action.status == 'CONFIRMED' || action.status == 'EXECUTING') _pollAction(id, attempt + 1);
    });
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Trợ lý AI')),
      body: Builder(builder: (context) {
        if (_loading) return const Center(child: CircularProgressIndicator());
        if (_needsAuth) {
          return AuthRequiredPrompt(message: 'Đăng nhập để trò chuyện với AI.', onAuthenticated: _load);
        }
        if (_error != null && _messages.isEmpty) return Center(child: Text(_error!, style: const TextStyle(color: ChonaiColors.statusError)));
        return Column(
          children: [
            Expanded(
              child: ListView(
                controller: _scrollController,
                padding: const EdgeInsets.all(ChonaiSpacing.s16),
                children: [
                  if (_messages.isEmpty && _suggestions.isNotEmpty)
                    Wrap(
                      spacing: ChonaiSpacing.s8,
                      children: _suggestions
                          .map((s) => ActionChip(label: Text(s.text), onPressed: () => _send(s.text)))
                          .toList(),
                    ),
                  for (final m in _messages) _MessageBubble(message: m),
                  if (_pendingAction != null)
                    _ActionCard(action: _pendingAction!, onConfirm: _confirmAction, onCancel: _cancelAction),
                ],
              ),
            ),
            if (_error != null) Padding(padding: const EdgeInsets.all(ChonaiSpacing.s8), child: Text(_error!, style: const TextStyle(color: ChonaiColors.statusError))),
            SafeArea(
              child: Padding(
                padding: const EdgeInsets.all(ChonaiSpacing.s16),
                child: Row(
                  children: [
                    Expanded(
                      child: TextField(
                        controller: _inputController,
                        enabled: !_sending && _conversationId != null,
                        decoration: const InputDecoration(hintText: 'Nhắn cho trợ lý...', border: OutlineInputBorder()),
                        onSubmitted: _send,
                      ),
                    ),
                    IconButton(
                      icon: const Icon(Icons.send, color: ChonaiColors.actionPrimary),
                      onPressed: _sending ? null : () => _send(_inputController.text),
                    ),
                  ],
                ),
              ),
            ),
          ],
        );
      }),
    );
  }
}

/// COMPONENT_SPEC.md AIMessage: role, text, timestamp. Variants: user/assistant.
class _MessageBubble extends StatelessWidget {
  final AiMessage message;
  const _MessageBubble({required this.message});

  @override
  Widget build(BuildContext context) {
    final isUser = message.role == 'user';
    return Align(
      alignment: isUser ? Alignment.centerRight : Alignment.centerLeft,
      child: Container(
        constraints: BoxConstraints(maxWidth: MediaQuery.of(context).size.width * 0.85),
        margin: const EdgeInsets.only(bottom: ChonaiSpacing.s12),
        padding: const EdgeInsets.symmetric(horizontal: ChonaiSpacing.s16, vertical: ChonaiSpacing.s12),
        decoration: BoxDecoration(
          color: isUser ? ChonaiColors.actionPrimary : ChonaiColors.backgroundSecondary,
          borderRadius: BorderRadius.circular(ChonaiRadius.lg),
        ),
        child: Text(message.content, style: TextStyle(color: isUser ? ChonaiColors.textInverse : ChonaiColors.textPrimary)),
      ),
    );
  }
}

/// COMPONENT_SPEC.md AIActionCard: title, description, actionType, payloadSummary, state, onConfirm, onCancel.
class _ActionCard extends StatelessWidget {
  final AiAction action;
  final VoidCallback onConfirm;
  final VoidCallback onCancel;
  const _ActionCard({required this.action, required this.onConfirm, required this.onCancel});

  static const _stateLabel = {
    'PROPOSED': 'Chờ xác nhận',
    'CONFIRMED': 'Đã xác nhận',
    'EXECUTING': 'Đang thực hiện...',
    'COMPLETED': 'Hoàn thành',
    'FAILED': 'Thất bại',
    'CANCELLED': 'Đã huỷ',
  };

  @override
  Widget build(BuildContext context) {
    return Container(
      margin: const EdgeInsets.only(bottom: ChonaiSpacing.s12),
      padding: const EdgeInsets.all(ChonaiSpacing.s16),
      decoration: BoxDecoration(
        border: Border.all(color: ChonaiColors.actionPrimary),
        borderRadius: BorderRadius.circular(ChonaiRadius.lg),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(action.title, style: const TextStyle(fontWeight: FontWeight.bold)),
          const SizedBox(height: ChonaiSpacing.s4),
          Text(_stateLabel[action.status] ?? action.status, style: const TextStyle(color: ChonaiColors.textTertiary, fontSize: 12)),
          if (action.resultSummary != null) Padding(padding: const EdgeInsets.only(top: ChonaiSpacing.s8), child: Text(action.resultSummary!)),
          if (action.errorMessage != null)
            Padding(padding: const EdgeInsets.only(top: ChonaiSpacing.s8), child: Text(action.errorMessage!, style: const TextStyle(color: ChonaiColors.statusError))),
          if (action.status == 'PROPOSED')
            Padding(
              padding: const EdgeInsets.only(top: ChonaiSpacing.s12),
              child: Row(
                children: [
                  ElevatedButton(onPressed: onConfirm, child: const Text('Xác nhận')),
                  const SizedBox(width: ChonaiSpacing.s8),
                  OutlinedButton(onPressed: onCancel, child: const Text('Huỷ')),
                ],
              ),
            ),
        ],
      ),
    );
  }
}
