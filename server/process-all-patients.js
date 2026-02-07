// List ALL patients (no filter) and calculate scorecards
const mongoose = require('mongoose');
const Patient = require('./models/Patient');
const HealthScorecard = require('./models/HealthScorecard');
const ConsentLog = require('./models/ConsentLog');
const fs = require('fs');
const path = require('path');

const envPath = path.join(__dirname, '.env');
const envContent = fs.readFileSync(envPath, 'utf8');
const envLines = envContent.split('\n');
let MONGO_URI = '';

for (const line of envLines) {
    if (line.startsWith('MONGO_URI=')) {
        MONGO_URI = line.split('=')[1].trim();
    }
}

async function processAllPatients() {
    try {
        console.log('Connecting...');
        await mongoose.connect(MONGO_URI);
        console.log('✅ Connected\n');

        const patients = await Patient.find({});

        console.log(`📋 FOUND ${patients.length} TOTAL PATIENTS:\n`);

        if (patients.length === 0) {
            console.log('No patients in database!\n');
            await mongoose.connection.close();
            return;
        }

        for (let i = 0; i < patients.length; i++) {
            const patient = patients[i];

            console.log(`${i + 1}. ${patient.name}`);
            console.log(`   Email: ${patient.email || '❌ NO EMAIL'}`);
            console.log(`   ID: ${patient._id}`);

            // Check scorecard
            const scorecard = await HealthScorecard.findOne({
                patient: patient._id,
                isActive: true
            });

            if (scorecard) {
                console.log(`   ✅ Has scorecard`);
            } else {
                console.log(`   ❌ No scorecard - Creating now...`);

                try {
                    // Grant consent
                    await ConsentLog.create({
                        patient: patient._id,
                        purpose: 'health_score_calculation',
                        granted: true,
                        grantedAt: new Date(),
                        consentText: 'Auto-consent for testing',
                        language: 'en',
                        ipAddress: '127.0.0.1',
                        userAgent: 'Script',
                        isActive: true
                    });

                    // Calculate scorecard
                    const healthScorecardService = require('./src/services/healthScorecardService');
                    await healthScorecardService.calculateHealthScorecard(patient._id);

                    console.log(`   ✅ Scorecard created!`);
                } catch (err) {
                    console.log(`   ⚠️  Error: ${err.message}`);
                }
            }

            console.log('');
        }

        console.log('\n✅ DONE! Try these emails in the health score checker:');
        const patientsWithEmail = patients.filter(p => p.email);
        patientsWithEmail.forEach(p => {
            console.log(`   - ${p.email} (${p.name})`);
        });

    } catch (error) {
        console.error('Error:', error.message);
    } finally {
        await mongoose.connection.close();
        console.log('\nConnection closed');
    }
}

processAllPatients();
