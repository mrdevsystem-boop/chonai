import 'package:flutter/material.dart';
import '../tokens.dart';

/// Cross-pillar data rule (Slice 05, Owner-approved): Deal Radar, Business,
/// Shopping-pillar, AI Memory remain PARTIALLY READY — never fabricate data
/// for them. This is the one honest placeholder used everywhere one of
/// those pillars is referenced from approved-data screens (trangChu, toi).
class ComingSoonCard extends StatelessWidget {
  final IconData icon;
  final String title;
  final String message;
  const ComingSoonCard({super.key, required this.icon, required this.title, this.message = 'Sắp ra mắt'});

  @override
  Widget build(BuildContext context) {
    return Card(
      margin: const EdgeInsets.only(bottom: ChonaiSpacing.s12),
      child: Padding(
        padding: const EdgeInsets.all(ChonaiSpacing.s16),
        child: Row(
          children: [
            Icon(icon, color: ChonaiColors.textTertiary),
            const SizedBox(width: ChonaiSpacing.s12),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(title, style: const TextStyle(fontWeight: FontWeight.w600)),
                  Text(message, style: const TextStyle(color: ChonaiColors.textTertiary, fontSize: 13)),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}

/// Pushed full-screen version, used for stub nav destinations (AI Memory,
/// Preferences, Doanh nghiệp, AI & Quyền riêng tư) that have an approved
/// design entry point but no approved backing data/persistence yet.
class ComingSoonScreen extends StatelessWidget {
  final String title;
  const ComingSoonScreen({super.key, required this.title});

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: Text(title)),
      body: Center(
        child: Padding(
          padding: const EdgeInsets.all(ChonaiSpacing.s24),
          child: Text('Tính năng này sắp ra mắt.', style: TextStyle(color: ChonaiColors.textTertiary)),
        ),
      ),
    );
  }
}
