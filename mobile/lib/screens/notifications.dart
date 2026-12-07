import 'package:flutter/material.dart';

import '../api.dart';
import '../theme.dart';
import '../sky.dart';
import '../widgets.dart';

class NotificationsScreen extends StatefulWidget {
  const NotificationsScreen({super.key});
  @override
  State<NotificationsScreen> createState() => _NotificationsScreenState();
}

class _NotificationsScreenState extends State<NotificationsScreen> {
  List<Map<String, dynamic>> _items = [];
  bool _loading = true;
  String? _error;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    try {
      final r = await Api.I.get('/api/notifications');
      setState(() {
        _items = (r['notifications'] as List).cast<Map<String, dynamic>>();
        _error = null;
      });
      if ((r['unread'] as num) > 0) await Api.I.post('/api/notifications'); // opening the list marks them read
    } on ApiException catch (e) {
      setState(() => _error = e.message);
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return SkyScaffold(
      sheet: true,
      appBar: skyAppBar(context, 'Мэдэгдэл'),
      body: RefreshIndicator(
        onRefresh: _load,
        child: _loading || _error != null || _items.isEmpty
            ? ListView(children: [Status(loading: _loading, error: _error, empty: 'Мэдэгдэл алга.', onRetry: _load, icon: Icons.notifications_none)])
            : ListView.separated(
                itemCount: _items.length,
                separatorBuilder: (_, _) => const Divider(indent: 56),
                itemBuilder: (_, i) {
                  final n = _items[i];
                  final unread = n['read'] == 0;
                  return ListTile(
                    tileColor: unread ? Hub.lavS : Colors.white,
                    leading: Icon(unread ? Icons.circle : Icons.circle_outlined, size: 12, color: unread ? Hub.accent : Hub.border),
                    title: Text(n['text'] ?? '', style: TextStyle(fontWeight: unread ? FontWeight.w600 : FontWeight.w400, fontSize: 14.5)),
                    subtitle: Text(ago(n['created_at'])),
                  );
                },
              ),
      ),
    );
  }
}
