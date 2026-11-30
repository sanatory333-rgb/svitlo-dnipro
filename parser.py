#!/usr/bin/env python3
"""Refresh schedule.json from official DTEK and CEK outage schedules."""

from __future__ import annotations

import argparse
import json
import logging
import os
import re
import tempfile
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from typing import Any
from zoneinfo import ZoneInfo

import requests
from bs4 import BeautifulSoup


BASE_DIR = Path(__file__).resolve().parent
DEFAULT_SCHEDULE_PATH = BASE_DIR / "schedule.json"
DTEK_URL = "https://www.dtek-dnem.com.ua/ua/shutdowns"
CEK_URL = "https://cek.dp.ua/index.php/cpojivaham/vidkliuchennia.html"
# Public mirror of the official DTEK DisconSchedule JSON; direct requests can hit Incapsula.
MONITOR_JSON_URL = (
    "https://raw.githubusercontent.com/uapowerguardkit/outage-data-ua/main/data/dnipro.json"
)
KYIV = ZoneInfo("Europe/Kyiv")
DTEK_QUEUE_IDS = tuple(f"{number}.1" for number in range(1, 19))
CEK_QUEUE_IDS = tuple(
    f"{number}.{suffix}"
    for number in range(1, 7)
    for suffix in (1, 2)
)
MONTHS_UK = (
    "січня",
    "лютого",
    "березня",
    "квітня",
    "травня",
    "червня",
    "липня",
    "серпня",
    "вересня",
    "жовтня",
    "листопада",
    "грудня",
)
DATE_RE = re.compile(
    r"\b(?P<day>\d{1,2})\s+(?P<month>" + "|".join(MONTHS_UK) + r")\b",
    re.IGNORECASE,
)
QUEUE_RE = re.compile(
    r"\b(?:черг\w*\s*(?P<after>\d{1,2}\.\d)|"
    r"(?P<before>\d{1,2}\.\d)\s*черг\w*)\b",
    re.IGNORECASE,
)
INTERVAL_RE = re.compile(
    r"(?<!\d)(\d{1,2}:\d{2})\s*[-–—]\s*(\d{1,2}:\d{2})(?!\d)"
)
CEK_UPDATE_RE = re.compile(
    r"\b(?:додатково\s+застосов\w*|продовжен\w*|"
    r"затрим\w*\s+відновлен\w*)",
    re.IGNORECASE,
)
CEK_UPDATE_INTERVAL_RE = re.compile(
    r"(?<!\d)(\d{1,2}:\d{2})\s*(?:[-–—]|до)\s*"
    r"(\d{1,2}:\d{2})(?!\d)",
    re.IGNORECASE,
)
EMERGENCY_TERM_RE = re.compile(r"\b(?:екстрен\w*|аварійн\w*|ГАВ|ГОП)\b", re.IGNORECASE)
EMERGENCY_ACTIVE_RE = re.compile(
    r"\b(?:застосовуються|застосовується|діють|діє|тривають|введено|запроваджено)\b",
    re.IGNORECASE,
)
EMERGENCY_CANCELLED_RE = re.compile(
    r"\b(?:скасовано|скасовані|відмінено|припинено|не\s+діють|не\s+застосовуються|"
    r"повертаємось\s+до\s+графік)\b",
    re.IGNORECASE,
)
DTEK_HALF_HOUR_STATES = {
    "yes": (1, 1),
    "on": (1, 1),
    "1": (1, 1),
    "no": (0, 0),
    "off": (0, 0),
    "0": (0, 0),
    "maybe": (0, 0),
    "first": (0, 1),
    "mfirst": (0, 1),
    "second": (1, 0),
    "msecond": (1, 0),
}

LOGGER = logging.getLogger("schedule-parser")


class ScheduleSourceError(RuntimeError):
    """Raised when a source cannot provide a complete, current schedule."""


