import os
import logging
from datetime import datetime, timedelta
import requests
from flask import Flask, request, abort, render_template, jsonify
from dotenv import load_dotenv
from linebot.v3 import WebhookHandler
from linebot.v3.exceptions import InvalidSignatureError
from linebot.v3.messaging import (
    Configuration, ApiClient, MessagingApi,
    ReplyMessageRequest, PushMessageRequest, TextMessage,
    QuickReply, QuickReplyItem, PostbackAction,
)
from linebot.v3.webhooks import (
    MessageEvent, PostbackEvent, TextMessageContent, FollowEvent,
)
import sheets
from reminders import start_scheduler

load_dotenv()

logger = logging.getLogger(__name__)

app = Flask(__name__)
config = Configuration(access_token=os.environ['LINE_CHANNEL_ACCESS_TOKEN'])
handler = WebhookHandler(os.environ['LINE_CHANNEL_SECRET'])

# LIFF予約フォーム用（LINEログインチャネルID＝IDトークンのaud検証に使用）
LIFF_ID = os.environ.get('LIFF_ID', '')
LIFF_CHANNEL_ID = os.environ.get('LIFF_CHANNEL_ID', '')

WEEKDAY_JP = {0: '月', 1: '火', 2: '水', 3: '木', 4: '金', 5: '土', 6: '日'}

# ── 営業日・営業時間（暫定） ───────────────────────────────────────────────
# TODO(2026-09-10): 営業日・定休日・営業時間はオーナーが9/10に確定予定。
# 確定後は CLOSED_WEEKDAY と BUSINESS_HOURS_TEXT を更新すること。
# 未確定の間は「定休日なし・時間は個別案内」で予約自体は止めない運用とする。
_CLOSED_WEEKDAY_ENV = os.environ.get('CLOSED_WEEKDAY', '')  # 例: '0' = 月曜定休
CLOSED_WEEKDAY = int(_CLOSED_WEEKDAY_ENV) if _CLOSED_WEEKDAY_ENV.strip() != '' else None
BUSINESS_HOURS_TEXT = os.environ.get(
    'BUSINESS_HOURS_TEXT',
    '営業時間・定休日は現在調整中です（9/10頃確定予定）。\n'
    '確定次第、公式LINE・LPにてお知らせいたします。\n'
    'ご予約可能な日程は「予約」メニューからご確認いただけます。',
)

TIME_SLOTS = ['10:00', '11:00', '12:00', '13:00', '14:00', '15:00', '16:00', '17:00', '18:00']

COURSES = {
    'trial30': {'label': '初回お試し 30分', 'price': 1000},
    'regular30': {'label': '通常 30分', 'price': 2000},
    'regular60': {'label': '通常 1時間', 'price': 3500},
}

ADDRESS_TEXT = (
    '📍 アクセス\n\n'
    '広島県呉市三条一丁目5-9 1F\n'
    'JR呉線 川原石駅から徒歩16分\n\n'
    '🚗 駐車場は2台ございます（満車の場合は近隣コインパーキングをご利用ください）。'
)

PRICE_TEXT = (
    '💴 料金のご案内（すべて税込）\n\n'
    '・初回お試し：30分 1,000円\n'
    '・通常料金：30分 2,000円／1時間 3,500円\n'
    '・延長：30分ごと +1,500円（最長2時間まで）\n\n'
    '※お支払いは現金のみとなります。'
)

WELCOME_MESSAGE = (
    '🌿 elixir公式LINEへのご登録ありがとうございます。\n\n'
    '呉市三条一丁目のリラクゼーションサロン「elixir」です。\n'
    'セラゼム マスターV4による、心身のリラックスサポートを目的としたケアをご提供しております。\n\n'
    '✨ 初回のお客様は 30分 1,000円（税込）でお試しいただけます。\n\n'
    'ご予約は「予約」とメッセージを送るか、下部のメニューからどうぞ。\n'
    '「料金」「アクセス」「営業時間」などのキーワードにも自動でお答えします。\n\n'
    '※お支払いは現金のみです。'
)

