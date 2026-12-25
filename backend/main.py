"""
AI Nexus — FastAPI Backend
==========================
Color Theme : #D3E7FF page bg, #1B1B1B font
Backend     : Python + FastAPI
Database    : MySQL
ML Library  : scikit-learn

Run:
    pip install -r requirements.txt
    uvicorn main:app --reload --host 0.0.0.0 --port 8000

API docs available at:
    http://localhost:8000/docs
"""

import os, shutil
from datetime import datetime
from typing import Optional

from dotenv import load_dotenv
load_dotenv()

import mysql.connector
import pandas as pd
from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from pydantic import BaseModel

# ── scikit-learn ────────────────────────────────────────────────
from sklearn.datasets import load_iris, make_regression
from sklearn.model_selection import train_test_split
from sklearn.tree import DecisionTreeClassifier
from sklearn.neighbors import KNeighborsClassifier
from sklearn.linear_model import LinearRegression
from sklearn.metrics import accuracy_score, r2_score

# ────────────────────────────────────────────────────────────────
# APP SETUP
# ────────────────────────────────────────────────────────────────
app = FastAPI(
    title="AI Nexus API",
    version="1.0.0",
    description="ML Dataset Management & Experiment Tracking Platform",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

UPLOAD_DIR = "uploads"
os.makedirs(UPLOAD_DIR, exist_ok=True)

# ────────────────────────────────────────────────────────────────
# DATABASE CONFIG  — update credentials here or via env vars
# ────────────────────────────────────────────────────────────────
DB_CONFIG = {
    "host":     os.getenv("DB_HOST",     "localhost"),
    "port":     int(os.getenv("DB_PORT", "3306")),
    "user":     os.getenv("DB_USER",     "root"),
    "password": os.getenv("DB_PASSWORD", "password"),
    "database": os.getenv("DB_NAME",     "ai_nexus"),
    "autocommit": True,
}


def get_db():
    """Return a fresh MySQL connection."""
    return mysql.connector.connect(**DB_CONFIG)


# ────────────────────────────────────────────────────────────────
# PYDANTIC SCHEMAS
# ────────────────────────────────────────────────────────────────
class InsightRequest(BaseModel):
    description: str

class TrainRequest(BaseModel):
    model: str
    dataset: Optional[str] = "iris"


# ────────────────────────────────────────────────────────────────
# HEALTH CHECK
# ────────────────────────────────────────────────────────────────
@app.get("/", tags=["Health"])
def root():
    return {"status": "ok", "message": "AI Nexus API is running"}


@app.get("/health", tags=["Health"])
def health():
    try:
        conn = get_db()
        conn.close()
        return {"status": "ok", "database": "connected"}
    except Exception as e:
        raise HTTPException(status_code=503, detail=f"DB connection failed: {e}")


# ────────────────────────────────────────────────────────────────
# 1. POST /add  — Add a new dataset
# ────────────────────────────────────────────────────────────────
@app.post("/add", tags=["Datasets"])
async def add_dataset(
    title:       str = Form(...),
    description: str = Form(""),
    type:        str = Form("numeric"),
    size:        str = Form(""),
    file: Optional[UploadFile] = File(None),
):
    """Accept form data + optional CSV file and store dataset metadata."""
    file_path = None

    # Save uploaded CSV
    if file and file.filename:
        safe_name = f"{title.replace(' ', '_')}_{file.filename}"
        file_path = os.path.join(UPLOAD_DIR, safe_name)
        with open(file_path, "wb") as f:
            shutil.copyfileobj(file.file, f)

    try:
        conn = get_db()
        cur  = conn.cursor()
        cur.execute(
            """INSERT INTO datasets
               (title, description, type, size, file)
               VALUES (%s, %s, %s, %s, %s)""",
            (title, description, type, size, file_path),
        )
        conn.close()
        return {"message": "Dataset added", "title": title}

    except mysql.connector.IntegrityError:
        raise HTTPException(status_code=400, detail="A dataset with this title already exists")
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


# ────────────────────────────────────────────────────────────────
# 2. GET /data  — List all datasets
# ────────────────────────────────────────────────────────────────
@app.get("/data", tags=["Datasets"])
def get_datasets():
    """Return all datasets ordered by newest first."""
    try:
        conn = get_db()
        cur  = conn.cursor(dictionary=True)
        cur.execute("SELECT * FROM datasets ORDER BY id DESC")
        rows = cur.fetchall()
        conn.close()
        # Stringify datetime for JSON
        for row in rows:
            for k, v in row.items():
                if isinstance(v, datetime):
                    row[k] = v.isoformat()
        return rows
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


# ────────────────────────────────────────────────────────────────
# 3. POST /ai  — AI Insight from description
# ────────────────────────────────────────────────────────────────
@app.post("/ai", tags=["AI"])
def ai_insight(req: InsightRequest):
    """
    Return dataset-type insight and recommended ML pipeline tags
    based on keyword analysis of the description.
    """
    desc = req.description.lower()

    if any(w in desc for w in ["image", "photo", "picture", "vision", "pixel", "cnn", "camera"]):
        insight = (
            "Computer vision dataset detected. Recommended pipeline: image preprocessing "
            "(resize to 224×224, normalize to [0,1]), CNN architecture (ResNet50 or EfficientNet-B0), "
            "data augmentation (flips, rotations, colour jitter), and transfer learning for small datasets."
        )
        tags = ["Computer Vision", "CNN", "Transfer Learning", "Augmentation", "Normalization"]

    elif any(w in desc for w in ["text", "nlp", "sentence", "language", "tweet", "review", "sentiment", "document"]):
        insight = (
            "NLP dataset detected. Steps: tokenization, stop-word removal, lemmatization, embeddings. "
            "Use BERT or RoBERTa for high accuracy; TF-IDF + Logistic Regression as a fast baseline. "
            "Watch for class imbalance — apply SMOTE or class-weight adjustments."
        )
        tags = ["NLP", "BERT", "Tokenization", "TF-IDF", "Sentiment Analysis"]

    elif any(w in desc for w in ["time", "series", "temporal", "forecast", "stock", "price", "sequence", "signal"]):
        insight = (
            "Time-series dataset detected. Use lag features, rolling statistics, and seasonal decomposition. "
            "LSTM/GRU for deep sequential models; Prophet or ARIMA for univariate forecasting. "
            "Always use time-aware train/test splits to prevent data leakage."
        )
        tags = ["Time Series", "LSTM", "Prophet", "ARIMA", "Feature Engineering"]

    elif any(w in desc for w in ["numeric", "tabular", "structured", "csv", "regression", "classification", "feature", "churn"]):
        insight = (
            "Structured/tabular dataset. Perform EDA first, handle missing values, and scale features "
            "(StandardScaler or MinMaxScaler). Ensemble methods (XGBoost, Random Forest) work well. "
            "Use k-fold cross-validation and SHAP for feature importance."
        )
        tags = ["Structured ML", "XGBoost", "Feature Engineering", "Cross-Validation", "SHAP"]

    else:
        insight = (
            "General dataset. Start with exploratory data analysis: check distributions, correlations, "
            "and missing values. Apply feature selection (mutual information, PCA) before training. "
            "Try multiple baseline classifiers before scaling up to complex models."
        )
        tags = ["EDA", "Feature Selection", "PCA", "Baseline Models", "Cross-Validation"]

    return {"insight": insight, "tags": tags}


# ────────────────────────────────────────────────────────────────
# 4. POST /train  — Train an ML model
# ────────────────────────────────────────────────────────────────
@app.post("/train", tags=["Training"])
def train_model(req: TrainRequest):
    """
    Train a model on the iris dataset (classifiers) or synthetic data
    (LinearRegression), store the result in experiments, return accuracy.
    """
    model_name   = req.model
    dataset_name = req.dataset or "iris"

    try:
        if model_name == "LinearRegression":
            X, y = make_regression(n_samples=300, n_features=4, noise=0.5, random_state=42)
            X_train, X_test, y_train, y_test = train_test_split(X, y, test_size=0.2, random_state=42)
            model = LinearRegression()
            model.fit(X_train, y_train)
            y_pred   = model.predict(X_test)
            accuracy = float(max(0.0, r2_score(y_test, y_pred)))

        elif model_name == "DecisionTreeClassifier":
            iris = load_iris()
            X, y = iris.data, iris.target
            X_train, X_test, y_train, y_test = train_test_split(X, y, test_size=0.2, random_state=42)
            model = DecisionTreeClassifier(max_depth=5, random_state=42)
            model.fit(X_train, y_train)
            accuracy = float(accuracy_score(y_test, model.predict(X_test)))

        elif model_name == "KNeighborsClassifier":
            iris = load_iris()
            X, y = iris.data, iris.target
            X_train, X_test, y_train, y_test = train_test_split(X, y, test_size=0.2, random_state=42)
            model = KNeighborsClassifier(n_neighbors=5)
            model.fit(X_train, y_train)
            accuracy = float(accuracy_score(y_test, model.predict(X_test)))

        else:
            raise HTTPException(status_code=400, detail=f"Unknown model: {model_name}")

        # Store experiment in DB
        conn = get_db()
        cur  = conn.cursor()
        cur.execute(
            "INSERT INTO experiments (dataset, model, accuracy) VALUES (%s, %s, %s)",
            (dataset_name, model_name, round(accuracy, 6)),
        )
        conn.close()

        return {
            "model":    model_name,
            "dataset":  dataset_name,
            "accuracy": round(accuracy, 4),
        }

    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


# ────────────────────────────────────────────────────────────────
# 5. GET /experiments  — All experiment records
# ────────────────────────────────────────────────────────────────
@app.get("/experiments", tags=["Training"])
def get_experiments():
    """Return all experiments ordered by newest first."""
    try:
        conn = get_db()
        cur  = conn.cursor(dictionary=True)
        cur.execute("SELECT * FROM experiments ORDER BY id DESC")
        rows = cur.fetchall()
        conn.close()
        for row in rows:
            if isinstance(row.get("created_at"), datetime):
                row["created_at"] = row["created_at"].isoformat()
        return rows
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


# ────────────────────────────────────────────────────────────────
# 6. GET /preview/{title}  — Preview first 5 rows of CSV
# ────────────────────────────────────────────────────────────────
@app.get("/preview/{title}", tags=["Datasets"])
def preview_dataset(title: str):
    """Read the CSV file associated with a dataset and return first 5 rows."""
    try:
        conn = get_db()
        cur  = conn.cursor(dictionary=True)
        cur.execute("SELECT file FROM datasets WHERE title = %s", (title,))
        row = cur.fetchone()
        conn.close()

        if not row or not row.get("file"):
            raise HTTPException(status_code=404, detail="No file associated with this dataset")

        path = row["file"]
        if not os.path.exists(path):
            raise HTTPException(status_code=404, detail="CSV file not found on disk")

        df = pd.read_csv(path, nrows=5)
        return {
            "columns": list(df.columns),
            "rows":    df.fillna("").to_dict(orient="records"),
        }
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


# ────────────────────────────────────────────────────────────────
# 7. GET /download/{title}  — Download CSV file
# ────────────────────────────────────────────────────────────────
@app.get("/download/{title}", tags=["Datasets"])
def download_dataset(title: str):
    """Stream the CSV file for download."""
    try:
        conn = get_db()
        cur  = conn.cursor(dictionary=True)
        cur.execute("SELECT file FROM datasets WHERE title = %s", (title,))
        row = cur.fetchone()
        conn.close()

        if not row or not row.get("file"):
            raise HTTPException(status_code=404, detail="No file for this dataset")

        path = row["file"]
        if not os.path.exists(path):
            raise HTTPException(status_code=404, detail="File not found on disk")

        return FileResponse(
            path,
            media_type="text/csv",
            filename=os.path.basename(path),
        )
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


# ────────────────────────────────────────────────────────────────
# 8. DELETE /delete/{title}  — Delete dataset + experiments
# ────────────────────────────────────────────────────────────────
@app.delete("/delete/{title}", tags=["Datasets"])
def delete_dataset(title: str):
    """Delete a dataset record, its related experiments, and the CSV file."""
    try:
        conn = get_db()
        cur  = conn.cursor(dictionary=True)

        cur.execute("SELECT file FROM datasets WHERE title = %s", (title,))
        row = cur.fetchone()
        if not row:
            conn.close()
            raise HTTPException(status_code=404, detail="Dataset not found")

        # Cascade delete experiments
        cur.execute("DELETE FROM experiments WHERE dataset = %s", (title,))
        # Delete dataset record
        cur.execute("DELETE FROM datasets WHERE title = %s", (title,))
        conn.close()

        # Remove file from disk
        if row.get("file") and os.path.exists(row["file"]):
            os.remove(row["file"])

        return {"message": f"Dataset '{title}' and related experiments deleted"}

    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))