def build_session() -> requests.Session:
    session = requests.Session()
    session.headers.update(
        {
            "User-Agent": (
                "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
                "AppleWebKit/537.36 (KHTML, like Gecko) "
                "Chrome/131.0.0.0 Safari/537.36"
            ),
            "Accept": "text/html,application/json,application/xhtml+xml,"
            "application/xml;q=0.9,*/*;q=0.8",
            "Accept-Language": "uk-UA,uk;q=0.9,en-US;q=0.8,en;q=0.7",
            "Cache-Control": "no-cache",
        }
    )
    return session


def get_text(session: requests.Session, url: str, referer: str | None = None) -> str:
    headers = {"Referer": referer} if referer else None
    response = session.get(url, headers=headers, timeout=(8, 25))
    response.raise_for_status()
    response.encoding = response.apparent_encoding or response.encoding
    return response.text


def extract_js_assignment(page: str, name: str) -> dict[str, Any]:
    marker = re.search(
        rf"\bDisconSchedule\.{re.escape(name)}\s*=", page
    )
    if marker is None:
        raise ScheduleSourceError(f"DisconSchedule.{name} was not present in the page")

    start = marker.end()
    while start < len(page) and page[start].isspace():
        start += 1
    if start >= len(page) or page[start] not in "[{":
        raise ScheduleSourceError(f"DisconSchedule.{name} has no object value")

    stack: list[str] = []
    matching = {"}": "{", "]": "["}
    quote: str | None = None
    escaped = False

    for index in range(start, len(page)):
        character = page[index]
        if quote is not None:
            if escaped:
                escaped = False
            elif character == "\\":
                escaped = True
            elif character == quote:
                quote = None
            continue

        if character in "\"'":
            quote = character
        elif character in "[{":
            stack.append(character)
        elif character in "}]":
            if not stack or stack[-1] != matching[character]:
                raise ScheduleSourceError(
                    f"DisconSchedule.{name} has unbalanced brackets"
                )
            stack.pop()
            if not stack:
                try:
                    value = json.loads(page[start : index + 1])
                except json.JSONDecodeError as error:
                    raise ScheduleSourceError(
                        f"DisconSchedule.{name} is not valid JSON: {error}"
                    ) from error
                if not isinstance(value, dict):
                    raise ScheduleSourceError(f"DisconSchedule.{name} is not an object")
                return value

    raise ScheduleSourceError(f"DisconSchedule.{name} object is incomplete")


def source_day_data(fact: dict[str, Any]) -> dict[str, Any]:
    raw_data = fact.get("data")
    if not isinstance(raw_data, dict):
        if any(re.fullmatch(r"GPV\d+\.1", key) for key in fact):
            return fact
        raise ScheduleSourceError("The source fact has no hourly data")

    current_day = datetime.now(KYIV).date()
    today_key = str(fact.get("today", ""))
    if today_key in raw_data and isinstance(raw_data[today_key], dict):
        try:
            today = datetime.fromtimestamp(
                int(today_key), timezone.utc
            ).astimezone(KYIV).date()
        except (TypeError, ValueError, OSError):
            today = None
        if today == current_day:
            return raw_data[today_key]

    for key, value in raw_data.items():
        if not isinstance(value, dict):
            continue
        try:
            entry_day = datetime.fromtimestamp(int(key), timezone.utc).astimezone(KYIV).date()
        except (TypeError, ValueError, OSError):
            continue
        if entry_day == current_day:
            return value

    raise ScheduleSourceError("The source does not contain today's hourly schedule")


def dtek_schedule_from_values(values: Any, queue: str) -> dict[str, Any]:
    if isinstance(values, list):
        entries = {str(index + 1): value for index, value in enumerate(values)}
    elif isinstance(values, dict):
        entries = values
    else:
        raise ScheduleSourceError(f"ДТЕК {queue} is not an hourly schedule")

    half_hour_states: list[int] = []
    for hour in range(1, 25):
        value = entries.get(str(hour))
        if isinstance(value, dict):
            value = value.get("state", value.get("status", value.get("value")))
        normalized = str(value).strip().lower()
        states = DTEK_HALF_HOUR_STATES.get(normalized)
        if states is None:
            raise ScheduleSourceError(
                f"ДТЕК {queue}, hour {hour}: unknown status {value!r}"
            )
        half_hour_states.extend(states)

    intervals: list[dict[str, Any]] = []
    outage_start: int | None = None
    for slot, state in enumerate([*half_hour_states, 1]):
        if state == 0 and outage_start is None:
            outage_start = slot * 30
        elif state == 1 and outage_start is not None:
            start = outage_start
            end = slot * 30
            intervals.append(
                {
                    "start": f"{start // 60:02d}:{start % 60:02d}",
                    "end": "24:00" if end == 1440 else f"{end // 60:02d}:{end % 60:02d}",
                    "state": 0,
                }
            )
            outage_start = None

    return {"hours": [1] * 24, "intervals": intervals}