# メッセージ本文に含まれていれば反応するキーワード自動応答（「予約」は専用フローのため除外）
KEYWORD_RESPONSES = {
    '料金': PRICE_TEXT,
    '値段': PRICE_TEXT,
    'アクセス': ADDRESS_TEXT,
    '駐車場': ADDRESS_TEXT,
    '営業時間': BUSINESS_HOURS_TEXT,
    '定休日': BUSINESS_HOURS_TEXT,
    'よくある質問': 'よくある質問はLPのFAQページにまとめています。メニューの「よくある質問」ボタンからご覧ください。',
    'FAQ': 'よくある質問はLPのFAQページにまとめています。メニューの「よくある質問」ボタンからご覧ください。',
    'お問い合わせ': 'ご不明な点はこちらのトーク画面にそのままメッセージをお送りください。担当よりご返信いたします。',
}


def format_date_jp(date_str: str) -> str:
    dt = datetime.strptime(date_str, '%Y-%m-%d')
    return f"{dt.month}月{dt.day}日({WEEKDAY_JP[dt.weekday()]})"


def get_available_dates(count: int = 7) -> list[datetime]:
    result = []
    d = datetime.now() + timedelta(days=1)
    while len(result) < count:
        if CLOSED_WEEKDAY is None or d.weekday() != CLOSED_WEEKDAY:
            result.append(d)
        d += timedelta(days=1)
    return result


def build_confirmation_text(display_name: str, date: str, time: str, course: dict) -> str:
    date_str = format_date_jp(date)
    price_line = f'（¥{course["price"]:,}）' if course.get('price') is not None else ''
    return (
        f'✅ ご予約を承りました！\n\n'
        f'━━━━━━━━━━━━━\n'
        f'📅 日付：{date_str}\n'
        f'🕐 時間：{time}\n'
        f'💆 コース：{course.get("label", "")}{price_line}\n'
        f'👤 {display_name}様\n'
        f'━━━━━━━━━━━━━\n\n'
        f'⚠️ お支払いは現金のみとなります。\n'
        f'📍 呉市三条一丁目5-9 1F（JR呉線 川原石駅 徒歩16分）\n'
        f'🚗 駐車場2台（満車時は近隣コインパーキングをご利用ください）\n\n'
        f'ご予約日の朝8時にリマインドをお送りします。\n'
        f'ご来店をお待ちしております！🌸'
    )


def verify_liff_id_token(id_token: str) -> dict:
    """LIFFのIDトークンをLINEサーバーで検証し、ユーザー情報(sub, name)を取得する。

    参考: https://developers.line.biz/ja/reference/line-login/#verify-id-token
    """
    resp = requests.post(
        'https://api.line.me/oauth2/v2.1/verify',
        data={'id_token': id_token, 'client_id': LIFF_CHANNEL_ID},
        timeout=5,
    )
    resp.raise_for_status()
    payload = resp.json()
    return {'user_id': payload['sub'], 'display_name': payload.get('name', 'お客様')}


# ── Webhook endpoint ──────────────────────────────────────────────────────────

@app.route('/callback', methods=['POST'])
def callback():
    signature = request.headers['X-Line-Signature']
    body = request.get_data(as_text=True)
    try:
        handler.handle(body, signature)
    except InvalidSignatureError:
        abort(400)
    return 'OK'


# ── LIFF予約フォーム（Web版・リアルタイム空き状況＋即時確定） ──────────────────

@app.route('/liff/reserve')
def liff_reserve_page():
    dates = get_available_dates()
    return render_template(
        'reserve.html',
        liff_id=LIFF_ID,
        dates=[{'value': d.strftime('%Y-%m-%d'), 'label': format_date_jp(d.strftime('%Y-%m-%d'))} for d in dates],
        time_slots=TIME_SLOTS,
        courses=[{'key': k, 'label': c['label'], 'price': c['price']} for k, c in COURSES.items()],
    )


