import 'package:flutter/material.dart';
import '../tokens.dart';
import 'coming_soon_screen.dart';

/// Screen: dealRadar (Mobile.dc.html CN02, route /deal) — canonical 3rd
/// top-level tab (IMPLEMENTATION_PLAN.md Slice 05 Deliverables: "Fully
/// navigable 5-tab Mobile shell... with Deal/Business/Shopping/AI-Memory
/// sections visibly present but honestly marked not-yet-implemented until
/// Slices 06-08 land"). Deal Radar remains PARTIALLY READY — this is a
/// navigation/shell correction only. No API, persistence, price tracking,
/// billing, or subscription behavior is implemented here.
class DealRadarScreen extends StatelessWidget {
  const DealRadarScreen({super.key});

  @override
  Widget build(BuildContext context) {
    return ListView(
      padding: const EdgeInsets.all(ChonaiSpacing.s16),
      children: [
        Text('Deal Radar', style: Theme.of(context).textTheme.headlineSmall),
        const SizedBox(height: ChonaiSpacing.s16),
        const ComingSoonCard(
          icon: Icons.local_offer_outlined,
          title: 'Deal Radar',
          message: 'Theo dõi giá và săn deal sẽ sớm ra mắt.',
        ),
      ],
    );
  }
}
