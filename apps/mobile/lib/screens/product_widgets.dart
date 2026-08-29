import 'package:flutter/material.dart';
import '../models.dart';
import '../tokens.dart';

/// Component Library.dc.html `meta.dealScoreBadge`: props [score, onPress],
/// height 24px, radius.pill, color.accent.deal background. Score exposed as
/// text, never color alone (a11y requirement already satisfied by the
/// visible number).
class DealScoreBadge extends StatelessWidget {
  final int score;
  const DealScoreBadge({super.key, required this.score});

  @override
  Widget build(BuildContext context) {
    return Container(
      height: 24,
      padding: const EdgeInsets.symmetric(horizontal: ChonaiSpacing.s8),
      decoration: const BoxDecoration(color: ChonaiColors.accentDeal, borderRadius: BorderRadius.all(Radius.circular(ChonaiRadius.pill))),
      alignment: Alignment.center,
      child: Text(
        'Deal Score $score',
        style: const TextStyle(color: ChonaiColors.textInverse, fontWeight: FontWeight.w600, fontSize: 11),
      ),
    );
  }
}

/// Component Library.dc.html `meta.productCard`: props [image, name, price,
/// discountPercent, dealScore, brand, rating, onPress], radius.lg (12px).
/// `rating`/`discountPercent` are not modeled anywhere in the Slice 06
/// backend (CHONAI_API_DB_CONTRACT.md §1's `products` shape has no rating
/// or discount field) — omitted here rather than fabricated.
class ProductCard extends StatelessWidget {
  final Product product;
  final String? priceLabel;
  final VoidCallback? onTap;
  const ProductCard({super.key, required this.product, this.priceLabel, this.onTap});

  @override
  Widget build(BuildContext context) {
    return Card(
      margin: const EdgeInsets.only(bottom: ChonaiSpacing.s12),
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(ChonaiRadius.lg),
        child: Padding(
          padding: const EdgeInsets.all(ChonaiSpacing.s12),
          child: Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Container(
                width: 56,
                height: 56,
                decoration: BoxDecoration(color: ChonaiColors.backgroundSecondary, borderRadius: BorderRadius.circular(ChonaiRadius.md)),
              ),
              const SizedBox(width: ChonaiSpacing.s12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(product.name, style: const TextStyle(fontWeight: FontWeight.w500, fontSize: 14)),
                    if (priceLabel != null) Padding(padding: const EdgeInsets.only(top: 2), child: Text(priceLabel!, style: const TextStyle(fontWeight: FontWeight.bold))),
                    if (product.dealScore != null) Padding(padding: const EdgeInsets.only(top: ChonaiSpacing.s4), child: DealScoreBadge(score: product.dealScore!)),
                  ],
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

/// Formats a Postgres numeric-string price ("17490000.00" or "17490000")
/// as Vietnamese currency ("17.490.000đ"). Pure display formatting — the
/// underlying value is never altered.
String formatVndPrice(String rawPrice) {
  final normalized = double.tryParse(rawPrice)?.round().toString() ?? rawPrice;
  final buffer = StringBuffer();
  for (int i = 0; i < normalized.length; i++) {
    if (i > 0 && (normalized.length - i) % 3 == 0) buffer.write('.');
    buffer.write(normalized[i]);
  }
  return '${buffer.toString()}đ';
}