@app.route('/api/availability')
def api_availability():
    """指定日の予約済み時間帯を返す（フォームでリアルタイムに空き状況を反映するため）。"""
    date = request.args.get('date', '')
    try:
        datetime.strptime(date, '%Y-%m-%d')
    except ValueError:
        return jsonify({'error': 'invalid_date'}), 400
    try:
        booked = sheets.get_booked_times(date)
    except Exception as e:
        logger.error('空き状況取得失敗: %s', e)
        return jsonify({'error': 'sheet_error'}), 502
    return jsonify({'date': date, 'booked_times': booked})


@app.route('/api/reserve', methods=['POST'])
def api_reserve():
    """フォーム送信を受け取り、その場で空き状況を再チェックしてから確定する。"""
    body = request.get_json(silent=True) or {}
    id_token = body.get('idToken', '')
    date = body.get('date', '')
    time = body.get('time', '')
    course_key = body.get('course', '')

    if not id_token or time not in TIME_SLOTS or course_key not in COURSES:
        return jsonify({'ok': False, 'error': 'invalid_request'}), 400
    try:
        datetime.strptime(date, '%Y-%m-%d')
    except ValueError:
        return jsonify({'ok': False, 'error': 'invalid_request'}), 400

    try:
        user = verify_liff_id_token(id_token)
    except Exception as e:
        logger.error('LIFF IDトークン検証失敗: %s', e)
        return jsonify({'ok': False, 'error': 'auth_failed'}), 401

    # 送信直前に空き状況を再チェック（表示後に他の人が予約した場合の二重予約防止）
    try:
        if sheets.is_slot_taken(date, time):
            return jsonify({'ok': False, 'error': 'slot_taken'}), 409
    except Exception as e:
        logger.error('空き状況再チェック失敗: %s', e)
        return jsonify({'ok': False, 'error': 'sheet_error'}), 502

    course = COURSES[course_key]
    try:
        sheets.record_reservation(
            user['user_id'], user['display_name'], date, time, course['label'], course['price'],
        )
    except Exception as e:
        logger.error('予約記録失敗: %s', e)
        return jsonify({'ok': False, 'error': 'sheet_error'}), 502

    confirmation = build_confirmation_text(user['display_name'], date, time, course)
    try:
        with ApiClient(config) as api_client:
            MessagingApi(api_client).push_message(PushMessageRequest(
                to=user['user_id'],
                messages=[TextMessage(text=confirmation)],
            ))
    except Exception as e:
        # 記録は成功しているのでレスポンスは成功にするが、通知失敗はログに残す
        logger.error('確定メッセージのプッシュ送信失敗: %s', e)

    return jsonify({
        'ok': True,
        'date': format_date_jp(date),
        'time': time,
        'course_label': course['label'],
        'price': course['price'],
    })


# ── Follow (友だち追加) handler ────────────────────────────────────────────────

@handler.add(FollowEvent)
def handle_follow(event):
    _reply(event.reply_token, WELCOME_MESSAGE)


# ── Message handler ───────────────────────────────────────────────────────────

@handler.add(MessageEvent, message=TextMessageContent)
def handle_message(event):
    text = event.message.text.strip()

    if '予約' in text:
        _send_reservation_entry(event.reply_token)
        return

    for keyword, response in KEYWORD_RESPONSES.items():
        if keyword in text:
            _reply(event.reply_token, response)
            return

    _reply(
        event.reply_token,
        '「予約」と送信すると予約フォームのご案内をお送りします。\n'
        '「料金」「アクセス」「営業時間」などのキーワードにも自動でお答えします。',
    )


# ── Postback handler（チャット形式の予約フロー：フォームを使わない場合の代替導線） ──