def dtek_groups(day_data: dict[str, Any]) -> dict[str, dict[str, Any]]:
    result: dict[str, dict[str, Any]] = {}
    for raw_group, values in day_data.items():
        match = re.fullmatch(r"GPV(\d{1,2})\.1", str(raw_group), re.IGNORECASE)
        if match is None:
            continue
        queue = f"{int(match.group(1))}.1"
        if queue in DTEK_QUEUE_IDS:
            result[queue] = dtek_schedule_from_values(values, queue)
    return result


def emergency_is_active(text: str) -> bool:
    for statement in re.split(r"[\n.!?;]+", text or ""):
        if (
            EMERGENCY_TERM_RE.search(statement)
            and EMERGENCY_ACTIVE_RE.search(statement)
            and not EMERGENCY_CANCELLED_RE.search(statement)
        ):
            return True
    return False


def dtek_emergency_text(page: str, fact: dict[str, Any]) -> str:
    soup = BeautifulSoup(page, "html.parser")
    notices = [
        node.get_text(" ", strip=True)
        for node in soup.select(".m-attention__text, .m-attention")
    ]
    for key in ("attention", "message", "alert"):
        value = fact.get(key)
        if isinstance(value, str):
            notices.append(value)
        elif isinstance(value, dict) and isinstance(value.get("text"), str):
            notices.append(value["text"])
    return "\n".join(notices)


def parse_dtek_page(page: str) -> tuple[dict[str, dict[str, Any]], bool]:
    if "Incapsula_Resource" in page and "DisconSchedule.fact" not in page:
        raise ScheduleSourceError("ДТЕК returned an anti-bot page, not schedule data")
    fact = extract_js_assignment(page, "fact")
    groups = dtek_groups(source_day_data(fact))
    missing = [queue for queue in DTEK_QUEUE_IDS if queue not in groups]
    if missing:
        raise ScheduleSourceError(f"ДТЕК page is missing queues: {', '.join(missing)}")
    return groups, emergency_is_active(dtek_emergency_text(page, fact))


def parse_dtek_clock(value: str, allow_end: bool = False) -> int:
    try:
        hour_text, minute_text = value.split(":")
        hour, minute = int(hour_text), int(minute_text)
    except (AttributeError, TypeError, ValueError) as error:
        raise ScheduleSourceError(f"Unsupported ДТЕК time value: {value}") from error
    if minute > 59 or hour > 24 or (hour == 24 and (not allow_end or minute != 0)):
        raise ScheduleSourceError(f"Unsupported ДТЕК time value: {value}")
    return hour * 60 + minute


