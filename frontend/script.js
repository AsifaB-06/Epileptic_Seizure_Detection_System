// Navigation functions
function navigateToUpload() {
    window.location.href = 'upload.html';
}

function navigateToHome() {
    window.location.href = 'index.html';
}

function analyzeAnother() {
    window.location.href = 'upload.html';
}

// File upload handling
document.addEventListener('DOMContentLoaded', function() {
    const fileInput = document.getElementById('csvFile');
    const fileName = document.getElementById('fileName');
    const uploadForm = document.getElementById('uploadForm');
    const submitBtn = document.getElementById('submitBtn');
    const submitText = document.getElementById('submitText');
    const loadingSpinner = document.getElementById('loadingSpinner');
    const errorMessage = document.getElementById('errorMessage');

    if (fileInput && fileName) {
        fileInput.addEventListener('change', function() {
            if (this.files.length > 0) {
                fileName.textContent = this.files[0].name;
            } else {
                fileName.textContent = 'No file chosen';
            }
        });
    }

    if (uploadForm) {
        uploadForm.addEventListener('submit', function(e) {
            e.preventDefault();
            
            const file = fileInput.files[0];
            if (!file) {
                showError('Please select a CSV file');
                return;
            }

            if (!file.name.toLowerCase().endsWith('.csv')) {
                showError('Please select a CSV file');
                return;
            }

            // Show loading state
            submitBtn.disabled = true;
            submitText.textContent = 'Analyzing...';
            loadingSpinner.style.display = 'inline-block';
            hideError();

            // Upload file to backend
            uploadFile(file);
        });
    }

    // Check if we're on results page and need to process results
    if (window.location.pathname.includes('result.html')) {
        processResults();
    }
});

function uploadFile(file) {
    const formData = new FormData();
    formData.append('file', file);

    fetch('/api/predict', {
        method: 'POST',
        body: formData,
        headers: {
            'Accept': 'application/json'
        }
    })
    .then(response => {
        // Always read text first to handle both JSON and HTML responses
        return response.text().then(text => {
            return { status: response.status, ok: response.ok, text: text };
        });
    })
    .then(({ status, ok, text }) => {
        try {
            const data = JSON.parse(text);
            if (!ok) {
                throw new Error(data.error || `Server error (${status})`);
            }
            return data;
        } catch (e) {
            if (ok) {
                throw new Error('Invalid response format from server');
            } else {
                throw new Error(`Server error (${status}): ${text.substring(0, 100)}`);
            }
        }
    })
    .then(data => {
        // Store results and navigate to results page
        localStorage.setItem('predictionResults', JSON.stringify(data));
        window.location.href = 'result.html';
    })
    .catch(error => {
        console.error('Error:', error);
        showError('Error uploading file: ' + error.message);
        resetUploadButton();
    });
}

function processResults() {
    const resultsContainer = document.getElementById('resultsContainer');
    const downloadBtn = document.getElementById('downloadBtn');
    
    const results = JSON.parse(localStorage.getItem('predictionResults'));
    
    if (!results) {
        resultsContainer.innerHTML = `
            <div class="error-message">
                No results found. Please upload a file first.
            </div>
        `;
        return;
    }

    // Display results
    displayResults(results);
    downloadBtn.style.display = 'inline-block';
}

