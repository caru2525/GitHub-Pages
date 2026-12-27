import 'dart:io';

import 'package:path/path.dart' as p;
import 'package:path_provider/path_provider.dart';

/// カード画像の保存・管理に関するユーティリティ。
class ImageUtils {
  ImageUtils._();

  static const String cardImagesDirName = 'card_images';

  /// アプリのドキュメントディレクトリ配下にカード画像保存用フォルダを用意する。
  static Future<Directory> _cardImagesDirectory() async {
    final appDir = await getApplicationDocumentsDirectory();
    final dir = Directory(p.join(appDir.path, cardImagesDirName));
    if (!await dir.exists()) {
      await dir.create(recursive: true);
    }
    return dir;
  }

  /// 撮影済みの一時画像ファイルをアプリ管理下のディレクトリへコピーし、
  /// 永続的なパスを返す。
  static Future<String> persistCapturedImage(String temporaryPath) async {
    final dir = await _cardImagesDirectory();
    final extension = p.extension(temporaryPath).isEmpty
        ? '.jpg'
        : p.extension(temporaryPath);
    final fileName = '${DateTime.now().microsecondsSinceEpoch}$extension';
    final destination = p.join(dir.path, fileName);
    final temporaryFile = File(temporaryPath);
    final savedFile = await temporaryFile.copy(destination);

    // 撮影のたびにキャッシュへ元画像が残り続けるため、コピー後に破棄する。
    // 削除に失敗しても保存自体は成功しているので無視してよい。
    try {
      await temporaryFile.delete();
    } catch (_) {
      // 一時ファイルの削除失敗は致命的ではない。
    }

    return savedFile.path;
  }

  /// 指定パスの画像ファイルを削除する（存在しない場合は何もしない）。
  static Future<void> deleteImage(String? path) async {
    if (path == null || path.isEmpty) return;
    final file = File(path);
    if (await file.exists()) {
      await file.delete();
    }
  }

  static bool exists(String? path) {
    if (path == null || path.isEmpty) return false;
    return File(path).existsSync();
  }
}