def check_monitor_freshness(data: dict[str, Any]) -> None:
    raw_updated = data.get("lastUpdated")
    if not isinstance(raw_updated, str):
        raise ScheduleSourceError("The DTEK JSON mirror has no lastUpdated timestamp")
    try:
        updated = datetime.fromisoformat(raw_updated.replace("Z", "+00:00"))
    except ValueError as error:
        raise ScheduleSourceError("The DTEK JSON mirror timestamp is invalid") from error
    if updated.tzinfo is None:
        raise ScheduleSourceError("The DTEK JSON mirror timestamp has no timezone")

    age = datetime.now(timezone.utc) - updated.astimezone(timezone.utc)
    if age < timedelta(minutes=-10) or age > timedelta(hours=30):
        raise ScheduleSourceError(f"The DTEK JSON mirror is stale ({age})")

    fact = data.get("fact")
    raw_fact_updated = fact.get("update") if isinstance(fact, dict) else None
    if not isinstance(raw_fact_updated, str):
        raise ScheduleSourceError("The DTEK JSON mirror has no source update timestamp")
    try:
        fact_updated = datetime.strptime(
            raw_fact_updated, "%d.%m.%Y %H:%M"
        ).replace(tzinfo=KYIV)
    except ValueError as error:
        raise ScheduleSourceError(
            "The DTEK JSON mirror source update timestamp is invalid"
        ) from error
    fact_age = datetime.now(KYIV) - fact_updated
    if fact_age < timedelta(minutes=-10) or fact_age > timedelta(hours=30):
        raise ScheduleSourceError(f"The DTEK source data is stale ({fact_age})")


def parse_monitor_dtek(
    data: dict[str, Any]
) -> tuple[dict[str, dict[str, Any]], bool]:
    check_monitor_freshness(data)
    fact = data.get("fact")
    if not isinstance(fact, dict):
        raise ScheduleSourceError("The open monitor JSON has no fact object")
    groups = dtek_groups(source_day_data(fact))
    missing = [queue for queue in DTEK_QUEUE_IDS if queue not in groups]
    if missing:
        raise ScheduleSourceError(
            f"The open monitor is missing ДТЕК queues: {', '.join(missing)}"
        )
    attention = data.get("attention")
    alert_text = attention.get("text", "") if isinstance(attention, dict) else ""
    return groups, emergency_is_active(alert_text)


def fetch_dtek(
    session: requests.Session,
) -> tuple[dict[str, dict[str, Any]], bool]:
    try:
        page = get_text(session, DTEK_URL)
        groups, emergency = parse_dtek_page(page)
        LOGGER.info("Loaded all 18 ДТЕК queues from the operator page")
        return groups, emergency
    except (requests.RequestException, ScheduleSourceError) as error:
        LOGGER.warning("ДТЕК page unavailable or incomplete: %s", error)

    monitor = session.get(MONITOR_JSON_URL, timeout=(8, 25))
    monitor.raise_for_status()
    try:
        data = monitor.json()
    except ValueError as error:
        raise ScheduleSourceError("The open monitor did not return valid JSON") from error
    if not isinstance(data, dict):
        raise ScheduleSourceError("The DTEK JSON mirror root is not an object")
    groups, emergency = parse_monitor_dtek(data)
    LOGGER.info("Loaded all 18 ДТЕК queues from the official-data JSON mirror")
    return groups, emergency


def current_day_sections(text: str, current_day: date) -> list[str]:
    month = MONTHS_UK[current_day.month - 1]
    current_date_re = re.compile(
        rf"\b0?{current_day.day}\s+{re.escape(month)}\b", re.IGNORECASE
    )
    matches = list(current_date_re.finditer(text))
    if not matches:
        raise ScheduleSourceError(
            f"ЦЕК page has no schedule announcement for {current_day:%d.%m.%Y}"
        )

    sections: list[str] = []
    for match in matches:
        end = len(text)
        for next_date in DATE_RE.finditer(text, match.end()):
            parsed_month = MONTHS_UK.index(next_date.group("month").lower()) + 1
            if (int(next_date.group("day")), parsed_month) != (
                current_day.day,
                current_day.month,
            ):
                end = next_date.start()
                break
        sections.append(text[match.start() : end])
    return sections


def parse_clock(value: str) -> int:
    hour_text, minute_text = value.split(":")
    hour, minute = int(hour_text), int(minute_text)
    if minute not in (0, 30) or hour > 24 or (hour == 24 and minute != 0):
        raise ScheduleSourceError(f"Unsupported ЦЕК time value: {value}")
    return hour * 60 + minute


