"""
GOLDEN MINUTE 2.0 – Crash-to-Care Intelligence System
Common Backend: Python Flask + Flask-SocketIO + SQLite

Connects two separate dashboards in real time:
  - Main Control Center:        http://localhost:5000/index.html
  - Hospital ED Console:        http://localhost:5000/hospital.html

NOTE: This is a simulated hackathon demonstration backend.
No real hospitals or emergency dispatch services are connected.
"""

from __future__ import annotations

import json
import os
import sqlite3
from datetime import datetime
from pathlib import Path
from typing import Any

from flask import Flask, jsonify, request, send_from_directory
from flask_socketio import SocketIO, emit

BASE_DIR = Path(__file__).resolve().parent
DB_PATH = BASE_DIR / "golden_minute.db"

app = Flask(__name__, static_folder=None)
app.config["SECRET_KEY"] = os.environ.get("GM2_SECRET_KEY", "golden-minute-demo-secret-key")

socketio = SocketIO(
    app,
    cors_allowed_origins="*",
    async_mode="threading",
)

ALLOWED_STATUSES = {
    "REQUEST_SENT",
    "ACKNOWLEDGED",
    "ACCEPTED",
    "REJECTED",
    "EN_ROUTE",
    "COMPLETED",
}

STATUS_LABELS = {
    "REQUEST_SENT": "PENDING",
    "ACKNOWLEDGED": "Acknowledged",
    "ACCEPTED": "ACCEPTED",
    "REJECTED": "REJECTED",
    "EN_ROUTE": "En Route",
    "COMPLETED": "Completed",
}

HISTORICAL_STATUSES = {"COMPLETED", "REJECTED"}

STATUS_ALIASES = {
    "request sent": "REQUEST_SENT",
    "request_sent": "REQUEST_SENT",
    "pending": "REQUEST_SENT",
    "sent": "REQUEST_SENT",
    "acknowledged": "ACKNOWLEDGED",
    "accepted": "ACCEPTED",
    "rejected": "REJECTED",
    "en route": "EN_ROUTE",
    "en_route": "EN_ROUTE",
    "completed": "COMPLETED",
}


def now_time_str() -> str:
    return datetime.now().strftime("%H:%M:%S")


def now_iso() -> str:
    return datetime.now().isoformat(timespec="seconds")


def get_db() -> sqlite3.Connection:
    conn = sqlite3.connect(str(DB_PATH), timeout=10)
    conn.row_factory = sqlite3.Row
    return conn


