"""
LINEリッチメニュー登録スクリプト。

elixir_サロンLINE公式アカウント設定・自動応答仕様.md の仕様に基づき、
2500x1686px・3x2（6枠）のリッチメニューを作成し、デフォルトメニューとして設定する。

事前準備:
  1. assets/rich_menu.png に 2500x1686px のリッチメニュー画像を用意する
     （画像デザインはCopilot担当タスク。LPと同じグリーン・ブルー系トーンで作成）
  2. .env に LINE_CHANNEL_ACCESS_TOKEN を設定する
  3. 予約フォーム（LIFF）を使う場合は .env の LIFF_ID を設定する
     （設定済みなら「Web予約」ボタンがLIFFの予約フォームを直接開く。
       未設定の間はトーク内チャット形式の予約フローに誘導するpostbackになる）

実行:
  python setup_rich_menu.py

6枠の配置（左上から右下へ、3列x2行）:
  1. Web予約 / LINE予約   -> LIFF予約フォームを開く（未設定時はチャット予約フローへのpostback）
  2. 料金メニュー          -> 「料金」キーワード応答と同じ動作（postback）
  3. アクセス・駐車場      -> 「アクセス」キーワード応答と同じ動作（postback）
  4. お得な情報            -> LPの「お得な情報」セクションへのリンク（要URL確定）
  5. よくある質問 (FAQ)    -> LPのFAQセクションへのリンク（要URL確定）
  6. お問い合わせ          -> 「お問い合わせ」キーワード応答と同じ動作（postback）

※ 4・5のリンク先URLはLP公開後に確定する。未確定の間は LP_URL 環境変数を
  空のままにしておくと、暫定でトーク内キーワード応答に誘導するpostbackになる。
"""
import os
import sys
from dotenv import load_dotenv
from linebot.v3.messaging import (
    Configuration, ApiClient, MessagingApi, MessagingApiBlob,
    RichMenuRequest, RichMenuSize, RichMenuArea, RichMenuBounds,
    PostbackAction, URIAction,
)

load_dotenv()

IMAGE_PATH = os.path.join(os.path.dirname(__file__), 'assets', 'rich_menu.png')
LP_URL = os.environ.get('LP_URL', '').strip()
LIFF_ID = os.environ.get('LIFF_ID', '').strip()

WIDTH, HEIGHT = 2500, 1686
COL_W = WIDTH // 3
ROW_H = HEIGHT // 2


def _cell_bounds(col: int, row: int) -> RichMenuBounds:
    return RichMenuBounds(x=col * COL_W, y=row * ROW_H, width=COL_W, height=ROW_H)


def _link_or_postback(label: str, path: str, postback_data: str):
    """LP_URLが確定していればそのページへ、未確定ならトーク内キーワード応答へ誘導する。"""
    if LP_URL:
        return URIAction(uri=f'{LP_URL.rstrip("/")}/{path}', label=label)
    return PostbackAction(data=postback_data, label=label, display_text=label)


def _reserve_action():
    """LIFF_IDが設定済みなら予約フォームを直接開く。未設定ならチャット予約フローへ。"""
    if LIFF_ID:
        return URIAction(uri=f'https://liff.line.me/{LIFF_ID}', label='Web予約')
    return PostbackAction(data='action=select_date_from_menu', label='Web予約', display_text='予約')


def build_areas() -> list[RichMenuArea]:
    return [
        RichMenuArea(bounds=_cell_bounds(0, 0), action=_reserve_action()),
        RichMenuArea(bounds=_cell_bounds(1, 0), action=PostbackAction(
            data='action=menu_price', label='料金メニュー', display_text='料金')),
        RichMenuArea(bounds=_cell_bounds(2, 0), action=PostbackAction(
            data='action=menu_access', label='アクセス・駐車場', display_text='アクセス')),
        RichMenuArea(bounds=_cell_bounds(0, 1), action=_link_or_postback(
            'お得な情報', '#offers', 'action=menu_offers')),
        RichMenuArea(bounds=_cell_bounds(1, 1), action=_link_or_postback(
            'よくある質問', '#faq', 'action=menu_faq')),
        RichMenuArea(bounds=_cell_bounds(2, 1), action=PostbackAction(
            data='action=menu_contact', label='お問い合わせ', display_text='お問い合わせ')),
    ]


def main():
    if not os.path.exists(IMAGE_PATH):
        print(f'画像が見つかりません: {IMAGE_PATH}')
        print('assets/rich_menu.png (2500x1686px) を用意してから再実行してください。')
        sys.exit(1)

    config = Configuration(access_token=os.environ['LINE_CHANNEL_ACCESS_TOKEN'])
    with ApiClient(config) as api_client:
        api = MessagingApi(api_client)
        blob_api = MessagingApiBlob(api_client)

        rich_menu_id = api.create_rich_menu(RichMenuRequest(
            size=RichMenuSize(width=WIDTH, height=HEIGHT),
            selected=True,
            name='elixir_メインメニュー',
            chat_bar_text='メニュー',
            areas=build_areas(),
        )).rich_menu_id

        with open(IMAGE_PATH, 'rb') as f:
            blob_api.set_rich_menu_image(rich_menu_id, body=f.read(), _headers={'Content-Type': 'image/png'})

        api.set_default_rich_menu(rich_menu_id)
        print(f'リッチメニューを登録し、デフォルトに設定しました: {rich_menu_id}')


if __name__ == '__main__':
    main()
