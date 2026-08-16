import 'package:flutter/material.dart';
import 'api_client.dart';
import 'tokens.dart';
import 'screens/login_screen.dart';
import 'screens/home_screen.dart';

void main() {
  runApp(const ChonaiApp());
}

class ChonaiApp extends StatelessWidget {
  const ChonaiApp({super.key});

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'CHỌNAI',
      theme: chonaiTheme,
      debugShowCheckedModeBanner: false,
      home: const _RootRouter(),
    );
  }
}

class _RootRouter extends StatelessWidget {
  const _RootRouter();

  @override
  Widget build(BuildContext context) {
    return FutureBuilder<String?>(
      future: ApiClient.accessToken,
      builder: (context, snapshot) {
        if (snapshot.connectionState != ConnectionState.done) {
          return const Scaffold(body: Center(child: CircularProgressIndicator()));
        }
        return snapshot.data != null ? const HomeScreen() : const LoginScreen();
      },
    );
  }
}
