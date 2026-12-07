import 'package:flutter/material.dart';

import '../session.dart';
import '../widgets.dart';
import 'notifications.dart';
import 'profile.dart';

/// Every tab's app bar: title, then notifications and the profile avatar.
AppBar hubAppBar(BuildContext context, String title, {List<Widget> actions = const [], PreferredSizeWidget? bottom}) {
  final u = Session.I.user ?? const {};
  return AppBar(
    title: Text(title),
    bottom: bottom,
    actions: [
      ...actions,
      IconButton(
        tooltip: 'Мэдэгдэл',
        icon: const Icon(Icons.notifications_none),
        onPressed: () => Navigator.of(context).push(MaterialPageRoute(builder: (_) => const NotificationsScreen())),
      ),
      Padding(
        padding: const EdgeInsets.only(right: 12, left: 4),
        child: InkResponse(
          onTap: () => Navigator.of(context).push(MaterialPageRoute(builder: (_) => const ProfileScreen())),
          child: Semantics(label: 'Профайл', button: true, child: Avatar(name: u['username'] ?? '', image: u['avatar'], size: 34)),
        ),
      ),
    ],
  );
}
