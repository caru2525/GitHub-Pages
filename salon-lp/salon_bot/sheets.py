import os
import json
import base64
from datetime import datetime
import gspread
from google.oauth2.service_account import Credentials

SCOPES = ['https://www.googleapis.com/auth/spreadsheets']
SHEET_NAME = '予約一覧'
HEADERS = ['ユーザーID', '名前', '予約日', '予約時間', 'コース', '料金', 'ステータス', '登録日時']


def _load_credentials() -> Credentials:
    """認証情報を読み込む。

    Railway等、サービスアカウントキーをファイルとして置けない環境向けに、
    GOOGLE_CREDENTIALS_BASE64（credentials.jsonの中身をbase64化した文字列）が
    設定されていればそちらを優先する。未設定の場合はローカル開発向けに
    従来通りファイル（GOOGLE_CREDENTIALS_PATH、デフォルト credentials.json）を読む。
    """
    creds_b64 = os.environ.get('GOOGLE_CREDENTIALS_BASE64', '')
    if creds_b64:
        info = json.loads(base64.b64decode(creds_b64))
        return Credentials.from_service_account_info(info, scopes=SCOPES)
    return Credentials.from_service_account_file(
        os.environ.get('GOOGLE_CREDENTIALS_PATH', 'credentials.json'),
        scopes=SCOPES,
    )


def _get_sheet() -> gspread.Worksheet:
    creds = _load_credentials()
    client = gspread.authorize(creds)
    spreadsheet = client.open_by_key(os.environ['GOOGLE_SPREADSHEET_ID'])
    try:
        sheet = spreadsheet.worksheet(SHEET_NAME)
    except gspread.WorksheetNotFound:
        sheet = spreadsheet.add_worksheet(SHEET_NAME, rows=1000, cols=len(HEADERS))
        sheet.append_row(HEADERS)
    return sheet


def record_reservation(
    user_id: str,
    display_name: str,
    date: str,
    time: str,
    course_label: str = '',
    price: int | None = None,
):
    """予約をスプレッドシートに追記する。"""
    sheet = _get_sheet()
    now = datetime.now().strftime('%Y-%m-%d %H:%M:%S')
    price_str = f'{price:,}円' if price is not None else ''
    sheet.append_row([user_id, display_name, date, time, course_label, price_str, '予約済み', now])


def get_reservations_by_date(date_str: str) -> list[dict]:
    """指定日の予約済みレコードを返す（フォームのリアルタイム空き状況表示・二重予約防止に使用）。"""
    sheet = _get_sheet()
    records = sheet.get_all_records()
    return [r for r in records if r.get('予約日') == date_str and r.get('ステータス') == '予約済み']


def get_booked_times(date_str: str) -> list[str]:
    """指定日で予約済みの時間帯一覧を返す。"""
    return [r.get('予約時間', '') for r in get_reservations_by_date(date_str) if r.get('予約時間')]


def is_slot_taken(date_str: str, time_str: str) -> bool:
    """送信直前の再チェック用：その日時が既に予約済みかどうか。"""
    return time_str in get_booked_times(date_str)


def get_todays_reservations() -> list[dict]:
    """本日の予約済みレコードを返す（毎朝のリマインド送信用）。"""
    today = datetime.now().strftime('%Y-%m-%d')
    return get_reservations_by_date(today)


def get_reservations_by_user(user_id: str) -> list[dict]:
    """指定ユーザーの、今日以降の予約済みレコードを日時順で返す（LINEでのキャンセル一覧に使用）。"""
    today = datetime.now().strftime('%Y-%m-%d')
    sheet = _get_sheet()
    records = sheet.get_all_records()
    reservations = [
        r for r in records
        if r.get('ユーザーID') == user_id
        and r.get('ステータス') == '予約済み'
        and r.get('予約日', '') >= today
    ]
    return sorted(reservations, key=lambda r: (r.get('予約日', ''), r.get('予約時間', '')))


def cancel_reservation(user_id: str, date_str: str, time_str: str) -> bool:
    """本人の予約をキャンセル済みにする。該当行が見つかって更新できればTrue、見つからなければFalse。

    行の特定にはユーザーIDも条件に含め、他人の予約を誤ってキャンセルできないようにしている。
    """
    sheet = _get_sheet()
    values = sheet.get_all_values()
    status_col = HEADERS.index('ステータス') + 1

    for row_idx, row in enumerate(values[1:], start=2):  # 1行目はヘッダー
        record = dict(zip(HEADERS, row))
        if (
            record.get('ユーザーID') == user_id
            and record.get('予約日') == date_str
            and record.get('予約時間') == time_str
            and record.get('ステータス') == '予約済み'
        ):
            sheet.update_cell(row_idx, status_col, 'キャンセル済み')
            return True
    return False
