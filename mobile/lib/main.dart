import 'dart:async';

import 'package:flutter/material.dart';
import 'package:intl/date_symbol_data_local.dart';

import 'api.dart';
import 'screens/assistant.dart';
import 'screens/calendar.dart';
import 'screens/documents.dart';
import 'screens/feed.dart';
import 'screens/login.dart';
import 'screens/messages.dart';
import 'session.dart';
import 'theme.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  await initializeDateFormatting('mn');
  runApp(const UfeHubApp());
  unawaited(Session.I.init());
}

class UfeHubApp extends StatelessWidget {
  const UfeHubApp({super.key});

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'UFE Hub',
      debugShowCheckedModeBanner: false,
      theme: Hub.theme(),
      home: ListenableBuilder(
        listenable: Session.I,
        builder: (context, _) {
          final s = Session.I;
          if (!s.ready) return const Scaffold(body: Center(child: CircularProgressIndicator()));
          return s.user == null ? const LoginScreen() : const HomeScreen();
        },
      ),
    );
  }
}

/// Bottom tabs. The heavy desk tools (document editor, Excel import, teacher panel) stay on the web.
class HomeScreen extends StatefulWidget {
  const HomeScreen({super.key});
  @override
  State<HomeScreen> createState() => _HomeScreenState();
}

class _HomeScreenState extends State<HomeScreen> {
  int _tab = 0;
  int _unreadChats = 0;
  Timer? _poll;

  @override
  void initState() {
    super.initState();
    _check();
    _poll = Timer.periodic(const Duration(seconds: 20), (_) => _check());
  }

  @override
  void dispose() {
    _poll?.cancel();
    super.dispose();
  }

  Future<void> _check() async {
    try {
      final n = await Api.I.get('/api/notifications');
      if (mounted) setState(() => _unreadChats = (n['unreadChats'] as num).toInt());
    } catch (_) {}
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      body: IndexedStack(index: _tab, children: const [
        FeedScreen(),
        CalendarScreen(),
        MessagesScreen(),
        AssistantScreen(),
        DocumentsScreen(),
      ]),
      bottomNavigationBar: NavigationBar(
        selectedIndex: _tab,
        onDestinationSelected: (i) {
          setState(() => _tab = i);
          _check();
        },
        destinations: [
          const NavigationDestination(icon: Icon(Icons.newspaper_outlined), selectedIcon: Icon(Icons.newspaper), label: 'Мэдээ'),
          const NavigationDestination(icon: Icon(Icons.calendar_month_outlined), selectedIcon: Icon(Icons.calendar_month), label: 'Календарь'),
          NavigationDestination(
            icon: Badge(isLabelVisible: _unreadChats > 0, label: Text('$_unreadChats'), child: const Icon(Icons.chat_bubble_outline)),
            selectedIcon: Badge(isLabelVisible: _unreadChats > 0, label: Text('$_unreadChats'), child: const Icon(Icons.chat_bubble)),
            label: 'Чат',
          ),
          const NavigationDestination(icon: Icon(Icons.auto_awesome_outlined), selectedIcon: Icon(Icons.auto_awesome), label: 'AI'),
          const NavigationDestination(icon: Icon(Icons.description_outlined), selectedIcon: Icon(Icons.description), label: 'Баримт'),
        ],
      ),
    );
  }
}