def init_db() -> None:
    with get_db() as conn:
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS emergency_requests (
                request_id TEXT PRIMARY KEY,
                accident_id TEXT NOT NULL,
                vehicle_id TEXT NOT NULL,
                location TEXT NOT NULL,
                latitude REAL,
                longitude REAL,
                severity TEXT NOT NULL,
                confidence REAL,
                detection_timestamp TEXT NOT NULL,
                hospital_id TEXT NOT NULL,
                hospital_name TEXT NOT NULL,
                distance_km REAL,
                eta_min INTEGER,
                status TEXT NOT NULL DEFAULT 'REQUEST_SENT',
                response_timestamp TEXT,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL,
                source TEXT DEFAULT 'Control Center (Simulated)',
                UNIQUE(accident_id, hospital_id)
            )
            """
        )
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS request_history (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                request_id TEXT NOT NULL,
                accident_id TEXT NOT NULL,
                status TEXT NOT NULL,
                actor TEXT NOT NULL,
                note TEXT,
                timestamp TEXT NOT NULL,
                FOREIGN KEY (request_id) REFERENCES emergency_requests(request_id)
                    ON DELETE CASCADE
            )
            """
        )

        # Additive migration: add ambulance tracking columns without touching existing rows
        existing_cols = {
            row["name"]
            for row in conn.execute("PRAGMA table_info(emergency_requests)").fetchall()
        }
        ambulance_columns = [
            ("amb_status", "TEXT"),
            ("amb_lat", "REAL"),
            ("amb_lng", "REAL"),
            ("amb_remaining_km", "REAL"),
            ("amb_eta_min", "REAL"),
            ("amb_progress", "REAL"),
            ("amb_speed_kmh", "REAL"),
            ("amb_route_label", "TEXT"),
            ("amb_routes_compared", "INTEGER"),
            ("amb_updated_at", "TEXT"),
        ]
        for col_name, col_type in ambulance_columns:
            if col_name not in existing_cols:
                conn.execute(f"ALTER TABLE emergency_requests ADD COLUMN {col_name} {col_type}")

        # Additive table for Vehicle Emergency Reporting website (isolated from emergency_requests rows)
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS vehicle_emergency_reports (
                report_id TEXT PRIMARY KEY,
                accident_id TEXT NOT NULL,
                trigger_type TEXT NOT NULL,
                trigger_label TEXT,
                vehicle_id TEXT NOT NULL,
                vehicle_type TEXT,
                vehicle_plate TEXT,
                vehicle_model TEXT,
                device_id TEXT,
                driver_name TEXT,
                driver_phone TEXT,
                driver_blood_group TEXT,
                contact_name TEXT,
                contact_phone TEXT,
                medical_notes TEXT,
                location TEXT NOT NULL,
                latitude REAL,
                longitude REAL,
                gps_available INTEGER NOT NULL DEFAULT 0,
                gps_simulated INTEGER NOT NULL DEFAULT 1,
                gps_mode TEXT,
                gps_accuracy_m REAL,
                gps_source TEXT,
                severity TEXT NOT NULL,
                confidence REAL,
                driver_response TEXT,
                escalation_status TEXT,
                note TEXT,
                telemetry_json TEXT,
                status TEXT NOT NULL DEFAULT 'RECEIVED',
                hospital_request_id TEXT,
                hospital_name TEXT,
                source TEXT DEFAULT 'Vehicle Emergency Website',
                event_timestamp TEXT NOT NULL,
                acknowledged_at TEXT,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL
            )
            """
        )

        conn.commit()


def serialize_request_row(row: sqlite3.Row) -> dict[str, Any]:
    raw_status = row["status"]
    return {
        "requestId": row["request_id"],
        "request_id": row["request_id"],
        "accidentId": row["accident_id"],
        "accident_id": row["accident_id"],
        "vehicleId": row["vehicle_id"],
        "vehicle_id": row["vehicle_id"],
        "accidentLocation": row["location"],
        "location": row["location"],
        "latitude": row["latitude"],
        "longitude": row["longitude"],
        "lat": row["latitude"],
        "lng": row["longitude"],
        "severity": row["severity"],
        "confidence": row["confidence"],
        "detectionTimestamp": row["detection_timestamp"],
        "createdAt": row["detection_timestamp"],
        "timestamp": row["created_at"],
        "hospitalId": row["hospital_id"],
        "hospital_id": row["hospital_id"],
        "hospitalName": row["hospital_name"],
        "hospital_name": row["hospital_name"],
        "distanceKm": row["distance_km"] if row["distance_km"] is not None else 0.0,
        "etaMin": row["eta_min"] if row["eta_min"] is not None else 0,
        "statusCode": raw_status,
        "status": STATUS_LABELS.get(raw_status, raw_status),
        "isHistorical": raw_status in HISTORICAL_STATUSES,
        "responseTimestamp": row["response_timestamp"],
        "response_timestamp": row["response_timestamp"],
        "ambulance": {
            "status": row["amb_status"],
            "lat": row["amb_lat"],
            "lng": row["amb_lng"],
            "remainingKm": row["amb_remaining_km"],
            "etaMin": row["amb_eta_min"],
            "progress": row["amb_progress"],
            "speedKmh": row["amb_speed_kmh"],
            "routeLabel": row["amb_route_label"],
            "routesCompared": row["amb_routes_compared"],
            "updatedAt": row["amb_updated_at"],
        },
        "updatedAt": row["updated_at"],
        "source": row["source"],
    }


def serialize_history_row(row: sqlite3.Row) -> dict[str, Any]:
    return {
        "id": row["id"],
        "requestId": row["request_id"],
        "accidentId": row["accident_id"],
        "status": STATUS_LABELS.get(row["status"], row["status"]),
        "statusCode": row["status"],
        "actor": row["actor"],
        "note": row["note"],
        "timestamp": row["timestamp"],
    }


VEHICLE_REPORT_STATUSES = {"RECEIVED", "ACKNOWLEDGED", "DISPATCHED", "RESOLVED"}
VEHICLE_REPORT_STATUS_LABELS = {
    "RECEIVED": "Delivered to Control Center",
    "ACKNOWLEDGED": "Acknowledged by Control Center",
    "DISPATCHED": "Dispatched to Hospital",
    "RESOLVED": "Resolved",
}


def serialize_vehicle_report_row(row: sqlite3.Row) -> dict[str, Any]:
    raw_status = row["status"] or "RECEIVED"
    telemetry = None
    if row["telemetry_json"]:
        try:
            telemetry = json.loads(row["telemetry_json"])
        except (TypeError, ValueError):
            telemetry = None

    return {
        "reportId": row["report_id"],
        "accidentId": row["accident_id"],
        "triggerType": row["trigger_type"],
        "triggerLabel": row["trigger_label"],
        "vehicle": {
            "id": row["vehicle_id"],
            "type": row["vehicle_type"] or "Car",
            "plate": row["vehicle_plate"] or "",
            "model": row["vehicle_model"] or "",
            "deviceId": row["device_id"] or "",
        },
        "driver": {
            "name": row["driver_name"] or "",
            "phone": row["driver_phone"] or "",
            "bloodGroup": row["driver_blood_group"] or "",
            "contactName": row["contact_name"] or "",
            "contactPhone": row["contact_phone"] or "",
            "medicalNotes": row["medical_notes"] or "",
        },
        "location": {
            "label": row["location"],
            "lat": row["latitude"],
            "lng": row["longitude"],
            "available": bool(row["gps_available"]),
            "isSimulated": bool(row["gps_simulated"]),
            "mode": row["gps_mode"] or ("simulated" if row["gps_simulated"] else "live_gps"),
            "accuracyM": row["gps_accuracy_m"],
            "source": row["gps_source"] or "",
        },
        "severity": row["severity"],
        "confidencePct": row["confidence"] if row["confidence"] is not None else 100,
        "driverResponse": row["driver_response"],
        "escalationStatus": row["escalation_status"],
        "note": row["note"] or "",
        "telemetry": telemetry,
        "statusCode": raw_status,
        "syncStatus": VEHICLE_REPORT_STATUS_LABELS.get(raw_status, raw_status),
        "hospitalRequestId": row["hospital_request_id"],
        "hospitalName": row["hospital_name"],
        "source": row["source"],
        "timestamp": row["event_timestamp"],
        "acknowledgedAt": row["acknowledged_at"],
        "receivedAt": row["created_at"],
        "updatedAt": row["updated_at"],
        "simulated": True,
    }


def create_vehicle_report_record(data: dict[str, Any]) -> tuple[dict[str, Any], int]:
    report_id = str(data.get("reportId") or data.get("report_id") or "").strip()
    accident_id = str(data.get("accidentId") or data.get("accident_id") or "").strip()
    trigger_type = str(data.get("triggerType") or data.get("trigger_type") or "").strip().upper()
    severity = str(data.get("severity") or "Critical").strip()

    vehicle = data.get("vehicle") if isinstance(data.get("vehicle"), dict) else {}
    driver = data.get("driver") if isinstance(data.get("driver"), dict) else {}
    location = data.get("location") if isinstance(data.get("location"), dict) else {}

    vehicle_id = str(vehicle.get("id") or data.get("vehicleId") or data.get("vehicle_id") or "").strip()
    if not report_id or not vehicle_id or trigger_type not in {"MANUAL_SOS", "AUTO_SENSOR"}:
        return {
            "ok": False,
            "error": "Missing or invalid required fields: reportId, vehicle.id, and triggerType (MANUAL_SOS or AUTO_SENSOR).",
        }, 400

    if not accident_id:
        accident_id = report_id

    raw_lat = location.get("lat", data.get("latitude"))
    raw_lng = location.get("lng", data.get("longitude"))
    gps_available = bool(location.get("available")) and raw_lat is not None and raw_lng is not None
    latitude = None
    longitude = None
    accuracy_m = location.get("accuracyM")

    if gps_available:
        try:
            latitude = round(float(raw_lat), 6)
            longitude = round(float(raw_lng), 6)
            if not (-90.0 <= latitude <= 90.0) or not (-180.0 <= longitude <= 180.0):
                return {"ok": False, "error": "GPS coordinates out of valid range."}, 400
            accuracy_m = float(accuracy_m) if accuracy_m is not None else None
        except (TypeError, ValueError):
            gps_available = False
            latitude = None
            longitude = None
            accuracy_m = None

    loc_label = str(location.get("label") or ("GPS Location Unavailable" if not gps_available else "Vehicle Reported Location")).strip()
    gps_simulated = 1 if location.get("isSimulated", True) else 0
    gps_mode = str(location.get("mode") or ("unavailable" if not gps_available else ("simulated" if gps_simulated else "live_gps")))
    gps_source = str(location.get("source") or ("Unavailable" if not gps_available else "Vehicle Unit"))

    confidence = data.get("confidencePct", data.get("confidence", 100))
    try:
        confidence = float(confidence) if confidence is not None else 100.0
    except (TypeError, ValueError):
        confidence = 100.0

    event_ts = str(data.get("timestamp") or now_iso()).strip()
    created_at = now_iso()
    telemetry = data.get("telemetry")
    telemetry_json = json.dumps(telemetry) if telemetry is not None else None

    try:
        with get_db() as conn:
            existing = conn.execute(
                "SELECT * FROM vehicle_emergency_reports WHERE report_id = ?",
                (report_id,),
            ).fetchone()
            if existing:
                return {
                    "ok": False,
                    "duplicate": True,
                    "error": f"Duplicate report prevented: '{report_id}' was already received by the backend.",
                    "existing": serialize_vehicle_report_row(existing),
                }, 409

            conn.execute(
                """
                INSERT INTO vehicle_emergency_reports (
                    report_id, accident_id, trigger_type, trigger_label,
                    vehicle_id, vehicle_type, vehicle_plate, vehicle_model, device_id,
                    driver_name, driver_phone, driver_blood_group, contact_name, contact_phone, medical_notes,
                    location, latitude, longitude, gps_available, gps_simulated, gps_mode, gps_accuracy_m, gps_source,
                    severity, confidence, driver_response, escalation_status, note, telemetry_json,
                    status, source, event_timestamp, created_at, updated_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    report_id,
                    accident_id,
                    trigger_type,
                    str(data.get("triggerLabel") or ("Manual SOS Button" if trigger_type == "MANUAL_SOS" else "Auto-Detected (ESP32+MPU6050)")),
                    vehicle_id,
                    str(vehicle.get("type") or "Car"),
                    str(vehicle.get("plate") or ""),
                    str(vehicle.get("model") or ""),
                    str(vehicle.get("deviceId") or ""),
                    str(driver.get("name") or ""),
                    str(driver.get("phone") or ""),
                    str(driver.get("bloodGroup") or ""),
                    str(driver.get("contactName") or ""),
                    str(driver.get("contactPhone") or ""),
                    str(driver.get("medicalNotes") or ""),
                    loc_label,
                    latitude,
                    longitude,
                    1 if gps_available else 0,
                    gps_simulated,
                    gps_mode,
                    accuracy_m,
                    gps_source,
                    severity,
                    confidence,
                    str(data.get("driverResponse") or ("Driver Initiated SOS" if trigger_type == "MANUAL_SOS" else "Pending")),
                    str(data.get("escalationStatus") or ("Manual SOS Report" if trigger_type == "MANUAL_SOS" else "Marked for Emergency Escalation")),
                    str(data.get("note") or ""),
                    telemetry_json,
                    "RECEIVED",
                    str(data.get("source") or "Vehicle Emergency Website (Simulated)"),
                    event_ts,
                    created_at,
                    created_at,
                ),
            )
            conn.commit()
            created_row = conn.execute(
                "SELECT * FROM vehicle_emergency_reports WHERE report_id = ?",
                (report_id,),
            ).fetchone()
    except sqlite3.IntegrityError:
        return {"ok": False, "duplicate": True, "error": f"Duplicate report '{report_id}' blocked."}, 409
    except sqlite3.Error as exc:
        return {"ok": False, "error": f"Database error: {exc}"}, 500

    record = serialize_vehicle_report_row(created_row)
    socketio.emit(
        "vehicle_emergency_reported",
        {
            "type": "VEHICLE_EMERGENCY_REPORTED",
            "eventId": f"VEH:{record['reportId']}:{created_at}",
            "report": record,
            "timestamp": now_time_str(),
        },
    )
    return {
        "ok": True,
        "report": record,
        "receipt": {
            "reportId": record["reportId"],
            "accidentId": record["accidentId"],
            "statusCode": record["statusCode"],
            "status": record["syncStatus"],
            "receivedAt": created_at,
        },
    }, 201


