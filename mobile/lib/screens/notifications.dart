import 'package:flutter/material.dart';

import '../api.dart';
import '../theme.dart';
import '../sky.dart';
import '../widgets.dart';

/// Bell → island: the five newest notifications in a springy popover; opening it marks them read.
class NotificationsIsland extends StatefulWidget {
  const NotificationsIsland({super.key, required this.onAll});
  final VoidCallback onAll;
  @override
  State<NotificationsIsland> createState() => _NotificationsIslandState();
}

class _NotificationsIslandState extends State<NotificationsIsland> {
  List<Map<String, dynamic>>? _items;

  @override
  void initState() {
    super.initState();
    Api.I.get('/api/notifications').then((r) {
      if (!mounted) return;
      setState(() => _items = (r['notifications'] as List).cast<Map<String, dynamic>>());
      if ((r['unread'] as num) > 0) Api.I.post('/api/notifications').catchError((_) => null);
    }, onError: (_) {
      if (mounted) setState(() => _items = []);
    });
  }

  @override
  Widget build(BuildContext context) {
    final items = _items;
    return Padding(
      padding: const EdgeInsets.fromLTRB(18, 16, 10, 10),
      child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.start, children: [
        Row(children: [
          Text('Мэдэгдэл', style: h2(16.5)),
          const Spacer(),
          TextButton(onPressed: widget.onAll, child: const Text('Бүгдийг харах')),
        ]),
        if (items == null)
          const Padding(padding: EdgeInsets.all(18), child: Center(child: CircularProgressIndicator(strokeWidth: 2)))
        else if (items.isEmpty)
          const Padding(padding: EdgeInsets.fromLTRB(0, 6, 0, 14), child: Text('Шинэ мэдэгдэл алга.', style: TextStyle(color: Hub.mute)))
        else
          for (final n in items.take(5))
            Padding(
              padding: const EdgeInsets.fromLTRB(0, 6, 8, 8),
              child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Container(
                  width: 8,
                  height: 8,
                  margin: const EdgeInsets.only(top: 6, right: 10),
                  decoration: BoxDecoration(shape: BoxShape.circle, color: n['read'] == 0 ? Hub.accent : Hub.line),
                ),
                Expanded(
                  child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    Text(n['text'] ?? '', maxLines: 2, overflow: TextOverflow.ellipsis, style: TextStyle(fontSize: 14, fontWeight: n['read'] == 0 ? FontWeight.w600 : FontWeight.w400)),
                    Text(ago(n['created_at']), style: const TextStyle(color: Hub.mute, fontSize: 12)),
                  ]),
                ),
              ]),
            ),
      ]),
    );
  }
}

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
