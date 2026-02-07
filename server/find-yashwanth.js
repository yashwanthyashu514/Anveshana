// Calculate scorecard for a specific patient by name
const mongoose = require('mongoose');
const Patient = require('./models/Patient');
const HealthScorecard = require('./models/HealthScorecard');
const HealthTimeline = require('./models/HealthTimeline');
const ConsentLog = require('./models/ConsentLog');

// Read .env manually
const fs = require('fs');
const path = require('path');
const envPath = path.join(__dirname, '.env');
const envContent = fs.readFileSync(envPath, 'utf8');
const envLines = envContent.split('\n');
let MONGODB_URI = '';

for (const line of envLines) {
    if (line.startsWith('MONGO_URI=')) {
        MONGODB_URI = line.split('=')[1].trim();
    }
}

async function findAndCalculateScorecard() {
    try {
        console.log('Connecting to MongoDB...');
        await mongoose.connect(MONGODB_URI);
        console.log('✅ Connected\n');

        // Find patient by name "Yashwanth"
        const patients = await Patient.find({
            name: { $regex: /yashwanth/i }
        });

        if (patients.length === 0) {
            console.log('❌ No patients found with name containing "Yashwanth"');
            await mongoose.connection.close();
            return;
        }

        console.log(`Found ${patients.length} patient(s):\n`);

        for (const patient of patients) {
            console.log(`📋 Patient: ${patient.name}`);
            console.log(`   Email: ${patient.email || 'NO EMAIL SET'}`);
            console.log(`   Phone: ${patient.phone}`);
            console.log(`   ID: ${patient._id}\n`);

            // Check if scorecard exists
            const existingScorecard = await HealthScorecard.findOne({
                patient: patient._id,
                isActive: true
            });

            if (existingScorecard) {
                console.log('   ✅ Scorecard already exists!');
                console.log(`   Preventive Care: ${existingScorecard.scores.preventiveCare.score}`);
                console.log(`   Chronic Control: ${existingScorecard.scores.chronicControl.score}\n`);
            } else {
                console.log('   ❌ No scorecard found. Calculating now...\n');

                // Create consent if not exists
                const consent = new ConsentLog({
                    patient: patient._id,
                    purpose: 'health_score_calculation',
                    granted: true,
                    grantedAt: new Date(),
                    consentText: 'Auto-granted for testing',
                    language: 'en',
                    ipAddress: '127.0.0.1',
                    userAgent: 'Script',
                    isActive: true
                });
                await consent.save();

                // Calculate scorecard
                const healthScorecardService = require('./src/services/healthScorecardService');
                const scorecard = await healthScorecardService.calculateHealthScorecard(patient._id);

                console.log('   ✅ Scorecard calculated!');
                console.log(`   Preventive Care: ${scorecard.scores.preventiveCare.score}`);
                console.log(`   Chronic Control: ${scorecard.scores.chronicControl.score}\n`);
            }

            console.log(`✅ Use this email: ${patient.email || 'NO EMAIL - ADD ONE!'}\n`);
        }

    } catch (error) {
        console.error('Error:', error.message);
    } finally {
        await mongoose.connection.close();
        console.log('Database connection closed');
    }
}

findAndCalculateScorecard();
