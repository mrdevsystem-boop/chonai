import 'package:flutter/material.dart';
import 'tokens.dart';
import 'screens/home_screen.dart';

void main() {
  runApp(const ChonaiApp());
}

/// Phase 7B (Mobile public-first audit, Owner decision 2026-08-30):
/// "App opens to public Home/shell without forcing login." Previously this
/// awaited the stored access token via a `FutureBuilder` and rendered
/// `LoginScreen` directly whenever it was absent — the app's own entry
/// point forced a login wall before `HomeScreen` (the 5-tab shell, whose
/// first tab is the public `TrangChuScreen`) could ever mount, mirroring
/// the exact bug already found and fixed on Web's root `page.tsx`. `Home`
/// is the public entry point regardless of session state now; each
/// protected tab (`AiScreen`/`DealRadarScreen`/`FamilyHubScreen`/
/// `ToiScreen`, via `NavShell`) is responsible for its own guest-vs-
/// authenticated rendering (see `AuthRequiredPrompt`), not this router.
class ChonaiApp extends StatelessWidget {
  const ChonaiApp({super.key});

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'CHỌNAI',
      theme: chonaiTheme,
      debugShowCheckedModeBanner: false,
      home: const HomeScreen(),
    );
  }
}
