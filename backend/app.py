
from flask import Flask, request, jsonify, send_from_directory
from flask_cors import CORS
import pandas as pd
import numpy as np
import joblib
import traceback
from pathlib import Path

# --------------------------------------------------
# PATH CONFIGURATION
# --------------------------------------------------

BASE_DIR = Path(__file__).resolve().parent
FRONTEND_DIR = BASE_DIR.parent / "frontend"

MODEL_PATH = BASE_DIR / "epileptic_seizure_model_acc9768.pkl"

# --------------------------------------------------
# FLASK CONFIGURATION
# --------------------------------------------------

app = Flask(
    __name__,
    static_folder=str(FRONTEND_DIR),
    static_url_path=""
)

CORS(
    app,
    resources={
        r"/api/*": {
            "origins": [
                "https://epilepticseizuredetectionsystem-fro.vercel.app"
            ]
        }
    }
)

ALLOWED_EXTENSIONS = {"csv"}
MAX_FILE_SIZE = 10 * 1024 * 1024  # 10 MB

app.config["MAX_CONTENT_LENGTH"] = MAX_FILE_SIZE

# --------------------------------------------------
# MODEL LOADING
# --------------------------------------------------

model_artifacts = {}
model = None
scaler = None
feature_names = None

try:
    print(f"Loading model from: {MODEL_PATH}")

    if not MODEL_PATH.exists():
        raise FileNotFoundError(
            f"Model file not found: {MODEL_PATH}"
        )

    # Only load model files from a trusted source.
    model_artifacts = joblib.load(MODEL_PATH)

    model = model_artifacts["model"]
    scaler = model_artifacts["scaler"]
    feature_names = model_artifacts.get("feature_names")

    print("Model loaded successfully!")

    print(
        "Model accuracy:",
        model_artifacts.get("test_accuracy", "Unknown")
    )

except Exception as e:
    print(f"ERROR loading model: {e}")
    traceback.print_exc()

    # Keep the application running even if model loading fails.
    model_artifacts = {}
    model = None
    scaler = None
    feature_names = None


# --------------------------------------------------
# HELPER FUNCTIONS
# --------------------------------------------------

def allowed_file(filename):
    """Check whether the uploaded file is a CSV."""

    return (
        "." in filename
        and filename.rsplit(".", 1)[1].lower() in ALLOWED_EXTENSIONS
    )


def validate_eeg_data(df):
    """Validate the uploaded EEG CSV data."""

    if df.empty:
        return False, "The uploaded CSV file is empty."

    if len(df.columns) < 178:
        return (
            False,
            f"Expected at least 178 features, got {len(df.columns)}"
        )

    # Check that all columns contain numeric data.
    if not all(
        pd.api.types.is_numeric_dtype(dtype)
        for dtype in df.dtypes
    ):
        return False, "All features must contain numeric values."

    # Check for missing values.
    if df.isnull().any().any():
        return False, "Data contains missing values."

    # Check for infinite values.
    values = df.to_numpy(dtype=float)

    if not np.isfinite(values).all():
        return False, "Data contains invalid or infinite values."

    return True, "Data validation successful."


def get_model_accuracy():
    """Return model accuracy in a JSON-compatible format."""

    accuracy = model_artifacts.get("test_accuracy")

    if accuracy is None:
        return None

    try:
        return float(accuracy)
    except (TypeError, ValueError):
        return None


# --------------------------------------------------
# FRONTEND ROUTES
# --------------------------------------------------

@app.route("/")
def serve_index():
    """Serve the frontend home page."""

    return send_from_directory(
        app.static_folder,
        "index.html"
    )


@app.route("/<path:path>")
def serve_static(path):
    """Serve frontend static files."""

    return send_from_directory(
        app.static_folder,
        path
    )


# --------------------------------------------------
# HEALTH CHECK API
# --------------------------------------------------

@app.route("/api/health", methods=["GET"])
def health_check():
    """Check whether the backend and ML model are available."""

    model_loaded = model is not None and scaler is not None

    return jsonify({
        "status": "healthy" if model_loaded else "degraded",
        "model_loaded": model_loaded,
        "model_accuracy": get_model_accuracy()
    }), 200


# --------------------------------------------------
# EEG PREDICTION API
# --------------------------------------------------

