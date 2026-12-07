import 'dart:async';

import 'package:flutter/material.dart';
import 'package:intl/date_symbol_data_local.dart';

import 'api.dart';
import 'screens/assistant.dart';
import 'screens/calendar.dart';
import 'screens/feed.dart';
import 'screens/login.dart';
import 'screens/messages.dart';
import 'screens/profile.dart';
import 'session.dart';
import 'sky.dart';
import 'theme.dart';
import 'widgets.dart';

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

/// Instagram-style tab bar: Home, Calendar, AI, Messages, and the profile avatar.
/// The heavy desk tools (document editor, Excel import, teacher panel) stay on the web.
class HomeScreen extends StatefulWidget {
  const HomeScreen({super.key});
  @override
  State<HomeScreen> createState() => _HomeScreenState();
}

class _HomeScreenState extends State<HomeScreen> {
  int _tab = const int.fromEnvironment('TAB'); // screenshot builds pick the start tab
  bool _dot = false;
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

  /// Red dot on Messages: unread chat messages or incoming friend requests.
  Future<void> _check() async {
    try {
      final n = await Api.I.get('/api/notifications');
      final f = await Api.I.get('/api/friends');
      final dot = (n['unreadChats'] as num) > 0 || (f['incoming'] as List).isNotEmpty;
      if (mounted && dot != _dot) setState(() => _dot = dot);
    } catch (_) {}
  }

  void _go(int i) {
    setState(() => _tab = i);
    _check();
  }

  @override
  Widget build(BuildContext context) {
    final u = Session.I.user ?? const {};
    return SkyScaffold(
      extendBody: true,
      body: IndexedStack(index: _tab, children: [
        FeedScreen(onOpenMessages: () => _go(3), onOpenCalendar: () => _go(1)),
        const CalendarScreen(),
        const AssistantScreen(),
        const MessagesScreen(),
        ProfileScreen(onGoTab: _go),
      ]),
      // Floating frosted tab bar (the top ply over the sky).
      bottomNavigationBar: SafeArea(
        top: false,
        minimum: const EdgeInsets.only(bottom: 8),
        child: Padding(
          padding: const EdgeInsets.fromLTRB(16, 0, 16, 0),
          child: DecoratedBox(
            decoration: BoxDecoration(borderRadius: BorderRadius.circular(30), boxShadow: SkyCard.shadow),
            child: Frosted(
              radius: 30,
              opacity: 0.82,
              child: SizedBox(
                height: 62,
                child: Row(mainAxisAlignment: MainAxisAlignment.spaceEvenly, children: [
                  _TabIcon(on: _tab == 0, icon: Icons.home_outlined, onIcon: Icons.home_rounded, label: 'Нүүр', onTap: () => _go(0)),
                  _TabIcon(on: _tab == 1, icon: Icons.calendar_month_outlined, onIcon: Icons.calendar_month_rounded, label: 'Календарь', onTap: () => _go(1)),
                  _TabIcon(on: _tab == 2, icon: Icons.auto_awesome_outlined, onIcon: Icons.auto_awesome, label: 'AI туслах', onTap: () => _go(2)),
                  _TabIcon(on: _tab == 3, icon: Icons.chat_bubble_outline_rounded, onIcon: Icons.chat_bubble_rounded, label: 'Мессеж', dot: _dot, onTap: () => _go(3)),
                  Semantics(
                    label: 'Профайл',
                    button: true,
                    selected: _tab == 4,
                    child: InkResponse(
                      onTap: () => _go(4),
                      radius: 28,
                      child: SizedBox(
                        width: 56,
                        height: 48,
                        child: Center(
                          child: Container(
                            padding: const EdgeInsets.all(2),
                            decoration: BoxDecoration(shape: BoxShape.circle, border: Border.all(color: _tab == 4 ? Hub.navy : Colors.transparent, width: 2)),
                            child: Avatar(name: u['username'] ?? '', image: u['avatar'], size: 30),
                          ),
                        ),
                      ),
                    ),
                  ),
                ]),
              ),
            ),
          ),
        ),
      ),
    );
  }
}

class _TabIcon extends StatelessWidget {
  const _TabIcon({required this.on, required this.icon, required this.onIcon, required this.label, required this.onTap, this.dot = false});
  final bool on, dot;
  final IconData icon, onIcon;
  final String label;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return Semantics(
      label: label,
      button: true,
      selected: on,
      child: InkResponse(
        onTap: onTap,
        radius: 28,
        child: AnimatedContainer(
          duration: const Duration(milliseconds: 220),
          curve: Curves.easeOutCubic,
          width: 56,
          height: 44,
          decoration: BoxDecoration(color: on ? Hub.lavS : Colors.transparent, borderRadius: BorderRadius.circular(22)),
          child: Stack(alignment: Alignment.center, children: [
            Icon(on ? onIcon : icon, size: 26, color: on ? Hub.navy : Hub.ink2),
            if (dot)
              Positioned(
                top: 7,
                right: 12,
                child: Container(width: 9, height: 9, decoration: BoxDecoration(color: Hub.red, shape: BoxShape.circle, border: Border.all(color: Colors.white, width: 1.5))),
              ),
          ]),
        ),
      ),
    );
  }
}
