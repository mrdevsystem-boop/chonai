import 'package:flutter/material.dart';
import '../api_client.dart';
import '../models.dart';
import '../tokens.dart';

/// Screen: notifications (route /notifications) — GET /notifications,
/// PATCH /notifications/read-all (C11).
class NotificationsScreenBody extends StatefulWidget {
  const NotificationsScreenBody({super.key});
  @override
  State<NotificationsScreenBody> createState() => _NotificationsScreenBodyState();
}

class _NotificationsScreenBodyState extends State<NotificationsScreenBody> {
  List<AppNotification>? _items;
  String? _error;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    setState(() => _error = null);
    try {
      final data = await ApiClient.get('/notifications');
      setState(() => _items = (data as List).map((e) => AppNotification.fromJson(e)).toList());
    } on ApiException catch (e) {
      setState(() => _error = e.message);
    }
  }

  Future<void> _markAllRead() async {
    await ApiClient.patch('/notifications/read-all');
    _load();
  }

  @override
  Widget build(BuildContext context) {
    if (_error != null) return Center(child: Text(_error!, style: const TextStyle(color: ChonaiColors.statusError)));
    if (_items == null) return const Center(child: CircularProgressIndicator());
    return RefreshIndicator(
      onRefresh: _load,
      child: ListView(
        children: [
          if (_items!.isNotEmpty)
            Padding(
              padding: const EdgeInsets.all(ChonaiSpacing.s16),
              child: Align(alignment: Alignment.centerRight, child: TextButton(onPressed: _markAllRead, child: const Text('Đánh dấu tất cả đã đọc'))),
            ),
          if (_items!.isEmpty) const Padding(padding: EdgeInsets.all(ChonaiSpacing.s24), child: Text('Không có thông báo.')),
          for (final n in _items!)
            Container(
              color: n.readAt == null ? ChonaiColors.actionSecondary : null,
              child: ListTile(
                title: Text(n.title, style: TextStyle(fontWeight: n.readAt == null ? FontWeight.bold : FontWeight.normal)),
                subtitle: n.body != null ? Text(n.body!) : null,
              ),
            ),
        ],
      ),
    );
  }
}
