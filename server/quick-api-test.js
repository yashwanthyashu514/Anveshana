const axios = require('axios');

async function testEndpoints() {
    try {
        // Test 1: Get patient by email
        console.log('Testing GET /api/patients/by-email/yogi@gmail.com');
        const patientRes = await axios.get('http://localhost:5000/api/patients/by-email/yogi@gmail.com');
        console.log('✅ Patient found!');
        console.log('Response:', JSON.stringify(patientRes.data, null, 2));

        if (patientRes.data.data && patientRes.data.data._id) {
            const patientId = patientRes.data.data._id;

            // Test 2: Get scorecard
            console.log(`\nTesting GET /api/health-score/scorecard/${patientId}`);
            const scorecardRes = await axios.get(`http://localhost:5000/api/health-score/scorecard/${patientId}`);
            console.log('✅ Scorecard found!');
            console.log('Scores:', JSON.stringify(scorecardRes.data.data.scores, null, 2));
        }

    } catch (error) {
        console.log('❌ ERROR!');
        console.log('Status:', error.response?.status);
        console.log('Message:', error.response?.data || error.message);
    }
}

testEndpoints();
