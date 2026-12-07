import 'dart:async';

import 'package:flutter/material.dart';
import 'package:intl/date_symbol_data_local.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import 'api.dart';
import 'screens/assistant.dart';
import 'screens/calendar.dart';
import 'screens/documents.dart';
import 'screens/feed.dart';
import 'screens/login.dart';
import 'screens/messages.dart';
import 'screens/notifications.dart';
import 'screens/profile.dart';
import 'screens/search.dart';
import 'session.dart';
import 'theme.dart';
import 'ui.dart';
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

/// The web's layout on a phone: the same top bar (logo, search, bell, avatar) and its main menu
/// items as bottom tabs. The editor, Excel import and teacher tools stay on the web.
class HomeScreen extends StatefulWidget {
  const HomeScreen({super.key});
  @override
  State<HomeScreen> createState() => _HomeScreenState();
}

class _HomeScreenState extends State<HomeScreen> {
  int _tab = const int.fromEnvironment('TAB'); // screenshot builds pick the start tab
  int _unread = 0, _unreadChats = 0, _requests = 0;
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
      final f = await Api.I.get('/api/friends');
      if (mounted) {
        setState(() {
          _unread = (n['unread'] as num).toInt();
          _unreadChats = (n['unreadChats'] as num).toInt();
          _requests = (f['incoming'] as List).length;
        });
      }
    } catch (_) {}
  }

  void _go(int i) {
    if (i != _tab) Haptic.tap();
    setState(() => _tab = i);
    _check();
  }

  Future<void> _push(Widget w) async {
    await Navigator.of(context).push(MaterialPageRoute(builder: (_) => w));
    _check();
  }

  static final _tabs = [
    (LucideIcons.house, LucideIcons.house, 'Нүүр'),
    (LucideIcons.calendarDays, LucideIcons.calendarDays, 'Календарь'),
    (LucideIcons.messageCircle, LucideIcons.messageCircle, 'Чат'),
    (LucideIcons.sparkles, LucideIcons.sparkles, 'AI туслах'),
    (LucideIcons.fileText, LucideIcons.fileText, 'Баримт'),
  ];

  void _profile() => _push(ProfileScreen(onGoTab: (i) {
        Navigator.of(context).popUntil((r) => r.isFirst);
        _go(i);
      }));

  @override
  Widget build(BuildContext context) {
    final u = Session.I.user ?? const {};
    return Scaffold(
      backgroundColor: Hub.bg,
      body: Column(children: [
        // Top bar (web .tb): brand mark, search pill, bell, avatar. Home has its own indigo header.
        if (_tab != 0) Container(
          color: Colors.white,
          child: SafeArea(
            bottom: false,
            child: Container(
              height: 56,
              padding: const EdgeInsets.symmetric(horizontal: 14),
              decoration: const BoxDecoration(border: Border(bottom: BorderSide(color: Hub.line))),
              child: Row(children: [
                Container(
                  width: 34,
                  height: 34,
                  decoration: BoxDecoration(color: Hub.accent, borderRadius: BorderRadius.circular(10)),
                  alignment: Alignment.center,
                  child: const Text('U', style: TextStyle(color: Colors.white, fontWeight: FontWeight.w700, fontSize: 17)),
                ),
                const SizedBox(width: 10),
                Expanded(
                  child: Material(
                    color: Hub.surface2,
                    borderRadius: BorderRadius.circular(12),
                    child: InkWell(
                      borderRadius: BorderRadius.circular(12),
                      onTap: () => _push(const SearchScreen()),
                      child: const SizedBox(
                        height: 38,
                        child: Row(children: [
                          SizedBox(width: 12),
                          Icon(Icons.search, size: 19, color: Hub.mute),
                          SizedBox(width: 8),
                          Expanded(child: Text('Хүн, оюутны код, журам хайх', maxLines: 1, overflow: TextOverflow.ellipsis, style: TextStyle(color: Hub.mute, fontSize: 14))),
                        ]),
                      ),
                    ),
                  ),
                ),
                const SizedBox(width: 4),
                IconButton(
                  tooltip: 'Мэдэгдэл',
                  onPressed: () => _push(const NotificationsScreen()),
                  icon: Badge(isLabelVisible: _unread > 0, smallSize: 8, backgroundColor: Hub.danger, child: const Icon(Icons.notifications_none_rounded, color: Hub.ink2)),
                ),
                Semantics(
                  label: 'Профайл',
                  button: true,
                  child: InkResponse(
                    onTap: _profile,
                    radius: 22,
                    child: Avatar(name: u['username'] ?? '', image: u['avatar'], size: 34),
                  ),
                ),
              ]),
            ),
          ),
        ),
        Expanded(
          child: IndexedStack(index: _tab, children: [
            FeedScreen(
              onOpenMessages: () => _go(2),
              onOpenCalendar: () => _go(1),
              onOpenAi: () => _go(3),
              onGoTab: _go,
              onSearch: () => _push(const SearchScreen()),
              onBell: () async {
                await showIsland(context, builder: (c) => NotificationsIsland(onAll: () {
                  Navigator.of(c).pop();
                  _push(const NotificationsScreen());
                }));
                _check();
              },
              onProfile: _profile,
              onFriends: () => _push(const FriendsScreen()),
              onNews: () => _push(const NewsListScreen()),
              unread: _unread,
              unreadChats: _unreadChats,
              requests: _requests,
            ),
            const CalendarScreen(),
            const MessagesScreen(),
            const AssistantScreen(),
            const DocumentsScreen(embedded: true),
          ]),
        ),
      ]),
      bottomNavigationBar: Container(
        decoration: const BoxDecoration(color: Colors.white, border: Border(top: BorderSide(color: Hub.line))),
        child: SafeArea(
          top: false,
          child: SizedBox(
            height: 62,
            child: Row(children: [
              for (var i = 0; i < _tabs.length; i++)
                Expanded(
                  child: _NavItem(
                    icon: _tabs[i].$1,
                    activeIcon: _tabs[i].$2,
                    label: _tabs[i].$3,
                    on: _tab == i,
                    badge: i == 2 ? _unreadChats : 0,
                    onTap: () => _go(i),
                  ),
                ),
            ]),
          ),
        ),
      ),
    );
  }
}

/// Bottom tab in the web menu's style: the active item gets the soft indigo pill.
class _NavItem extends StatelessWidget {
  const _NavItem({required this.icon, required this.activeIcon, required this.label, required this.on, required this.onTap, this.badge = 0});
  final IconData icon, activeIcon;
  final String label;
  final bool on;
  final int badge;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final c = on ? Hub.accent : Hub.mute;
    return Semantics(
      selected: on,
      button: true,
      label: label,
      child: InkResponse(
        onTap: onTap,
        radius: 32,
        child: Column(mainAxisAlignment: MainAxisAlignment.center, children: [
          AnimatedContainer(
            duration: const Duration(milliseconds: 180),
            width: 54,
            height: 30,
            decoration: BoxDecoration(color: on ? Hub.accentSoft : Colors.transparent, borderRadius: BorderRadius.circular(15)),
            child: Center(
              child: Badge(
                isLabelVisible: badge > 0,
                label: Text('$badge'),
                backgroundColor: Hub.accent,
                child: Icon(on ? activeIcon : icon, size: 23, color: c),
              ),
            ),
          ),
          const SizedBox(height: 3),
          Text(label, maxLines: 1, overflow: TextOverflow.ellipsis, style: TextStyle(fontSize: 11.5, fontWeight: on ? FontWeight.w600 : FontWeight.w500, color: c)),
        ]),
      ),
    );
  }
}
