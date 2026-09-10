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

# Gunicorn等からインポートされて起動する本番環境でも必ずリマインダーが
# 動くよう、モジュール読み込み時に起動する（__main__ブロック内には置かない）。
start_scheduler()

# 友だちへの通知先（キャンセル確定時などにオーナーへ知らせる場合に使用）
OWNER_LINE_USER_ID = os.environ.get('OWNER_LINE_USER_ID', '')

# LIFF予約フォーム用（LINEログインチャネルID＝IDトークンのaud検証に使用）
LIFF_ID = os.environ.get('LIFF_ID', '')
LIFF_CHANNEL_ID = os.environ.get('LIFF_CHANNEL_ID', '')

WEEKDAY_JP = {0: '月', 1: '火', 2: '水', 3: '木', 4: '金', 5: '土', 6: '日'}

# ── 営業日・営業時間（確定） ───────────────────────────────────────────────
# 店舗の施術ご案内時間（Googleマップ掲載の営業時間）はキーワード応答でのみ使用する。
# LINE予約の受付自体は曜日を絞らず毎日、7:00〜20:00の枠で受け付ける（オーナー確定事項）。
BUSINESS_HOURS_TEXT = os.environ.get(
    'BUSINESS_HOURS_TEXT',
    '月・木 10:00〜12:00／14:00〜20:00　土 14:00〜20:00\n'
    '（火・水・金・日は定休）\n'
    'ご予約自体は毎日7:00〜20:00の枠からLINEで承っております。',
)

TIME_SLOTS = [f'{h:02d}:00' for h in range(7, 21)]  # 07:00〜20:00（1時間刻み・毎日）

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
    """予約可能な日付一覧を返す。予約受付は曜日を絞らず毎日行う。"""
    d = datetime.now() + timedelta(days=1)
    return [d + timedelta(days=i) for i in range(count)]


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

    if 'キャンセル' in text:
        _send_cancel_menu(event.reply_token, event.source.user_id)
        return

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
        '「キャンセル」と送信するとご予約の取り消しができます。\n'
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

    elif action == 'cancel_confirm':
        date, time = data['date'], data['time']
        user_id = event.source.user_id
        try:
            cancelled = sheets.cancel_reservation(user_id, date, time)
        except Exception as e:
            logger.error('キャンセル処理失敗: %s', e)
            _reply(event.reply_token, '処理中にエラーが発生しました。お手数ですがこの画面でお問い合わせください。')
            return

        if not cancelled:
            _reply(event.reply_token, 'ご予約が見つかりませんでした。すでにキャンセル済みか、内容をご確認のうえもう一度お試しください。')
            return

        _reply(
            event.reply_token,
            f'{format_date_jp(date)} {time}のご予約をキャンセルしました。またのご利用をお待ちしております🌿',
        )
        if OWNER_LINE_USER_ID:
            try:
                with ApiClient(config) as api_client:
                    MessagingApi(api_client).push_message(PushMessageRequest(
                        to=OWNER_LINE_USER_ID,
                        messages=[TextMessage(
                            text=f'【キャンセル通知】{format_date_jp(date)} {time}のご予約がキャンセルされました。',
                        )],
                    ))
            except Exception as e:
                logger.error('オーナーへのキャンセル通知失敗: %s', e)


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


def _send_cancel_menu(reply_token: str, user_id: str):
    """本人の今日以降の予約済み一覧をクイックリプライで表示し、タップでキャンセルできるようにする。"""
    try:
        reservations = sheets.get_reservations_by_user(user_id)
    except Exception as e:
        logger.error('予約一覧取得失敗: %s', e)
        _reply(reply_token, '予約状況の確認中にエラーが発生しました。お手数ですがこの画面でお問い合わせください。')
        return

    if not reservations:
        _reply(reply_token, '現在、キャンセル可能なご予約はありません。')
        return

    items = [
        QuickReplyItem(action=PostbackAction(
            label=f'{format_date_jp(r["予約日"])} {r["予約時間"]}',
            data=f'action=cancel_confirm&date={r["予約日"]}&time={r["予約時間"]}',
            display_text=f'{format_date_jp(r["予約日"])} {r["予約時間"]} をキャンセル',
        ))
        for r in reservations
    ]
    with ApiClient(config) as api_client:
        MessagingApi(api_client).reply_message(ReplyMessageRequest(
            reply_token=reply_token,
            messages=[TextMessage(
                text='キャンセルするご予約をお選びください🙏（タップすると確定します）',
                quick_reply=QuickReply(items=items),
            )],
        ))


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
    # ローカル開発専用。本番はRailway上でGunicornから起動する（Procfile参照）。
    # use_reloader=Falseでリローダーによるスケジューラーの二重起動を防ぐ。
    app.run(port=5000, debug=os.environ.get('FLASK_DEBUG') == '1', use_reloader=False)
