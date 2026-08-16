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