function displayResults(results) {
    const resultsContainer = document.getElementById('resultsContainer');
    const isSeizure = results.prediction === 1;
    const confidence = (results.confidence * 100).toFixed(1);
    
    const resultClass = isSeizure ? 'seizure-detected' : 'no-seizure';
    const resultText = isSeizure ? 'SEIZURE DETECTED' : 'NO SEIZURE DETECTED';
    const resultIcon = isSeizure ? '⚠' : '✅';
    const recommendation = isSeizure 
        ? 'Immediate medical attention recommended. Please consult a healthcare professional.'
        : 'No seizure activity detected in the analyzed EEG data.';

    resultsContainer.innerHTML = `
        <div class="result-card prediction-result ${resultClass}">
            <div style="font-size: 4em; margin-bottom: 20px;">${resultIcon}</div>
            <h2 style="font-size: 2.5em; margin-bottom: 10px;">${resultText}</h2>
            <p style="font-size: 1.2em; opacity: 0.9;">${recommendation}</p>
        </div>

        <div class="result-card">
            <h3>Confidence Level</h3>
            <div class="confidence-meter">
                <div class="confidence-fill" style="width: ${confidence}%"></div>
            </div>
            <div class="confidence-labels">
                <span>0%</span>
                <span>50%</span>
                <span>100%</span>
            </div>
            <p style="text-align: center; font-size: 1.5em; font-weight: bold; margin-top: 10px;">
                ${confidence}% Confidence
            </p>
        </div>

        <div class="result-card">
            <h3>Analysis Details</h3>
            <div class="details-grid">
                <div class="detail-item">
                    <div class="detail-label">Prediction</div>
                    <div class="detail-value">${isSeizure ? 'Seizure' : 'Normal'}</div>
                </div>
                <div class="detail-item">
                    <div class="detail-label">Confidence</div>
                    <div class="detail-value">${confidence}%</div>
                </div>
                <div class="detail-item">
                    <div class="detail-label">Samples Analyzed</div>
                    <div class="detail-value">${results.samples_analyzed || 1}</div>
                </div>
                <div class="detail-item">
                    <div class="detail-label">Model Version</div>
                    <div class="detail-value">${results.model_version || '1.0'}</div>
                </div>
            </div>
        </div>

        ${isSeizure ? `
        <div class="result-card" style="border-left: 5px solid #e74c3c;">
            <h3>⚠ Important Notice</h3>
            <p>This system is for research and screening purposes only. The detection of potential seizure activity should be confirmed by qualified medical professionals through comprehensive clinical evaluation.</p>
            <ul style="margin-top: 15px; margin-left: 20px;">
                <li>Consult a neurologist for proper diagnosis</li>
                <li>Do not make treatment decisions based solely on this result</li>
                <li>In case of emergency, seek immediate medical attention</li>
            </ul>
        </div>
        ` : ''}
    `;
}