def cek_schedule_from_intervals(
    intervals: list[tuple[str, str]], queue: str
) -> dict[str, Any]:
    precise_intervals: list[dict[str, Any]] = []
    for start_text, end_text in intervals:
        start = parse_clock(start_text)
        end = parse_clock(end_text)
        if start == end:
            raise ScheduleSourceError(f"ЦЕК {queue}: zero-length interval")
        precise_intervals.append(
            {"start": start_text, "end": end_text, "state": 0}
        )
    return {"hours": [1] * 24, "intervals": precise_intervals}


def parse_cek_section(section: str) -> dict[str, dict[str, Any]]:
    matches = list(QUEUE_RE.finditer(section))
    groups: dict[str, dict[str, Any]] = {}
    for index, match in enumerate(matches):
        queue = match.group("after") or match.group("before")
        if queue not in CEK_QUEUE_IDS or queue in groups:
            continue
        end = matches[index + 1].start() if index + 1 < len(matches) else len(section)
        intervals = INTERVAL_RE.findall(section[match.end() : end])
        if intervals:
            groups[queue] = cek_schedule_from_intervals(intervals, queue)
    return groups


def apply_cek_schedule_updates(
    section: str, groups: dict[str, dict[str, Any]]
) -> None:
    for line in section.splitlines():
        if not CEK_UPDATE_RE.search(line):
            continue
        queue_matches = list(QUEUE_RE.finditer(line))
        if len(queue_matches) != 1:
            continue
        queue_match = queue_matches[0]
        queue = queue_match.group("after") or queue_match.group("before")
        if queue not in groups:
            continue

        updates = CEK_UPDATE_INTERVAL_RE.findall(line)
        if not updates:
            continue
        update_schedule = cek_schedule_from_intervals(updates, queue)
        intervals = groups[queue]["intervals"]
        known_intervals = {
            (item["start"], item["end"], item["state"]) for item in intervals
        }
        for interval in update_schedule["intervals"]:
            key = (interval["start"], interval["end"], interval["state"])
            if key not in known_intervals:
                intervals.append(interval)
                known_intervals.add(key)


def parse_cek_page(page: str) -> tuple[dict[str, dict[str, Any]], bool]:
    soup = BeautifulSoup(page, "html.parser")
    text = soup.get_text("\n", strip=True)
    sections = current_day_sections(text, datetime.now(KYIV).date())
    parsed_sections = [(parse_cek_section(section), section) for section in sections]
    groups, emergency_text = max(parsed_sections, key=lambda item: len(item[0]))
    missing = [queue for queue in CEK_QUEUE_IDS if queue not in groups]
    if missing:
        raise ScheduleSourceError(
            "ЦЕК page does not publish all 12 requested queue groups; missing: "
            + ", ".join(missing)
        )
    apply_cek_schedule_updates(emergency_text, groups)
    return groups, emergency_is_active(emergency_text)


def fetch_cek(session: requests.Session) -> tuple[dict[str, dict[str, Any]], bool]:
    try:
        page = get_text(session, CEK_URL, referer="https://cek.dp.ua/")
        groups, emergency = parse_cek_page(page)
    except (requests.RequestException, ScheduleSourceError) as error:
        raise ScheduleSourceError(
            "No current schedule was available from the official ЦЕК site"
        ) from error
    LOGGER.info("Loaded all 12 ЦЕК queues from the operator page: %s", CEK_URL)
    return groups, emergency


