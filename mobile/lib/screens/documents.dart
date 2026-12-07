import 'dart:io';

import 'package:flutter/material.dart';
import 'package:open_filex/open_filex.dart';
import 'package:path_provider/path_provider.dart';
import 'package:share_plus/share_plus.dart';

import '../api.dart';
import '../theme.dart';
import '../widgets.dart';
import 'common.dart';

/// My documents. Editing stays on the web; here a document is downloaded as the same .docx the
/// web's «Word татах» makes (built on the server), then opened or shared.
class DocumentsScreen extends StatefulWidget {
  const DocumentsScreen({super.key});
  @override
  State<DocumentsScreen> createState() => _DocumentsScreenState();
}

const _eshaTemplates = {'biye-daalt', 'dadlaga', 'blank'};

class _DocumentsScreenState extends State<DocumentsScreen> {
  List<Map<String, dynamic>> _docs = [];
  bool _loading = true;
  String? _error;
  int? _busyId;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    try {
      final r = await Api.I.get('/api/docs');
      setState(() {
        _docs = (r['docs'] as List).cast<Map<String, dynamic>>();
        _error = null;
      });
    } on ApiException catch (e) {
      setState(() => _error = e.message);
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  /// Download the .docx into the app's documents folder; returns the file.
  Future<File> _download(Map<String, dynamic> d) async {
    final res = await Api.I.raw('/api/docs/export', {'id': '${d['id']}'});
    final dir = await getApplicationDocumentsDirectory();
    final safe = '${d['title'] ?? 'barimt'}'.replaceAll(RegExp(r'[\\/:*?"<>|]+'), ' ').trim();
    final f = File('${dir.path}/${safe.isEmpty ? 'barimt' : safe}.docx');
    await f.writeAsBytes(res.bodyBytes, flush: true);
    return f;
  }

  Future<void> _act(Map<String, dynamic> d, String action, Rect? origin) async {
    setState(() => _busyId = d['id'] as int);
    try {
      final f = await _download(d);
      if (action == 'open') {
        final r = await OpenFilex.open(f.path);
        if (r.type != ResultType.done && mounted) {
          await SharePlus.instance.share(ShareParams(files: [XFile(f.path)], sharePositionOrigin: origin));
        }
      } else {
        await SharePlus.instance.share(ShareParams(files: [XFile(f.path)], title: d['title'], sharePositionOrigin: origin));
      }
    } on ApiException catch (e) {
      if (mounted) toast(context, e.message, error: true);
    } catch (e) {
      if (mounted) toast(context, 'Файл татаж чадсангүй.', error: true);
    } finally {
      if (mounted) setState(() => _busyId = null);
    }
  }

  void _menu(Map<String, dynamic> d, BuildContext tileContext) {
    final box = tileContext.findRenderObject() as RenderBox?;
    final origin = box == null ? null : box.localToGlobal(Offset.zero) & box.size;
    showModalBottomSheet(
      context: context,
      builder: (c) => SafeArea(
        child: Column(mainAxisSize: MainAxisSize.min, children: [
          ListTile(title: Text(d['title'] ?? '', style: const TextStyle(fontWeight: FontWeight.w600)), subtitle: const Text('Word (.docx)')),
          const Divider(),
          ListTile(
            leading: const Icon(Icons.visibility_outlined),
            title: const Text('Нээж харах'),
            onTap: () {
              Navigator.pop(c);
              _act(d, 'open', origin);
            },
          ),
          ListTile(
            leading: const Icon(Icons.ios_share),
            title: const Text('Татах / хуваалцах'),
            subtitle: const Text('Files-д хадгалах, имэйлээр явуулах, Word-оор нээх'),
            onTap: () {
              Navigator.pop(c);
              _act(d, 'share', origin);
            },
          ),
        ]),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: hubAppBar(context, 'Баримт бичиг'),
      body: RefreshIndicator(
        onRefresh: _load,
        child: ListView(padding: const EdgeInsets.all(12), children: [
          Container(
            padding: const EdgeInsets.all(12),
            decoration: BoxDecoration(color: Hub.accentSoft, borderRadius: BorderRadius.circular(12)),
            child: const Row(children: [
              Icon(Icons.info_outline, color: Hub.accent, size: 20),
              SizedBox(width: 10),
              Expanded(child: Text('Баримтаа вэб дээр бөглөж, засна. Энд ЭША стандартын Word файлаар нь татаж, нээж, хуваалцана.', style: TextStyle(color: Hub.ink2, fontSize: 13.5))),
            ]),
          ),
          const SizedBox(height: 12),
          if (_loading || _error != null || _docs.isEmpty)
            Status(loading: _loading, error: _error, empty: 'Баримт алга. Вэб дээр загвараас баримт үүсгээрэй.', onRetry: _load, icon: Icons.description_outlined)
          else
            for (final d in _docs)
              Padding(
                padding: const EdgeInsets.only(bottom: 10),
                child: Card(
                  clipBehavior: Clip.antiAlias,
                  child: Builder(
                    builder: (tile) => ListTile(
                      contentPadding: const EdgeInsets.fromLTRB(14, 6, 8, 6),
                      onTap: _busyId == null ? () => _menu(d, tile) : null,
                      leading: Container(
                        width: 42,
                        height: 42,
                        decoration: BoxDecoration(color: _eshaTemplates.contains(d['template']) ? Hub.sky : Hub.peach, borderRadius: BorderRadius.circular(10)),
                        child: Icon(_eshaTemplates.contains(d['template']) ? Icons.article_outlined : Icons.assignment_outlined,
                            color: _eshaTemplates.contains(d['template']) ? Hub.blue : Hub.amber),
                      ),
                      title: Text(d['title'] ?? '', style: const TextStyle(fontWeight: FontWeight.w600)),
                      subtitle: Text('${_eshaTemplates.contains(d['template']) ? 'ЭША тайлан' : 'Өргөдөл, хүсэлт'} · ${ago(d['updated_at'])}'),
                      trailing: _busyId == d['id']
                          ? const Padding(padding: EdgeInsets.all(12), child: SizedBox(width: 20, height: 20, child: CircularProgressIndicator(strokeWidth: 2)))
                          : IconButton(tooltip: 'Татах / хуваалцах', icon: const Icon(Icons.download_outlined), onPressed: _busyId == null ? () => _act(d, 'share', null) : null),
                    ),
                  ),
                ),
              ),
        ]),
      ),
    );
  }
}
