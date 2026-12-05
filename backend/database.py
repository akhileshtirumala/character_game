
import sqlite3
import json
from pathlib import Path
from datetime import datetime, timezone


# Database file location
DB_PATH = Path(__file__).resolve().parent / "data" / "charactr.db"


# Create database and table
def init_db():

    DB_PATH.parent.mkdir(parents=True, exist_ok=True)

    connection = sqlite3.connect(DB_PATH)

    try:
        connection.execute("""
            CREATE TABLE IF NOT EXISTS results (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                answers TEXT NOT NULL,
                scores TEXT NOT NULL,
                dominant_character TEXT NOT NULL,
                created_at TEXT NOT NULL
            )
        """)

        connection.commit()

    finally:
        connection.close()


# Save personality result
def save_result(answers, scores, dominant_character):

    connection = sqlite3.connect(DB_PATH)

    try:
        created_at = datetime.now(timezone.utc).isoformat()

        cursor = connection.execute("""
            INSERT INTO results
            (answers, scores, dominant_character, created_at)
            VALUES (?, ?, ?, ?)
        """, (
            json.dumps(answers),
            json.dumps(scores),
            dominant_character,
            created_at
        ))

        connection.commit()

        return cursor.lastrowid

    finally:
        connection.close()


# Retrieve a saved result
def get_result(result_id):

    connection = sqlite3.connect(DB_PATH)
    connection.row_factory = sqlite3.Row

    try:
        row = connection.execute(
            "SELECT * FROM results WHERE id = ?",
            (result_id,)
        ).fetchone()

    finally:
        connection.close()

    if row is None:
        return None

    return {
        "id": row["id"],
        "result_id": row["id"],
        "answers": json.loads(row["answers"]),
        "scores": json.loads(row["scores"]),
        "dominant_character": row["dominant_character"],
        "created_at": row["created_at"]
    }