def validate_existing_schedule(data: Any) -> dict[str, Any]:
    if not isinstance(data, dict):
        raise ScheduleSourceError("schedule.json root must be an object")
    if not isinstance(data.get("isEmergency"), bool):
        raise ScheduleSourceError("schedule.json isEmergency must be a boolean")
    if not isinstance(data.get("updated_at"), str):
        raise ScheduleSourceError("schedule.json updated_at must be a string")
    operators = data.get("operators")
    if not isinstance(operators, dict):
        raise ScheduleSourceError("schedule.json has no operators object")
    queue_ids_by_operator = {
        "ДТЕК": DTEK_QUEUE_IDS,
        "ЦЕК": CEK_QUEUE_IDS,
    }
    for operator, queue_ids in queue_ids_by_operator.items():
        operator_data = operators.get(operator)
        if not isinstance(operator_data, dict):
            raise ScheduleSourceError(f"schedule.json has no {operator} schedules")
        if set(operator_data) != set(queue_ids):
            raise ScheduleSourceError(
                f"schedule.json {operator} queues do not match the expected queue set"
            )
        for queue in queue_ids:
            schedule = operator_data.get(queue)
            if isinstance(schedule, list):
                hours = schedule
                intervals: Any = []
            elif isinstance(schedule, dict):
                hours = schedule.get("hours")
                intervals = schedule.get("intervals", schedule.get("segments", []))
            else:
                hours = None
                intervals = None
            valid_hours = (
                isinstance(hours, list)
                and len(hours) == 24
                and all(value in (0, 1) and not isinstance(value, bool) for value in hours)
            )
            valid_intervals = isinstance(intervals, list)
            if valid_intervals:
                for interval in intervals:
                    if (
                        not isinstance(interval, dict)
                        or interval.get("state") not in (0, 1)
                        or isinstance(interval.get("state"), bool)
                    ):
                        valid_intervals = False
                        break
                    try:
                        start = parse_dtek_clock(interval.get("start"))
                        end = parse_dtek_clock(interval.get("end"), allow_end=True)
                    except (AttributeError, TypeError, ScheduleSourceError):
                        valid_intervals = False
                        break
                    if start == end:
                        valid_intervals = False
                        break
            if not valid_hours or not valid_intervals:
                raise ScheduleSourceError(
                    f"schedule.json has invalid {operator} queue {queue}"
                )
    return data


def write_json_atomically(path: Path, data: dict[str, Any]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    temporary_path: str | None = None
    try:
        with tempfile.NamedTemporaryFile(
            mode="w",
            encoding="utf-8",
            newline="\n",
            dir=path.parent,
            prefix=f".{path.name}.",
            suffix=".tmp",
            delete=False,
        ) as temporary_file:
            temporary_path = temporary_file.name
            json.dump(data, temporary_file, ensure_ascii=False, indent=2)
            temporary_file.write("\n")
            temporary_file.flush()
            os.fsync(temporary_file.fileno())
        os.replace(temporary_path, path)
    finally:
        if temporary_path and os.path.exists(temporary_path):
            os.unlink(temporary_path)


def refresh(schedule_path: Path, dry_run: bool = False) -> None:
    with schedule_path.open("r", encoding="utf-8") as schedule_file:
        existing = validate_existing_schedule(json.load(schedule_file))

    session = build_session()
    dtek, _ = fetch_dtek(session)
    cek, _ = fetch_cek(session)

    result = dict(existing)
    result["description"] = (
        "Графік: 1 — світло є, 0 — відключення. "
        "Інтервали відключень збережено з точністю до 30 хвилин."
    )
    result["updated_at"] = datetime.now(KYIV).isoformat(timespec="seconds")
    result["isEmergency"] = False
    result["operators"] = {"ДТЕК": dtek, "ЦЕК": cek}
    result.pop("operational_alerts", None)

    if dry_run:
        LOGGER.info(
            "Dry run successful: ДТЕК has 18 queues, ЦЕК has 12; isEmergency=%s",
            result["isEmergency"],
        )
        return

    write_json_atomically(schedule_path, result)
    LOGGER.info("Updated %s at %s", schedule_path, result["updated_at"])


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--schedule",
        type=Path,
        default=DEFAULT_SCHEDULE_PATH,
        help="schedule.json path (default: next to parser.py)",
    )
    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="fetch and validate sources without writing schedule.json",
    )
    args = parser.parse_args()

    logging.basicConfig(
        level=logging.INFO,
        format="%(asctime)s %(levelname)s %(message)s",
        datefmt="%Y-%m-%d %H:%M:%S",
    )
    try:
        refresh(args.schedule, args.dry_run)
    except (
        OSError,
        json.JSONDecodeError,
        requests.RequestException,
        ScheduleSourceError,
        ValueError,
    ) as error:
        LOGGER.error("Update aborted; %s was left unchanged: %s", args.schedule, error)
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