@app.route("/api/predict", methods=["POST"])
def predict():
    """Make predictions using an uploaded EEG CSV file."""

    # Check whether the model loaded successfully.
    if model is None or scaler is None:
        return jsonify({
            "error": (
                "Model not loaded. Please check the server logs "
                "and model configuration."
            )
        }), 500

    # Check whether a file was uploaded.
    if "file" not in request.files:
        return jsonify({
            "error": "No file uploaded."
        }), 400

    file = request.files["file"]

    if file.filename == "":
        return jsonify({
            "error": "No file selected."
        }), 400

    if not allowed_file(file.filename):
        return jsonify({
            "error": "Invalid file type. Please upload a CSV file."
        }), 400

    try:
        # Read CSV directly without permanently saving the upload.
        df = pd.read_csv(file.stream)

        # Validate uploaded data.
        is_valid, validation_message = validate_eeg_data(df)

        if not is_valid:
            return jsonify({
                "error": validation_message
            }), 400

        # Keep exactly 178 feature columns.
        if len(df.columns) > 178:
            df = df.iloc[:, :178]

        # Rename columns to match the model's expected features.
        df.columns = [
            f"X{i + 1}" for i in range(178)
        ]

        # Scale the input data.
        X_scaled = scaler.transform(df)

        # Generate predictions.
        predictions = model.predict(X_scaled)

        # Generate prediction probabilities.
        if not hasattr(model, "predict_proba"):
            return jsonify({
                "error": "The loaded model does not support predict_proba."
            }), 500

        probabilities = model.predict_proba(X_scaled)

        # Find the probability column corresponding to class 1.
        classes = getattr(model, "classes_", None)

        if classes is not None:
            matching_classes = np.where(np.asarray(classes) == 1)[0]

            if len(matching_classes) == 0:
                return jsonify({
                    "error": "The model does not contain seizure class 1."
                }), 500

            seizure_class_index = int(matching_classes[0])
        else:
            seizure_class_index = 1

        if probabilities.ndim != 2 or (
            seizure_class_index >= probabilities.shape[1]
        ):
            return jsonify({
                "error": "Unexpected prediction probability format."
            }), 500

        # Calculate prediction statistics.
        seizure_probabilities = probabilities[
            :, seizure_class_index
        ]

        seizure_count = int(np.sum(predictions == 1))
        total_samples = len(predictions)

        # Preserve the original project logic:
        # Any sample predicted as class 1 makes the overall
        # prediction class 1.
        if total_samples > 0:
            overall_prediction = (
                1 if seizure_count > 0 else 0
            )

            seizure_confidence = float(
                np.mean(seizure_probabilities)
            )
        else:
            overall_prediction = 0
            seizure_confidence = 0.0

        normal_count = total_samples - seizure_count

        # Prepare API response.
        response = {
            "prediction": int(overall_prediction),
            "confidence": seizure_confidence,
            "samples_analyzed": int(total_samples),
            "seizure_samples": seizure_count,
            "normal_samples": int(normal_count),
            "model_version": "1.0",
            "predictions_per_sample": [
                int(value) for value in predictions
            ],
            "probabilities_per_sample": [
                float(value) for value in seizure_probabilities
            ]
        }

        return jsonify(response), 200

    except Exception as e:
        print(f"Error processing uploaded file: {e}")
        traceback.print_exc()

        return jsonify({
            "error": f"Error processing file: {str(e)}"
        }), 500


# --------------------------------------------------
# APPLICATION STARTUP
# --------------------------------------------------

if __name__ == "__main__":

    print("\nStarting Epileptic Seizure Detection Server...")

    print("\nModel Information:")

    if model is not None and scaler is not None:
        print("Model loaded: YES")
        print(
            "Training accuracy:",
            model_artifacts.get("test_accuracy", "Unknown")
        )

        print(
            "Number of features:",
            len(feature_names) if feature_names is not None else "Unknown"
        )

    else:
        print("Model loaded: NO")
        print("Check the model file and installed dependencies.")

    print("\nAvailable endpoints:")
    print("GET  /")
    print("GET  /api/health")
    print("POST /api/predict")

    # Debug mode is disabled for deployment.
    app.run(
        debug=False,
        host="0.0.0.0",
        port=5000
    )
