class Family {
  final String id;
  final String name;
  Family({required this.id, required this.name});
  factory Family.fromJson(Map<String, dynamic> j) => Family(id: j['id'], name: j['name']);
}

class FamilyMember {
  final String id;
  final String userId;
  final String? displayName;
  final String phone;
  final String role;
  FamilyMember({required this.id, required this.userId, required this.displayName, required this.phone, required this.role});
  factory FamilyMember.fromJson(Map<String, dynamic> j) => FamilyMember(
        id: j['id'],
        userId: j['userId'],
        displayName: j['displayName'],
        phone: j['phone'],
        role: j['role'],
      );
}

class Task {
  final String id;
  final String title;
  final String status;
  final String priority;
  final String? dueAt;
  Task({required this.id, required this.title, required this.status, required this.priority, required this.dueAt});
  factory Task.fromJson(Map<String, dynamic> j) => Task(
        id: j['id'],
        title: j['title'],
        status: j['status'],
        priority: j['priority'],
        dueAt: j['dueAt'],
      );
}

class CalendarEvent {
  final String id;
  final String title;
  final String startAt;
  final String? endAt;
  final List<String> attendeeIds;
  CalendarEvent({required this.id, required this.title, required this.startAt, required this.endAt, this.attendeeIds = const []});
  factory CalendarEvent.fromJson(Map<String, dynamic> j) => CalendarEvent(
        id: j['id'],
        title: j['title'],
        startAt: j['startAt'],
        endAt: j['endAt'],
        attendeeIds: (j['attendeeIds'] as List<dynamic>? ?? []).cast<String>(),
      );
}

class Checklist {
  final String id;
  final String title;
  Checklist({required this.id, required this.title});
  factory Checklist.fromJson(Map<String, dynamic> j) => Checklist(id: j['id'], title: j['title']);
}

class ChecklistItem {
  final String id;
  final String label;
  final int position;
  final String? completedAt;
  ChecklistItem({required this.id, required this.label, required this.position, required this.completedAt});
  factory ChecklistItem.fromJson(Map<String, dynamic> j) =>
      ChecklistItem(id: j['id'], label: j['label'], position: j['position'], completedAt: j['completedAt']);
}

class ShoppingList {
  final String id;
  final String name;
  ShoppingList({required this.id, required this.name});
  factory ShoppingList.fromJson(Map<String, dynamic> j) => ShoppingList(id: j['id'], name: j['name']);
}

class ShoppingItem {
  final String id;
  final String name;
  final String? quantity;
  final String status;
  ShoppingItem({required this.id, required this.name, required this.quantity, required this.status});
  factory ShoppingItem.fromJson(Map<String, dynamic> j) =>
      ShoppingItem(id: j['id'], name: j['name'], quantity: j['quantity'], status: j['status']);
}

class AppNotification {
  final String id;
  final String title;
  final String? body;
  final String? readAt;
  final String createdAt;
  AppNotification({required this.id, required this.title, required this.body, required this.readAt, required this.createdAt});
  factory AppNotification.fromJson(Map<String, dynamic> j) => AppNotification(
        id: j['id'],
        title: j['title'],
        body: j['body'],
        readAt: j['readAt'],
        createdAt: j['createdAt'],
      );
}

/// Slice 04 — AI Gateway models. `role` matches the AIMessage component's
/// exact Variants (user/assistant); `status` matches DATABASE.md's approved
/// AI action enum (PROPOSED/CONFIRMED/EXECUTING/COMPLETED/FAILED/CANCELLED).
class AiMessage {
  final String id;
  final String role;
  final String content;
  final String createdAt;
  AiMessage({required this.id, required this.role, required this.content, required this.createdAt});
  factory AiMessage.fromJson(Map<String, dynamic> j) =>
      AiMessage(id: j['id'], role: j['role'], content: j['content'], createdAt: j['createdAt']);
}

class AiAction {
  final String id;
  final String title;
  final String? description;
  final String actionType;
  final String status;
  final String? resultSummary;
  final String? errorMessage;
  AiAction({
    required this.id,
    required this.title,
    required this.description,
    required this.actionType,
    required this.status,
    required this.resultSummary,
    required this.errorMessage,
  });
  factory AiAction.fromJson(Map<String, dynamic> j) => AiAction(
        id: j['id'],
        title: j['title'],
        description: j['description'],
        actionType: j['actionType'],
        status: j['status'],
        resultSummary: j['resultSummary'],
        errorMessage: j['errorMessage'],
      );
}

class AiSuggestion {
  final String text;
  AiSuggestion({required this.text});
  factory AiSuggestion.fromJson(Map<String, dynamic> j) => AiSuggestion(text: j['text']);
}

/// Slice 06 — CHONAI_API_DB_CONTRACT.md §1 (SHOPPING). Distinct from the
/// Family Shopping List's ShoppingItem/ShoppingList models above.
class Product {
  final String id;
  final String name;
  final String? brand;
  final String? category;
  final String? imageUrl;
  final int? aiScore;
  final int? dealScore;
  Product({required this.id, required this.name, this.brand, this.category, this.imageUrl, this.aiScore, this.dealScore});
  factory Product.fromJson(Map<String, dynamic> j) => Product(
        id: j['id'],
        name: j['name'],
        brand: j['brand'],
        category: j['category'],
        imageUrl: j['imageUrl'],
        aiScore: j['aiScore'],
        dealScore: j['dealScore'],
      );
}

class MerchantPriceRow {
  final String merchantId;
  final String merchantName;
  final String price;
  final String? url;
  MerchantPriceRow({required this.merchantId, required this.merchantName, required this.price, this.url});
  factory MerchantPriceRow.fromJson(Map<String, dynamic> j) => MerchantPriceRow(
        merchantId: j['merchant']['id'],
        merchantName: j['merchant']['name'],
        price: j['price'],
        url: j['url'],
      );
}

/// CHONAI_API_DB_CONTRACT.md §2 (DEAL RADAR).
class WatchlistItem {
  final String id;
  final String productId;
  final String? targetPrice;
  final String status;
  WatchlistItem({required this.id, required this.productId, this.targetPrice, required this.status});
  factory WatchlistItem.fromJson(Map<String, dynamic> j) =>
      WatchlistItem(id: j['id'], productId: j['productId'], targetPrice: j['targetPrice'], status: j['status']);
}

class PriceHistoryStats {
  final double min;
  final double max;
  final double avg;
  final double? current;
  PriceHistoryStats({required this.min, required this.max, required this.avg, this.current});
  factory PriceHistoryStats.fromJson(Map<String, dynamic> j) => PriceHistoryStats(
        min: (j['min'] as num).toDouble(),
        max: (j['max'] as num).toDouble(),
        avg: (j['avg'] as num).toDouble(),
        current: (j['current'] as num?)?.toDouble(),
      );
}
