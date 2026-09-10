import os
from datetime import datetime
import gspread
from google.oauth2.service_account import Credentials

SCOPES = ['https://www.googleapis.com/auth/spreadsheets']
SHEET_NAME = '予約一覧'
HEADERS = ['ユーザーID', '名前', '予約日', '予約時間', 'コース', '料金', 'ステータス', '登録日時']


def _get_sheet() -> gspread.Worksheet:
    creds = Credentials.from_service_account_file(
        os.environ.get('GOOGLE_CREDENTIALS_PATH', 'credentials.json'),
        scopes=SCOPES,
    )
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
