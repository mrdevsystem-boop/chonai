import 'package:flutter/material.dart';
import '../nav_shell.dart';

/// Top-level route wrapper (pushed after login) — hosts the bottom-nav shell.
class HomeScreen extends StatelessWidget {
  const HomeScreen({super.key});
  @override
  Widget build(BuildContext context) => const NavShell(initialIndex: 0);
}
