import 'package:http/http.dart' as http;

/// HTTP通信をラップするサービス。ネットデッキ取り込み時のHTML取得に使用する。
class HttpService {
  final http.Client _client;

  HttpService({http.Client? client}) : _client = client ?? http.Client();

  /// 指定URLのHTML本文を取得する。
  ///
  /// 取得に失敗した場合は [HttpServiceException] を投げる。
  Future<String> fetchHtml(String url) async {
    Uri uri;
    try {
      uri = Uri.parse(url);
    } on FormatException {
      throw HttpServiceException('URLの形式が正しくありません。');
    }

    if (!uri.hasScheme) {
      uri = Uri.parse('https://$url');
    }

    try {
      final response = await _client.get(uri, headers: {
        'User-Agent': 'Mozilla/5.0'
      }).timeout(const Duration(seconds: 15));

      if (response.statusCode < 200 || response.statusCode >= 300) {
        throw HttpServiceException(
          'ページの取得に失敗しました (HTTP ${response.statusCode})。',
        );
      }
      return response.body;
    } on HttpServiceException {
      rethrow;
    } catch (e) {
      throw HttpServiceException('ページの取得中にエラーが発生しました: $e');
    }
  }

  void dispose() {
    _client.close();
  }
}

class HttpServiceException implements Exception {
  final String message;
  HttpServiceException(this.message);

  @override
  String toString() => message;
}
