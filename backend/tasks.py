from celery import Celery
import os
from .main import scan
from .store import snapshot

app = Celery("pursuit", broker=os.getenv("REDIS_URL", "redis://redis:6379/0"))
app.conf.beat_schedule = {"collect": {"task": "pursuit.scan", "schedule": 21600}}


@app.task(name="pursuit.scan", ignore_result=True)
def scheduled():
    if snapshot().get("schedule"):
        scan()