function downloadReport() {
    const results = JSON.parse(localStorage.getItem('predictionResults'));
    if (!results) return;

    const isSeizure = results.prediction === 1;
    const confidence = (results.confidence * 100).toFixed(1);
    
    const report = `
EPILEPTIC SEIZURE DETECTION REPORT
=================================

Result: ${isSeizure ? 'SEIZURE DETECTED' : 'NO SEIZURE DETECTED'}
Confidence Level: ${confidence}%
Date: ${new Date().toLocaleString()}
Samples Analyzed: ${results.samples_analyzed || 1}

${isSeizure ? 
`IMPORTANT: This result indicates potential seizure activity. 
Please consult with a healthcare professional for proper diagnosis and treatment.` 
: 'No seizure activity was detected in the analyzed EEG data.'}

---
This report is generated by the Epileptic Seizure Detection System.
For research and screening purposes only.
    `;

    const blob = new Blob([report], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `seizure_report_${new Date().toISOString().split('T')[0]}.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
}

function showError(message) {
    const errorMessage = document.getElementById('errorMessage');
    if (errorMessage) {
        errorMessage.textContent = message;
        errorMessage.style.display = 'block';
    }
}

function hideError() {
    const errorMessage = document.getElementById('errorMessage');
    if (errorMessage) {
        errorMessage.style.display = 'none';
    }
}

function resetUploadButton() {
    const submitBtn = document.getElementById('submitBtn');
    const submitText = document.getElementById('submitText');
    const loadingSpinner = document.getElementById('loadingSpinner');
    
    if (submitBtn && submitText && loadingSpinner) {
        submitBtn.disabled = false;
        submitText.textContent = 'Analyze EEG Data';
        loadingSpinner.style.display = 'none';
    }
}

function downloadSample() {
    // Create sample CSV content
    const sampleCSV = `X1,X2,X3,X4,X5,X6,X7,X8,X9,X10,X11,X12,X13,X14,X15,X16,X17,X18,X19,X20,X21,X22,X23,X24,X25,X26,X27,X28,X29,X30,X31,X32,X33,X34,X35,X36,X37,X38,X39,X40,X41,X42,X43,X44,X45,X46,X47,X48,X49,X50,X51,X52,X53,X54,X55,X56,X57,X58,X59,X60,X61,X62,X63,X64,X65,X66,X67,X68,X69,X70,X71,X72,X73,X74,X75,X76,X77,X78,X79,X80,X81,X82,X83,X84,X85,X86,X87,X88,X89,X90,X91,X92,X93,X94,X95,X96,X97,X98,X99,X100,X101,X102,X103,X104,X105,X106,X107,X108,X109,X110,X111,X112,X113,X114,X115,X116,X117,X118,X119,X120,X121,X122,X123,X124,X125,X126,X127,X128,X129,X130,X131,X132,X133,X134,X135,X136,X137,X138,X139,X140,X141,X142,X143,X144,X145,X146,X147,X148,X149,X150,X151,X152,X153,X154,X155,X156,X157,X158,X159,X160,X161,X162,X163,X164,X165,X166,X167,X168,X169,X170,X171,X172,X173,X174,X175,X176,X177,X178
135,190,229,223,192,125,55,-9,-33,-38,-10,35,64,113,152,164,127,50,-47,-121,-138,-125,-101,-50,11,39,24,48,64,46,13,-19,-61,-96,-130,-132,-116,-115,-71,-14,25,19,6,9,21,13,-37,-58,-33,5,47,80,101,88,73,69,41,-13,-31,-61,-80,-77,-66,-43,5,87,129,121,88,12,-76,-150,-207,-186,-165,-148,-103,-33,40,94,75,8,-81,-155,-227,-262,-233,-218,-187,-126,-65,-12,27,61,49,9,-46,-124,-210,-281,-265,-181,-89,-4,53,53,38,43,31,34,9,-7,-34,-70,-84,-101,-70,-11,42,62,66,74,64,59,56,36,-11,-30,-43,-23,8,42,77,103,135,121,79,59,43,54,90,111,107,64,32,18,-25,-69,-65,-44,-33,-57,-88,-114,-130,-114,-83,-53,-79,-72,-85,-109,-98,-72,-65,-63,-11,10,8,-17,-15,-31,-77,-103,-127,-116,-83,-51,4
386,382,356,331,320,315,307,272,244,232,237,258,212,2,-267,-605,-850,-1001,-1109,-1090,-967,-746,-464,-152,118,318,427,473,485,447,397,339,312,314,326,335,332,324,310,312,309,309,303,297,295,295,293,286,279,283,301,308,285,252,215,194,169,111,-74,-388,-679,-892,-949,-972,-1001,-1006,-949,-847,-668,-432,-153,72,226,326,392,461,495,513,511,496,479,453,440,427,414,399,385,385,404,432,444,437,418,392,373,363,365,372,385,388,383,371,360,353,334,303,252,200,153,151,143,48,-206,-548,-859,-1067,-1069,-957,-780,-597,-460,-357,-276,-224,-210,-350,-930,-1413,-1716,-1360,-662,-96,243,323,241,29,-167,-228,-136,27,146,229,269,297,307,303,305,306,307,280,231,159,85,51,43,62,63,63,69,89,123,136,127,102,95,105,131,163,168,164,150,146,152,157,156,154,143,129,1`;

    // Create and trigger download
    const blob = new Blob([sampleCSV], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'sample_eeg_data.csv';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    
    alert('Sample CSV file downloaded! You can use this as a template for your EEG data.');
}
// Chart instance variable
let confidenceChart = null;

function createConfidenceGraph(confidence, isSeizure) {
    const ctx = document.getElementById('confidenceChart').getContext('2d');
    
    // Destroy previous chart if exists
    if (confidenceChart) {
        confidenceChart.destroy();
    }
    
    const confidencePercentage = confidence * 100;
    const normalConfidence = 100 - confidencePercentage;
    
    // Colors based on prediction
    const seizureColor = isSeizure ? 
        'rgba(231, 76, 60, 0.8)' : 'rgba(231, 76, 60, 0.3)';
    const normalColor = !isSeizure ? 
        'rgba(46, 204, 113, 0.8)' : 'rgba(46, 204, 113, 0.3)';
    
    confidenceChart = new Chart(ctx, {
        type: 'doughnut',
        data: {
            labels: ['Seizure Confidence', 'Normal Confidence'],
            datasets: [{
                data: [confidencePercentage, normalConfidence],
                backgroundColor: [seizureColor, normalColor],
                borderColor: ['rgba(255, 255, 255, 0.8)', 'rgba(255, 255, 255, 0.8)'],
                borderWidth: 2,
                hoverOffset: 15
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: {
                    position: 'bottom',
                    labels: {
                        padding: 20,
                        usePointStyle: true,
                        pointStyle: 'circle',
                        font: {
                            size: 14,
                            weight: 'bold'
                        }
                    }
                },
                tooltip: {
                    callbacks: {
                        label: function(context) {
                            return `${context.label}: ${context.raw.toFixed(1)}%`;
                        }
                    }
                },
                title: {
                    display: true,
                    text: 'Confidence Distribution',
                    font: {
                        size: 18,
                        weight: 'bold'
                    },
                    padding: 20
                }
            },
            cutout: '60%',
            animation: {
                animateScale: true,
                animateRotate: true,
                duration: 2000,
                easing: 'easeOutQuart'
            }
        }
    });
}

function createConfidenceMeter(confidence, isSeizure) {
    const ctx = document.getElementById('confidenceMeter').getContext('2d');
    
    const confidencePercentage = confidence * 100;
    
    // Gradient based on confidence level
    let gradient;
    if (confidencePercentage < 30) {
        gradient = ctx.createLinearGradient(0, 0, 400, 0);
        gradient.addColorStop(0, '#2ecc71');
        gradient.addColorStop(1, '#f1c40f');
    } else if (confidencePercentage < 70) {
        gradient = ctx.createLinearGradient(0, 0, 400, 0);
        gradient.addColorStop(0, '#f1c40f');
        gradient.addColorStop(1, '#e67e22');
    } else {
        gradient = ctx.createLinearGradient(0, 0, 400, 0);
        gradient.addColorStop(0, '#e67e22');
        gradient.addColorStop(1, '#e74c3c');
    }
    
    new Chart(ctx, {
        type: 'bar',
        data: {
            labels: ['Confidence Level'],
            datasets: [{
                label: 'Confidence',
                data: [confidencePercentage],
                backgroundColor: gradient,
                borderColor: isSeizure ? '#c0392b' : '#27ae60',
                borderWidth: 2,
                borderRadius: 10,
                borderSkipped: false,
            }]
        },
        options: {
            indexAxis: 'y',
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: {
                    display: false
                },
                tooltip: {
                    callbacks: {
                        label: function(context) {
                            return `Confidence: ${context.raw.toFixed(1)}%`;
                        }
                    }
                },
                title: {
                    display: true,
                    text: 'Confidence Meter',
                    font: {
                        size: 16,
                        weight: 'bold'
                    },
                    padding: 15
                }
            },
            scales: {
                x: {
                    beginAtZero: true,
                    max: 100,
                    grid: {
                        color: 'rgba(255, 255, 255, 0.1)'
                    },
                    ticks: {
                        color: '#7f8c8d',
                        font: {
                            size: 12,
                            weight: 'bold'
                        },
                        callback: function(value) {
                            return value + '%';
                        }
                    },
                    title: {
                        display: true,
                        text: 'Confidence Percentage',
                        color: '#7f8c8d',
                        font: {
                            size: 12,
                            weight: 'bold'
                        }
                    }
                },
                y: {
                    grid: {
                        display: false
                    },
                    ticks: {
                        color: '#7f8c8d',
                        font: {
                            size: 12,
                            weight: 'bold'
                        }
                    }
                }
            },
            animation: {
                duration: 2000,
                easing: 'easeOutQuart'
            }
        }
    });
}

function createTrendChart(probabilities, isSeizure) {
    const ctx = document.getElementById('trendChart').getContext('2d');
    
    const dataPoints = probabilities.map((prob, index) => ({
        x: index + 1,
        y: prob * 100
    }));
    
    // Colors based on overall prediction
    const lineColor = isSeizure ? 'rgba(231, 76, 60, 0.8)' : 'rgba(46, 204, 113, 0.8)';
    const fillColor = isSeizure ? 'rgba(231, 76, 60, 0.1)' : 'rgba(46, 204, 113, 0.1)';
    
    new Chart(ctx, {
        type: 'line',
        data: {
            datasets: [{
                label: 'Seizure Probability Trend',
                data: dataPoints,
                borderColor: lineColor,
                backgroundColor: fillColor,
                borderWidth: 3,
                fill: true,
                tension: 0.4,
                pointBackgroundColor: lineColor,
                pointBorderColor: '#ffffff',
                pointBorderWidth: 2,
                pointRadius: 4,
                pointHoverRadius: 6
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: {
                    position: 'top',
                    labels: {
                        font: {
                            size: 12,
                            weight: 'bold'
                        }
                    }
                },
                tooltip: {
                    callbacks: {
                        label: function(context) {
                            return `Sample ${context.parsed.x}: ${context.parsed.y.toFixed(1)}%`;
                        }
                    }
                },
                title: {
                    display: true,
                    text: 'Probability Trend Across Samples',
                    font: {
                        size: 16,
                        weight: 'bold'
                    },
                    padding: 15
                }
            },
            scales: {
                x: {
                    type: 'linear',
                    position: 'bottom',
                    title: {
                        display: true,
                        text: 'Sample Number',
                        color: '#7f8c8d',
                        font: {
                            size: 12,
                            weight: 'bold'
                        }
                    },
                    grid: {
                        color: 'rgba(255, 255, 255, 0.1)'
                    },
                    ticks: {
                        color: '#7f8c8d'
                    }
                },
                y: {
                    beginAtZero: true,
                    max: 100,
                    title: {
                        display: true,
                        text: 'Probability (%)',
                        color: '#7f8c8d',
                        font: {
                            size: 12,
                            weight: 'bold'
                        }
                    },
                    grid: {
                        color: 'rgba(255, 255, 255, 0.1)'
                    },
                    ticks: {
                        color: '#7f8c8d',
                        callback: function(value) {
                            return value + '%';
                        }
                    }
                }
            },
            animation: {
                duration: 2000,
                easing: 'easeOutQuart'
            }
        }
    });
}

// Updated displayResults function with graphs
function displayResults(results) {
    const resultsContainer = document.getElementById('resultsContainer');
    const isSeizure = results.prediction === 1;
    const confidence = results.confidence;
    const confidencePercentage = (confidence * 100).toFixed(1);
    
    const resultClass = isSeizure ? 'seizure-detected' : 'no-seizure';
    const resultText = isSeizure ? 'SEIZURE DETECTED' : 'NO SEIZURE DETECTED';
    const resultIcon = isSeizure ? '⚠️' : '✅';
    const recommendation = isSeizure 
        ? 'Immediate medical attention recommended. Please consult a healthcare professional.'
        : 'No seizure activity detected in the analyzed EEG data.';

    resultsContainer.innerHTML = `
        <div class="result-card prediction-result ${resultClass}">
            <div style="font-size: 4em; margin-bottom: 20px;">${resultIcon}</div>
            <h2 style="font-size: 2.5em; margin-bottom: 10px;">${resultText}</h2>
            <p style="font-size: 1.2em; opacity: 0.9;">${recommendation}</p>
        </div>

        <div class="charts-section">
            <div class="chart-row">
                <div class="chart-container">
                    <div class="chart-card">
                        <h3>Confidence Distribution</h3>
                        <div class="chart-wrapper">
                            <canvas id="confidenceChart"></canvas>
                        </div>
                        <div class="chart-summary">
                            <div class="summary-item ${isSeizure ? 'active' : ''}">
                                <span class="summary-label">Seizure</span>
                                <span class="summary-value">${confidencePercentage}%</span>
                            </div>
                            <div class="summary-item ${!isSeizure ? 'active' : ''}">
                                <span class="summary-label">Normal</span>
                                <span class="summary-value">${(100 - confidencePercentage).toFixed(1)}%</span>
                            </div>
                        </div>
                    </div>
                </div>
                
                <div class="chart-container">
                    <div class="chart-card">
                        <h3>Confidence Meter</h3>
                        <div class="chart-wrapper">
                            <canvas id="confidenceMeter"></canvas>
                        </div>
                        <div class="meter-info">
                            <div class="meter-labels">
                                <span>Low</span>
                                <span>Medium</span>
                                <span>High</span>
                            </div>
                            <div class="current-confidence">
                                Current: <strong>${confidencePercentage}%</strong>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
            
            ${results.probabilities_per_sample && results.probabilities_per_sample.length > 1 ? `
            <div class="chart-row">
                <div class="chart-container full-width">
                    <div class="chart-card">
                        <h3>Probability Trend Analysis</h3>
                        <div class="chart-wrapper trend-chart">
                            <canvas id="trendChart"></canvas>
                        </div>
                        <div class="trend-info">
                            <div class="trend-stats">
                                <div class="stat">
                                    <span class="stat-label">Samples Analyzed:</span>
                                    <span class="stat-value">${results.samples_analyzed}</span>
                                </div>
                                <div class="stat">
                                    <span class="stat-label">Average Probability:</span>
                                    <span class="stat-value">${confidencePercentage}%</span>
                                </div>
                                <div class="stat">
                                    <span class="stat-label">Maximum Probability:</span>
                                    <span class="stat-value">${(Math.max(...results.probabilities_per_sample) * 100).toFixed(1)}%</span>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
            ` : ''}
        </div>

        <div class="result-card">
            <h3>Analysis Details</h3>
            <div class="details-grid">
                <div class="detail-item">
                    <div class="detail-label">Prediction</div>
                    <div class="detail-value">${isSeizure ? 'Seizure' : 'Normal'}</div>
                </div>
                <div class="detail-item">
                    <div class="detail-label">Confidence</div>
                    <div class="detail-value">${confidencePercentage}%</div>
                </div>
                <div class="detail-item">
                    <div class="detail-label">Samples Analyzed</div>
                    <div class="detail-value">${results.samples_analyzed || 1}</div>
                </div>
                <div class="detail-item">
                    <div class="detail-label">Model Version</div>
                    <div class="detail-value">${results.model_version || '1.0'}</div>
                </div>
            </div>
        </div>

        ${isSeizure ? `
        <div class="result-card" style="border-left: 5px solid #e74c3c;">
            <h3>⚠️ Important Notice</h3>
            <p>This system is for research and screening purposes only. The detection of potential seizure activity should be confirmed by qualified medical professionals through comprehensive clinical evaluation.</p>
            <ul style="margin-top: 15px; margin-left: 20px;">
                <li>Consult a neurologist for proper diagnosis</li>
                <li>Do not make treatment decisions based solely on this result</li>
                <li>In case of emergency, seek immediate medical attention</li>
            </ul>
        </div>
        ` : ''}
    `;

    // Create charts after DOM is updated
    setTimeout(() => {
        createConfidenceGraph(confidence, isSeizure);
        createConfidenceMeter(confidence, isSeizure);
        
        if (results.probabilities_per_sample && results.probabilities_per_sample.length > 1) {
            createTrendChart(results.probabilities_per_sample, isSeizure);
        }
    }, 100);
}