def update_vehicle_report_status(report_id: str, data: dict[str, Any]) -> tuple[dict[str, Any], int]:
    raw_status = str(data.get("status") or "").strip().upper()
    if raw_status not in VEHICLE_REPORT_STATUSES:
        return {
            "ok": False,
            "error": "Invalid status. Allowed: RECEIVED, ACKNOWLEDGED, DISPATCHED, RESOLVED.",
        }, 400

    updated_at = now_iso()
    hospital_request_id = data.get("hospitalRequestId") or data.get("hospital_request_id")
    hospital_name = data.get("hospitalName") or data.get("hospital_name")

    try:
        with get_db() as conn:
            existing = conn.execute(
                "SELECT * FROM vehicle_emergency_reports WHERE report_id = ?",
                (report_id,),
            ).fetchone()
            if not existing:
                return {"ok": False, "error": f"Vehicle report '{report_id}' not found."}, 404

            ack_at = existing["acknowledged_at"]
            if raw_status in {"ACKNOWLEDGED", "DISPATCHED", "RESOLVED"} and not ack_at:
                ack_at = now_time_str()

            conn.execute(
                """
                UPDATE vehicle_emergency_reports
                SET status = ?,
                    hospital_request_id = COALESCE(?, hospital_request_id),
                    hospital_name = COALESCE(?, hospital_name),
                    acknowledged_at = COALESCE(?, acknowledged_at),
                    updated_at = ?
                WHERE report_id = ?
                """,
                (raw_status, hospital_request_id, hospital_name, ack_at, updated_at, report_id),
            )
            conn.commit()
            updated_row = conn.execute(
                "SELECT * FROM vehicle_emergency_reports WHERE report_id = ?",
                (report_id,),
            ).fetchone()
    except sqlite3.Error as exc:
        return {"ok": False, "error": f"Database error: {exc}"}, 500

    record = serialize_vehicle_report_row(updated_row)
    socketio.emit(
        "vehicle_report_status_updated",
        {
            "type": "VEHICLE_REPORT_STATUS_UPDATED",
            "eventId": f"VEH_STATUS:{record['reportId']}:{raw_status}:{updated_at}",
            "report": record,
            "reportId": record["reportId"],
            "accidentId": record["accidentId"],
            "statusCode": record["statusCode"],
            "status": record["syncStatus"],
            "hospitalRequestId": record["hospitalRequestId"],
            "hospitalName": record["hospitalName"],
            "timestamp": now_time_str(),
        },
    )
    return {"ok": True, "report": record}, 200