@handler.add(PostbackEvent)
def handle_postback(event):
    data = dict(kv.split('=', 1) for kv in event.postback.data.split('&'))
    action = data.get('action')

    if action == 'select_date':
        _send_time_menu(event.reply_token, data['date'])

    elif action == 'select_course':
        _send_course_menu(event.reply_token, data['date'], data['time'])

    elif action == 'confirm_booking':
        date, time, course_key = data['date'], data['time'], data.get('course', '')
        course = COURSES.get(course_key, {'label': '未選択', 'price': None})
        user_id = event.source.user_id

        with ApiClient(config) as api_client:
            api = MessagingApi(api_client)
            profile = api.get_profile(user_id)
            display_name = profile.display_name

            if sheets.is_slot_taken(date, time):
                _reply(event.reply_token, 'その時間はちょうど他のお客様のご予約が確定しました。もう一度「予約」からお選びください🙏')
                return

            sheets.record_reservation(
                user_id, display_name, date, time, course['label'], course['price'],
            )
            confirmation = build_confirmation_text(display_name, date, time, course)
            api.reply_message(ReplyMessageRequest(
                reply_token=event.reply_token,
                messages=[TextMessage(text=confirmation)],
            ))


# ── Helpers ───────────────────────────────────────────────────────────────────

def _reply(reply_token: str, text: str):
    with ApiClient(config) as api_client:
        MessagingApi(api_client).reply_message(
            ReplyMessageRequest(reply_token=reply_token, messages=[TextMessage(text=text)])
        )


def _send_reservation_entry(reply_token: str):
    """予約フォーム（LIFF）への案内。LINEのトーク内でURLをタップするとLIFFフォームが開く。"""
    if LIFF_ID:
        liff_url = f'https://liff.line.me/{LIFF_ID}'
        text = (
            '📅 ご予約はこちらのフォームから、空き状況を見ながらその場で確定できます。\n\n'
            f'{liff_url}\n\n'
            'うまく開けない場合は、この画面で「予約」と送信していただければ、\n'
            'チャット形式でもご予約いただけます。'
        )
    else:
        # LIFF未設定の場合は従来のチャット形式にフォールバック
        text = None

    if text:
        _reply(reply_token, text)
    else:
        _send_date_menu(reply_token)


def _send_date_menu(reply_token: str):
    dates = get_available_dates()
    items = [
        QuickReplyItem(action=PostbackAction(
            label=f"{d.month}月{d.day}日({WEEKDAY_JP[d.weekday()]})",
            data=f'action=select_date&date={d.strftime("%Y-%m-%d")}',
            display_text=f"{d.month}月{d.day}日({WEEKDAY_JP[d.weekday()]})",
        ))
        for d in dates
    ]
    with ApiClient(config) as api_client:
        MessagingApi(api_client).reply_message(ReplyMessageRequest(
            reply_token=reply_token,
            messages=[TextMessage(
                text='ご希望の日程をお選びください📅',
                quick_reply=QuickReply(items=items),
            )],
        ))


def _send_time_menu(reply_token: str, date: str):
    date_str = format_date_jp(date)
    booked = set(sheets.get_booked_times(date))
    items = [
        QuickReplyItem(action=PostbackAction(
            label=t,
            data=f'action=select_course&date={date}&time={t}',
            display_text=t,
        ))
        for t in TIME_SLOTS if t not in booked
    ]
    with ApiClient(config) as api_client:
        MessagingApi(api_client).reply_message(ReplyMessageRequest(
            reply_token=reply_token,
            messages=[TextMessage(
                text=f'{date_str}のご希望のお時間をお選びください🕐（すでに埋まっている時間は表示されません）',
                quick_reply=QuickReply(items=items),
            )],
        ))


def _send_course_menu(reply_token: str, date: str, time: str):
    items = [
        QuickReplyItem(action=PostbackAction(
            label=f'{c["label"]} ¥{c["price"]:,}',
            data=f'action=confirm_booking&date={date}&time={time}&course={key}',
            display_text=f'{c["label"]} ¥{c["price"]:,}',
        ))
        for key, c in COURSES.items()
    ]
    with ApiClient(config) as api_client:
        MessagingApi(api_client).reply_message(ReplyMessageRequest(
            reply_token=reply_token,
            messages=[TextMessage(
                text='ご希望のコースをお選びください💆',
                quick_reply=QuickReply(items=items),
            )],
        ))


if __name__ == '__main__':
    start_scheduler()
    # use_reloader=False でAPSchedulerの二重起動を防ぐ
    app.run(port=5000, debug=True, use_reloader=False)
