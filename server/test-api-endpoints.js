// Test API endpoint directly
const axios = require('axios');

async function testAPI() {
    try {
        console.log('Testing: GET /api/patients/by-email/yashwanth@gmail.com\n');

        const response = await axios.get('http://localhost:5000/api/patients/by-email/yashwanth@gmail.com');

        console.log('SUCCESS!');
        console.log('Status:', response.status);
        console.log('Data:', JSON.stringify(response.data, null, 2));

        if (response.data.data && response.data.data._id) {
            const patientId = response.data.data._id;
            console.log('\nNow testing scorecard endpoint...');
            console.log(`Testing: GET /api/health-score/scorecard/${patientId}\n`);

            try {
                const scorecardResponse = await axios.get(`http://localhost:5000/api/health-score/scorecard/${patientId}`);
                console.log('SCORECARD SUCCESS!');
                console.log('Data:', JSON.stringify(scorecardResponse.data, null, 2));
            } catch (scorecardError) {
                console.log('SCORECARD FAILED!');
                console.log('Status:', scorecardError.response?.status);
                console.log('Error:', scorecardError.response?.data);
            }
        }

    } catch (error) {
        console.log('FAILED!');
        console.log('Status:', error.response?.status);
        console.log('Error:', error.response?.data || error.message);
    }
}

testAPI();
