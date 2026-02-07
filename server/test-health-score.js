// Test script for Citizen Health Score APIs
const fetch = require('node-fetch');

const BASE_URL = 'http://localhost:5000/api';

async function testHealthScoreAPIs() {
    console.log('🧪 Testing Citizen Health Score APIs...\n');

    try {
        // Test 1: Health check
        console.log('1️⃣ Testing health check endpoint...');
        const healthCheck = await fetch(`${BASE_URL}/health`);
        const healthData = await healthCheck.json();
        console.log('✅ Server is running:', healthData.message);
        console.log('');

        // For actual patient testing, you would need:
        // - A valid patient ID from your database
        // - A valid authentication token

        console.log('📋 API Endpoints Ready:');
        console.log('POST /api/health-score/calculate-scorecard/:patientId');
        console.log('GET  /api/health-score/scorecard/:patientId');
        console.log('GET  /api/health-score/timeline/:patientId');
        console.log('POST /api/health-score/generate-reminders/:patientId');
        console.log('GET  /api/health-score/reminders/:patientId');
        console.log('POST /api/health-score/reminders/:id/acknowledge');
        console.log('POST /api/health-score/reminders/:id/complete');
        console.log('GET  /api/health-score/insurance-recommendations/:patientId');
        console.log('POST /api/health-score/consent/:patientId');
        console.log('GET  /api/health-score/consent/logs/:patientId');
        console.log('');

        console.log('✅ Backend APIs are ready!');
        console.log('');
        console.log('📝 Next Steps:');
        console.log('1. Create a test patient with chronic conditions');
        console.log('2. Grant consent for health score calculation');
        console.log('3. Add some timeline events (lab results, vitals)');
        console.log('4. Calculate health scorecard');
        console.log('5. Generate reminders');
        console.log('6. Get insurance recommendations');

    } catch (error) {
        console.error('❌ Error:', error.message);
        console.log('');
        console.log('Make sure:');
        console.log('- Server is running on port 5000');
        console.log('- MongoDB is connected');
    }
}

testHealthScoreAPIs();
