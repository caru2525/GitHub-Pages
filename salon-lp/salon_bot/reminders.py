import os
import logging
from datetime import datetime
from apscheduler.schedulers.background import BackgroundScheduler
from apscheduler.triggers.cron import CronTrigger
from linebot.v3.messaging import (
    Configuration, ApiClient, MessagingApi,
    PushMessageRequest, TextMessage,
)
import sheets

logger = logging.getLogger(__name__)

WEEKDAY_JP = {0: '月', 1: '火', 2: '水', 3: '木', 4: '金', 5: '土', 6: '日'}


def send_reminders():
    """本日予約のユーザー全員にプッシュ通知を送る。"""
    try:
        reservations = sheets.get_todays_reservations()
    except Exception as e:
        logger.error('スプレッドシート取得失敗: %s', e)
        return

    if not reservations:
        logger.info('本日の予約なし')
        return

    config = Configuration(access_token=os.environ['LINE_CHANNEL_ACCESS_TOKEN'])
    now = datetime.now()
    date_str = f"{now.month}月{now.day}日({WEEKDAY_JP[now.weekday()]})"

    with ApiClient(config) as api_client:
        api = MessagingApi(api_client)
        for r in reservations:
            user_id = r.get('ユーザーID', '')
            name = r.get('名前', 'お客様')
            time = r.get('予約時間', '')
            course = r.get('コース', '')
            course_line = f'💆 コース：{course}\n' if course else ''
            message = (
                f'🌸 本日のご予約リマインドです\n\n'
                f'━━━━━━━━━━━━━\n'
                f'📅 日付：{date_str}\n'
                f'🕐 時間：{time}\n'
                f'{course_line}'
                f'👤 {name}様\n'
                f'━━━━━━━━━━━━━\n\n'
                f'お支払いは現金のみとなります。\n'
                f'本日のご来店をお待ちしております！\n'
                f'ご不明な点はお気軽にご連絡ください。'
            )
            try:
                api.push_message(PushMessageRequest(
                    to=user_id,
                    messages=[TextMessage(text=message)],
                ))
                logger.info('リマインド送信: %s (%s)', name, user_id)
            except Exception as e:
                logger.error('リマインド失敗 %s: %s', user_id, e)


def start_scheduler() -> BackgroundScheduler:
    """毎朝8:00にリマインダーを実行するスケジューラーを起動する。"""
    scheduler = BackgroundScheduler(timezone='Asia/Tokyo')
    scheduler.add_job(
        send_reminders,
        CronTrigger(hour=8, minute=0, timezone='Asia/Tokyo'),
        id='daily_reminder',
        replace_existing=True,
    )
    scheduler.start()
    logger.info('スケジューラー起動: 毎朝8:00にリマインド送信')
    return scheduler