def generate_next_request_id(conn: sqlite3.Connection) -> str:
    rows = conn.execute("SELECT request_id FROM emergency_requests").fetchall()
    max_num = 5000
    for r in rows:
        digits = "".join(ch for ch in str(r["request_id"]) if ch.isdigit())
        if digits:
            max_num = max(max_num, int(digits))
    return f"REQ-{max_num + 1}"


def normalize_status(value: str | None) -> str | None:
    if not value:
        return None
    cleaned = str(value).strip().lower()
    if cleaned in STATUS_ALIASES:
        return STATUS_ALIASES[cleaned]
    upper = str(value).strip().upper()
    if upper in ALLOWED_STATUSES:
        return upper
    return None


def create_request_record(data: dict[str, Any]) -> tuple[dict[str, Any], int]:
    accident_id = str(data.get("accident_id") or data.get("accidentId") or "").strip()
    vehicle_id = str(data.get("vehicle_id") or data.get("vehicleId") or "").strip()
    location = str(data.get("location") or data.get("accidentLocation") or "").strip()
    severity = str(data.get("severity") or "").strip()
    hospital_id = str(data.get("hospital_id") or data.get("hospitalId") or "").strip()
    hospital_name = str(data.get("hospital_name") or data.get("hospitalName") or "").strip()

    missing = [
        name
        for name, val in [
            ("accident_id", accident_id),
            ("vehicle_id", vehicle_id),
            ("location", location),
            ("severity", severity),
            ("hospital_id", hospital_id),
            ("hospital_name", hospital_name),
        ]
        if not val
    ]
    if missing:
        return {"ok": False, "error": f"Missing required fields: {', '.join(missing)}"}, 400

    latitude = data.get("latitude", data.get("lat"))
    longitude = data.get("longitude", data.get("lng"))
    confidence = data.get("confidence")
    detection_ts = str(data.get("timestamp") or data.get("detectionTimestamp") or now_time_str()).strip()
    distance_km = data.get("distance_km", data.get("distanceKm"))
    eta_min = data.get("eta_min", data.get("etaMin"))
    source = str(data.get("source") or "Control Center (Simulated)").strip()

    try:
        latitude = float(latitude) if latitude is not None and latitude != "" else None
        longitude = float(longitude) if longitude is not None and longitude != "" else None
        confidence = float(confidence) if confidence is not None and confidence != "" else None
        distance_km = float(distance_km) if distance_km is not None and distance_km != "" else None
        eta_min = int(round(float(eta_min))) if eta_min is not None and eta_min != "" else None
    except (TypeError, ValueError):
        return {"ok": False, "error": "Invalid numeric format for coordinates, confidence, distance, or ETA."}, 400

    if latitude is None or longitude is None:
        return {"ok": False, "error": "Missing required GPS coordinates: latitude and longitude."}, 400
    if not (-90.0 <= latitude <= 90.0) or not (-180.0 <= longitude <= 180.0):
        return {"ok": False, "error": "GPS coordinates out of valid range (lat -90..90, lng -180..180)."}, 400

    latitude = round(latitude, 6)
    longitude = round(longitude, 6)

    created_at = now_iso()
    event_time = now_time_str()

    try:
        with get_db() as conn:
            # Prevent duplicate emergency requests for the same (accident_id, hospital_id)
            existing = conn.execute(
                """
                SELECT * FROM emergency_requests
                WHERE accident_id = ? AND hospital_id = ?
                """,
                (accident_id, hospital_id),
            ).fetchone()
            if existing:
                return {
                    "ok": False,
                    "duplicate": True,
                    "error": f"Emergency request already exists for {accident_id} at {hospital_name} ({existing['request_id']}).",
                    "existing": serialize_request_row(existing),
                }, 409

            request_id = str(data.get("request_id") or data.get("requestId") or "").strip() or generate_next_request_id(conn)

            conn.execute(
                """
                INSERT INTO emergency_requests (
                    request_id, accident_id, vehicle_id, location,
                    latitude, longitude, severity, confidence,
                    detection_timestamp, hospital_id, hospital_name,
                    distance_km, eta_min, status, response_timestamp,
                    created_at, updated_at, source
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    request_id,
                    accident_id,
                    vehicle_id,
                    location,
                    latitude,
                    longitude,
                    severity,
                    confidence,
                    detection_ts,
                    hospital_id,
                    hospital_name,
                    distance_km,
                    eta_min,
                    "REQUEST_SENT",
                    None,
                    created_at,
                    created_at,
                    source,
                ),
            )
            conn.execute(
                """
                INSERT INTO request_history (request_id, accident_id, status, actor, note, timestamp)
                VALUES (?, ?, ?, ?, ?, ?)
                """,
                (
                    request_id,
                    accident_id,
                    "REQUEST_SENT",
                    "Control Center",
                    f"Simulated emergency request sent to {hospital_name} for {vehicle_id} ({severity}).",
                    event_time,
                ),
            )
            conn.commit()

            created_row = conn.execute(
                "SELECT * FROM emergency_requests WHERE request_id = ?",
                (request_id,),
            ).fetchone()
    except sqlite3.IntegrityError:
        return {"ok": False, "duplicate": True, "error": "Duplicate emergency request prevented."}, 409
    except sqlite3.Error as exc:
        return {"ok": False, "error": f"Database error: {exc}"}, 500

    record = serialize_request_row(created_row)
    socketio.emit(
        "incoming_emergency_request",
        {
            "type": "HOSPITAL_REQUEST_CREATED",
            "eventId": f"CREATE:{record['requestId']}:{created_at}",
            "request": record,
            "timestamp": event_time,
        },
    )
    return {"ok": True, "request": record}, 201


def respond_to_request(request_id: str, data: dict[str, Any]) -> tuple[dict[str, Any], int]:
    status_code = normalize_status(data.get("status"))
    if not status_code:
        return {
            "ok": False,
            "error": "Invalid status. Allowed values: ACCEPTED, REJECTED, ACKNOWLEDGED, EN_ROUTE, COMPLETED.",
        }, 400

    actor = str(data.get("actor") or "Hospital ED Console").strip()
    note = str(data.get("note") or "").strip()
    response_ts = now_time_str()
    updated_at = now_iso()

    try:
        with get_db() as conn:
            existing = conn.execute(
                "SELECT * FROM emergency_requests WHERE request_id = ?",
                (request_id,),
            ).fetchone()
            if not existing:
                return {"ok": False, "error": f"Emergency request '{request_id}' not found."}, 404

            final_note = note or (
                f"{existing['hospital_name']} responded {STATUS_LABELS.get(status_code, status_code)} "
                f"for {existing['accident_id']} (simulated)."
            )

            conn.execute(
                """
                UPDATE emergency_requests
                SET status = ?, response_timestamp = ?, updated_at = ?
                WHERE request_id = ?
                """,
                (status_code, response_ts, updated_at, request_id),
            )
            conn.execute(
                """
                INSERT INTO request_history (request_id, accident_id, status, actor, note, timestamp)
                VALUES (?, ?, ?, ?, ?, ?)
                """,
                (
                    request_id,
                    existing["accident_id"],
                    status_code,
                    actor,
                    final_note,
                    response_ts,
                ),
            )
            conn.commit()

            updated_row = conn.execute(
                "SELECT * FROM emergency_requests WHERE request_id = ?",
                (request_id,),
            ).fetchone()
    except sqlite3.Error as exc:
        return {"ok": False, "error": f"Database error: {exc}"}, 500

    record = serialize_request_row(updated_row)
    socketio.emit(
        "hospital_response_updated",
        {
            "type": "HOSPITAL_REQUEST_UPDATED",
            "eventId": f"UPDATE:{record['requestId']}:{record['statusCode']}:{updated_at}",
            "request": record,
            "requestId": record["requestId"],
            "accidentId": record["accidentId"],
            "hospitalId": record["hospitalId"],
            "hospitalName": record["hospitalName"],
            "status": record["status"],
            "statusCode": record["statusCode"],
            "responseTimestamp": response_ts,
            "timestamp": response_ts,
        },
    )
    return {"ok": True, "request": record}, 200


# ==========================================================================
# Static Dashboard Routes (Reuses existing dashboards without modification)
# ==========================================================================

@app.route("/")
@app.route("/index.html")
def serve_control_center():
    return send_from_directory(str(BASE_DIR), "index.html")


@app.route("/hospital")
@app.route("/hospital.html")
def serve_hospital_dashboard():
    return send_from_directory(str(BASE_DIR), "hospital.html")


@app.route("/<path:filename>")
def serve_static_asset(filename: str):
    if filename.startswith("api/"):
        return jsonify({"ok": False, "error": "API endpoint not found"}), 404
    resolved = (BASE_DIR / filename).resolve()
    if not str(resolved).startswith(str(BASE_DIR)) or not resolved.is_file():
        return jsonify({"ok": False, "error": "File not found"}), 404
    return send_from_directory(str(BASE_DIR), filename)


# ==========================================================================
# REST API Endpoints
# ==========================================================================

@app.get("/api/health")
def api_health():
    with get_db() as conn:
        count = conn.execute("SELECT COUNT(*) FROM emergency_requests").fetchone()[0]
        veh_count = conn.execute("SELECT COUNT(*) FROM vehicle_emergency_reports").fetchone()[0]
    return jsonify(
        {
            "ok": True,
            "backend": "flask-socketio-sqlite",
            "database": DB_PATH.name,
            "requestsCount": count,
            "vehicleReportsCount": veh_count,
        }
    )


# ==========================================================================
# Vehicle Emergency Reports API (Connects Vehicle Emergency Website -> CC)
# ==========================================================================

@app.get("/api/vehicle-reports")
def api_list_vehicle_reports():
    with get_db() as conn:
        rows = conn.execute(
            "SELECT * FROM vehicle_emergency_reports ORDER BY created_at DESC, rowid DESC"
        ).fetchall()
    return jsonify(
        {
            "ok": True,
            "reports": [serialize_vehicle_report_row(r) for r in rows],
        }
    )


@app.get("/api/vehicle-reports/<report_id>")
def api_get_vehicle_report(report_id: str):
    with get_db() as conn:
        row = conn.execute(
            "SELECT * FROM vehicle_emergency_reports WHERE report_id = ?",
            (report_id,),
        ).fetchone()
    if not row:
        return jsonify({"ok": False, "error": "Vehicle emergency report not found"}), 404
    return jsonify({"ok": True, "report": serialize_vehicle_report_row(row)})


@app.post("/api/vehicle-reports")
def api_create_vehicle_report():
    payload = request.get_json(silent=True) or {}
    body, status_code = create_vehicle_report_record(payload)
    return jsonify(body), status_code


@app.route("/api/vehicle-reports/<report_id>/status", methods=["POST", "PATCH", "PUT"])
def api_update_vehicle_report_status(report_id: str):
    payload = request.get_json(silent=True) or {}
    body, status_code = update_vehicle_report_status(report_id, payload)
    return jsonify(body), status_code


@app.get("/api/requests")
def api_list_requests():
    hospital_id = request.args.get("hospital_id")
    accident_id = request.args.get("accident_id")

    query = "SELECT * FROM emergency_requests"
    conditions = []
    params: list[Any] = []

    if hospital_id and hospital_id != "ALL":
        conditions.append("hospital_id = ?")
        params.append(hospital_id)
    if accident_id:
        conditions.append("accident_id = ?")
        params.append(accident_id)

    if conditions:
        query += " WHERE " + " AND ".join(conditions)
    query += " ORDER BY created_at DESC, rowid DESC"

    with get_db() as conn:
        rows = conn.execute(query, params).fetchall()
        history_rows = conn.execute(
            "SELECT * FROM request_history ORDER BY id DESC LIMIT 60"
        ).fetchall()

    return jsonify(
        {
            "ok": True,
            "requests": [serialize_request_row(r) for r in rows],
            "history": [serialize_history_row(h) for h in history_rows],
        }
    )


@app.get("/api/requests/<request_id>")
def api_get_request(request_id: str):
    with get_db() as conn:
        row = conn.execute(
            "SELECT * FROM emergency_requests WHERE request_id = ?",
            (request_id,),
        ).fetchone()
        if not row:
            return jsonify({"ok": False, "error": "Emergency request not found"}), 404
        history_rows = conn.execute(
            "SELECT * FROM request_history WHERE request_id = ? ORDER BY id DESC",
            (request_id,),
        ).fetchall()

    return jsonify(
        {
            "ok": True,
            "request": serialize_request_row(row),
            "history": [serialize_history_row(h) for h in history_rows],
        }
    )


@app.post("/api/requests")
def api_create_request():
    payload = request.get_json(silent=True) or {}
    body, status_code = create_request_record(payload)
    return jsonify(body), status_code


@app.route("/api/requests/<request_id>/respond", methods=["POST", "PATCH"])
@app.route("/api/requests/<request_id>", methods=["PATCH", "PUT"])
def api_respond_request(request_id: str):
    payload = request.get_json(silent=True) or {}
    body, status_code = respond_to_request(request_id, payload)
    return jsonify(body), status_code


def update_request_location(request_id: str, data: dict[str, Any]) -> tuple[dict[str, Any], int]:
    raw_lat = data.get("latitude", data.get("lat"))
    raw_lng = data.get("longitude", data.get("lng"))
    location = data.get("location") or data.get("accidentLocation")
    actor = str(data.get("actor") or "Control Center").strip()

    try:
        latitude = float(raw_lat)
        longitude = float(raw_lng)
    except (TypeError, ValueError):
        return {"ok": False, "error": "Valid numeric latitude and longitude are required."}, 400

    if not (-90.0 <= latitude <= 90.0) or not (-180.0 <= longitude <= 180.0):
        return {"ok": False, "error": "GPS coordinates out of valid range (lat -90..90, lng -180..180)."}, 400

    latitude = round(latitude, 6)
    longitude = round(longitude, 6)
    ts = now_time_str()
    updated_at = now_iso()

    try:
        with get_db() as conn:
            existing = conn.execute(
                "SELECT * FROM emergency_requests WHERE request_id = ?",
                (request_id,),
            ).fetchone()
            if not existing:
                return {"ok": False, "error": f"Emergency request '{request_id}' not found."}, 404

            new_location = str(location).strip() if location else existing["location"]
            conn.execute(
                """
                UPDATE emergency_requests
                SET location = ?, latitude = ?, longitude = ?, updated_at = ?
                WHERE request_id = ?
                """,
                (new_location, latitude, longitude, updated_at, request_id),
            )
            conn.execute(
                """
                INSERT INTO request_history (request_id, accident_id, status, actor, note, timestamp)
                VALUES (?, ?, ?, ?, ?, ?)
                """,
                (
                    request_id,
                    existing["accident_id"],
                    existing["status"],
                    actor,
                    f"Simulated GPS location updated to {latitude:.4f}, {longitude:.4f} ({new_location}).",
                    ts,
                ),
            )
            conn.commit()
            updated_row = conn.execute(
                "SELECT * FROM emergency_requests WHERE request_id = ?",
                (request_id,),
            ).fetchone()
    except sqlite3.Error as exc:
        return {"ok": False, "error": f"Database error: {exc}"}, 500

    record = serialize_request_row(updated_row)
    socketio.emit(
        "emergency_location_updated",
        {
            "type": "EMERGENCY_LOCATION_UPDATED",
            "request": record,
            "requestId": record["requestId"],
            "accidentId": record["accidentId"],
            "latitude": latitude,
            "longitude": longitude,
            "location": new_location,
            "timestamp": ts,
        },
    )
    return {"ok": True, "request": record}, 200


ALLOWED_AMBULANCE_STATUSES = {"Dispatched", "En Route", "Arrived"}


def update_ambulance_tracking(request_id: str, data: dict[str, Any]) -> tuple[dict[str, Any], int]:
    amb_status = str(data.get("status") or "").strip()
    if amb_status not in ALLOWED_AMBULANCE_STATUSES:
        return {
            "ok": False,
            "error": "Invalid ambulance status. Allowed: Dispatched, En Route, Arrived.",
        }, 400

    try:
        amb_lat = float(data.get("lat", data.get("latitude")))
        amb_lng = float(data.get("lng", data.get("longitude")))
        remaining_km = float(data.get("remainingKm", data.get("remaining_km", 0.0)))
        eta_min = float(data.get("etaMin", data.get("eta_min", 0.0)))
        progress = float(data.get("progress", 0.0))
        speed_kmh = data.get("speedKmh", data.get("speed_kmh"))
        speed_kmh = float(speed_kmh) if speed_kmh is not None and speed_kmh != "" else 55.0
        routes_compared = data.get("routesCompared", data.get("routes_compared"))
        routes_compared = int(routes_compared) if routes_compared is not None and routes_compared != "" else 1
    except (TypeError, ValueError):
        return {"ok": False, "error": "Invalid numeric values for ambulance tracking."}, 400

    if not (-90.0 <= amb_lat <= 90.0) or not (-180.0 <= amb_lng <= 180.0):
        return {"ok": False, "error": "Ambulance GPS coordinates out of valid range."}, 400
    if not (5.0 <= speed_kmh <= 140.0):
        return {"ok": False, "error": "Simulated speed must be between 5 and 140 km/h."}, 400

    amb_lat = round(amb_lat, 6)
    amb_lng = round(amb_lng, 6)
    remaining_km = max(0.0, round(remaining_km, 2))
    eta_min = max(0.0, round(eta_min, 1))
    progress = max(0.0, min(100.0, round(progress, 1)))
    speed_kmh = round(speed_kmh, 1)
    routes_compared = max(1, routes_compared)
    route_label = str(data.get("routeLabel") or data.get("route_label") or "OSRM Fastest Route").strip()[:80]
    ts = now_time_str()
    updated_at = now_iso()
    record_history = bool(data.get("logHistory", False))
    actor = str(data.get("actor") or "Ambulance Simulation").strip()

    try:
        with get_db() as conn:
            existing = conn.execute(
                "SELECT * FROM emergency_requests WHERE request_id = ?",
                (request_id,),
            ).fetchone()
            if not existing:
                return {"ok": False, "error": f"Emergency request '{request_id}' not found."}, 404

            prev_amb_status = existing["amb_status"]
            conn.execute(
                """
                UPDATE emergency_requests
                SET amb_status = ?, amb_lat = ?, amb_lng = ?, amb_remaining_km = ?,
                    amb_eta_min = ?, amb_progress = ?, amb_speed_kmh = ?,
                    amb_route_label = ?, amb_routes_compared = ?, amb_updated_at = ?, updated_at = ?
                WHERE request_id = ?
                """,
                (
                    amb_status,
                    amb_lat,
                    amb_lng,
                    remaining_km,
                    eta_min,
                    progress,
                    speed_kmh,
                    route_label,
                    routes_compared,
                    ts,
                    updated_at,
                    request_id,
                ),
            )

            # Log history only on status transitions (or explicit request) to keep audit log clean
            if record_history or prev_amb_status != amb_status:
                conn.execute(
                    """
                    INSERT INTO request_history (request_id, accident_id, status, actor, note, timestamp)
                    VALUES (?, ?, ?, ?, ?, ?)
                    """,
                    (
                        request_id,
                        existing["accident_id"],
                        amb_status.upper().replace(" ", "_"),
                        actor,
                        f"Simulated ambulance status: {amb_status} · {route_label} ({remaining_km:.2f} km left, ETA {eta_min:.1f} min @ {speed_kmh:.0f} km/h demo).",
                        ts,
                    ),
                )
            conn.commit()
            updated_row = conn.execute(
                "SELECT * FROM emergency_requests WHERE request_id = ?",
                (request_id,),
            ).fetchone()
    except sqlite3.Error as exc:
        return {"ok": False, "error": f"Database error: {exc}"}, 500

    record = serialize_request_row(updated_row)
    socketio.emit(
        "ambulance_tracking_updated",
        {
            "type": "AMBULANCE_TRACKING_UPDATED",
            "eventId": f"AMB:{request_id}:{amb_status}:{progress}:{ts}",
            "requestId": request_id,
            "accidentId": record["accidentId"],
            "hospitalId": record["hospitalId"],
            "hospitalName": record["hospitalName"],
            "ambulance": record["ambulance"],
            "request": record,
            "timestamp": ts,
        },
    )
    return {"ok": True, "request": record, "ambulance": record["ambulance"]}, 200


@app.route("/api/requests/<request_id>/ambulance", methods=["POST", "PATCH", "PUT"])
def api_update_ambulance(request_id: str):
    payload = request.get_json(silent=True) or {}
    body, status_code = update_ambulance_tracking(request_id, payload)
    return jsonify(body), status_code


@app.route("/api/requests/<request_id>/location", methods=["POST", "PATCH", "PUT"])
def api_update_request_location(request_id: str):
    payload = request.get_json(silent=True) or {}
    body, status_code = update_request_location(request_id, payload)
    return jsonify(body), status_code


@app.get("/api/locations")
def api_list_locations():
    with get_db() as conn:
        rows = conn.execute(
            """
            SELECT request_id, accident_id, vehicle_id, location, latitude, longitude,
                   severity, status, hospital_id, hospital_name, detection_timestamp, response_timestamp
            FROM emergency_requests
            WHERE latitude IS NOT NULL AND longitude IS NOT NULL
            ORDER BY created_at DESC, rowid DESC
            """
        ).fetchall()
    return jsonify(
        {
            "ok": True,
            "locations": [
                {
                    "requestId": r["request_id"],
                    "accidentId": r["accident_id"],
                    "vehicleId": r["vehicle_id"],
                    "location": r["location"],
                    "latitude": r["latitude"],
                    "longitude": r["longitude"],
                    "severity": r["severity"],
                    "status": STATUS_LABELS.get(r["status"], r["status"]),
                    "hospitalId": r["hospital_id"],
                    "hospitalName": r["hospital_name"],
                    "detectionTimestamp": r["detection_timestamp"],
                    "responseTimestamp": r["response_timestamp"],
                }
                for r in rows
            ],
        }
    )


@app.get("/api/history")
def api_history():
    with get_db() as conn:
        rows = conn.execute(
            "SELECT * FROM request_history ORDER BY id DESC LIMIT 100"
        ).fetchall()
    return jsonify({"ok": True, "history": [serialize_history_row(r) for r in rows]})


@app.post("/api/reset")
def api_reset():
    try:
        with get_db() as conn:
            conn.execute("DELETE FROM request_history")
            conn.execute("DELETE FROM emergency_requests")
            conn.commit()
    except sqlite3.Error as exc:
        return jsonify({"ok": False, "error": f"Database error: {exc}"}), 500

    ts = now_time_str()
    socketio.emit("demo_reset", {"type": "STATE_RESET", "timestamp": ts})
    return jsonify({"ok": True, "timestamp": ts})


# ==========================================================================
# Socket.IO Real-Time Events
# ==========================================================================

@socketio.on("connect")
def on_connect():
    emit("connection_status", {"ok": True, "backend": "flask-socketio-sqlite", "timestamp": now_time_str()})


@socketio.on("send_emergency_request")
def on_send_emergency_request(data):
    body, status_code = create_request_record(data or {})
    emit("request_ack", {"statusCode": status_code, **body})


@socketio.on("hospital_respond")
def on_hospital_respond(data):
    payload = data or {}
    req_id = str(payload.get("request_id") or payload.get("requestId") or "").strip()
    if not req_id:
        emit("response_ack", {"statusCode": 400, "ok": False, "error": "request_id is required"})
        return
    body, status_code = respond_to_request(req_id, payload)
    emit("response_ack", {"statusCode": status_code, **body})


@socketio.on("update_emergency_location")
def on_update_emergency_location(data):
    payload = data or {}
    req_id = str(payload.get("request_id") or payload.get("requestId") or "").strip()
    if not req_id:
        emit("location_ack", {"statusCode": 400, "ok": False, "error": "request_id is required"})
        return
    body, status_code = update_request_location(req_id, payload)
    emit("location_ack", {"statusCode": status_code, **body})


@socketio.on("ambulance_update")
def on_ambulance_update(data):
    payload = data or {}
    req_id = str(payload.get("request_id") or payload.get("requestId") or "").strip()
    if not req_id:
        emit("ambulance_ack", {"statusCode": 400, "ok": False, "error": "request_id is required"})
        return
    body, status_code = update_ambulance_tracking(req_id, payload)
    emit("ambulance_ack", {"statusCode": status_code, **body})


# Ensure SQLite schema exists on import as well as direct run
init_db()

if __name__ == "__main__":
    port = int(os.environ.get("PORT", "5000"))
    print("Golden Minute 2.0 – Flask + Socket.IO + SQLite backend running:")
    print(f"  Main Control Center:       http://localhost:{port}/index.html")
    print(f"  Hospital ED Console:       http://localhost:{port}/hospital.html")
    print(f"  Vehicle Emergency System:  http://localhost:{port}/vehicle-emergency/index.html")
    print(f"  REST API Health:           http://localhost:{port}/api/health")
    print(f"  SQLite Database:           {DB_PATH}")
    socketio.run(app, host="0.0.0.0", port=port, debug=False, allow_unsafe_werkzeug=True)
