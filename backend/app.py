from flask import Flask, request, jsonify, send_from_directory
from flask_cors import CORS
import pandas as pd
import numpy as np
import joblib
import os
from werkzeug.utils import secure_filename
import traceback

app = Flask(__name__, static_folder='../frontend', static_url_path='')
CORS(app)  # Enable CORS for all routes

# Configuration
UPLOAD_FOLDER = 'uploads'
ALLOWED_EXTENSIONS = {'csv'}
MAX_FILE_SIZE = 10 * 1024 * 1024  # 10MB

app.config['UPLOAD_FOLDER'] = UPLOAD_FOLDER
app.config['MAX_CONTENT_LENGTH'] = MAX_FILE_SIZE

# Create uploads directory if it doesn't exist
os.makedirs(UPLOAD_FOLDER, exist_ok=True)

# Load the trained model and scaler
try:
    model_artifacts = joblib.load('epileptic_seizure_model_acc9768.pkl')
    model = model_artifacts['model']
    scaler = model_artifacts['scaler']
    feature_names = model_artifacts['feature_names']
    print("✅ Model loaded successfully!")
    print(f"📊 Model accuracy: {model_artifacts.get('test_accuracy', 'Unknown')}")
except Exception as e:
    print(f"❌ Error loading model: {e}")
    model = None
    scaler = None
    feature_names = None

def allowed_file(filename):
    return '.' in filename and \
           filename.rsplit('.', 1)[1].lower() in ALLOWED_EXTENSIONS

def validate_eeg_data(df):
    """
    Validate the uploaded EEG data
    """
    # Check if we have at least 178 features
    if len(df.columns) < 178:
        return False, f"Expected 178 features, got {len(df.columns)}"
    
    # Check if all values are numeric
    if not all(df.dtypes.apply(lambda x: np.issubdtype(x, np.number))):
        return False, "All features must be numeric"
    
    # Check for NaN values
    if df.isnull().any().any():
        return False, "Data contains missing values"
    
    return True, "Data validation successful"

# Serve frontend files
@app.route('/')
def serve_index():
    return send_from_directory(app.static_folder, 'index.html')

@app.route('/<path:path>')
def serve_static(path):
    return send_from_directory(app.static_folder, path)

@app.route('/api/health')
def health_check():
    """
    Health check endpoint
    """
    return jsonify({
        "status": "healthy",
        "model_loaded": model is not None,
        "model_accuracy": float(model_artifacts.get('test_accuracy', 0)) if model else 0
    })

@app.route('/api/predict', methods=['POST'])
def predict():
    """
    Endpoint for making predictions on uploaded CSV files
    """
    if model is None:
        return jsonify({
            "error": "Model not loaded. Please check the server configuration."
        }), 500
    
    # Check if file was uploaded
    if 'file' not in request.files:
        return jsonify({"error": "No file uploaded"}), 400
    
    file = request.files['file']
    
    if file.filename == '':
        return jsonify({"error": "No file selected"}), 400
    
    if file and allowed_file(file.filename):
        try:
            # Save the uploaded file
            filename = secure_filename(file.filename)
            filepath = os.path.join(app.config['UPLOAD_FOLDER'], filename)
            file.save(filepath)
            
            # Read the CSV file
            df = pd.read_csv(filepath)
            
            # Validate the data
            is_valid, validation_message = validate_eeg_data(df)
            if not is_valid:
                # Clean up the uploaded file
                if os.path.exists(filepath):
                    os.remove(filepath)
                return jsonify({"error": validation_message}), 400
            
            # Ensure we have exactly 178 features (X1 to X178)
            if len(df.columns) > 178:
                df = df.iloc[:, :178]  # Take first 178 columns
            elif len(df.columns) < 178:
                # Pad with zeros if fewer columns
                padding = pd.DataFrame(np.zeros((len(df), 178 - len(df.columns))))
                df = pd.concat([df, padding], axis=1)
            
            # Rename columns to match expected feature names
            df.columns = [f'X{i+1}' for i in range(178)]
            
            # Scale the features
            X_scaled = scaler.transform(df)
            
            # Make predictions
            predictions = model.predict(X_scaled)
            probabilities = model.predict_proba(X_scaled)
            
            # Calculate overall prediction (majority vote for multiple samples)
            seizure_count = np.sum(predictions == 1)
            total_samples = len(predictions)
            
            if total_samples > 0:
                overall_prediction = 1 if seizure_count > 0 else 0
                seizure_confidence = np.mean(probabilities[:, 1])  # Average probability of seizure
            else:
                overall_prediction = 0
                seizure_confidence = 0.0
            
            # Prepare response
            response = {
                "prediction": int(overall_prediction),
                "confidence": float(seizure_confidence),
                "samples_analyzed": total_samples,
                "seizure_samples": int(seizure_count),
                "normal_samples": int(total_samples - seizure_count),
                "model_version": "1.0",
                "predictions_per_sample": predictions.tolist(),
                "probabilities_per_sample": probabilities[:, 1].tolist()
            }
            
            # Clean up the uploaded file
            if os.path.exists(filepath):
                os.remove(filepath)
            
            return jsonify(response)
            
        except Exception as e:
            # Clean up the uploaded file in case of error
            if 'filepath' in locals() and os.path.exists(filepath):
                os.remove(filepath)
            
            print(f"Error processing file: {e}")
            print(traceback.format_exc())
            return jsonify({
                "error": f"Error processing file: {str(e)}"
            }), 500
    
    else:
        return jsonify({"error": "Invalid file type. Please upload a CSV file."}), 400

if __name__ == '__main__':
    print("🚀 Starting Epileptic Seizure Detection Server...")
    print("📊 Model Information:")
    if model:
        print(f"   - Model loaded: ✅")
        print(f"   - Training accuracy: {model_artifacts.get('test_accuracy', 'Unknown')}")
        print(f"   - Number of features: {len(feature_names) if feature_names else 'Unknown'}")
    else:
        print("   - Model loaded: ❌")
    
    print("\n🌐 Server running on http://localhost:5000")
    print("📖 Available endpoints:")
    print("   - GET  /index.html    - Home page")
    print("   - GET  /upload.html   - Upload page") 
    print("   - GET  /result.html   - Results page")
    app.run(debug=True, host='0.0.0.0', port=5000)