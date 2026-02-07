// Debug Script: Check Patient and Scorecard Status
const mongoose = require('mongoose');
require('dotenv').config();

const Patient = require('./models/Patient');
const HealthScorecard = require('./models/HealthScorecard');
const HealthTimeline = require('./models/HealthTimeline');

async function debugPatientHealthScore() {
    try {
        console.log('🔍 Debugging Patient Health Score Issue...\n');

        await mongoose.connect(process.env.MONGODB_URI);
        console.log('✅ Connected to MongoDB\n');

        const email = 'yashwanth@gmail.com';

        // 1. Check if patient exists
        console.log(`1️⃣ Checking if patient exists with email: ${email}`);
        const patient = await Patient.findOne({ email });

        if (!patient) {
            console.log('❌ Patient NOT found in database!');
            console.log('   Solution: Run create-test-patient-with-scorecard.js first\n');
            return;
        }

        console.log('✅ Patient found!');
        console.log(`   Name: ${patient.name}`);
        console.log(`   Email: ${patient.email}`);
        console.log(`   ID: ${patient._id}\n`);

        // 2. Check timeline events
        console.log('2️⃣ Checking timeline events...');
        const timelineCount = await HealthTimeline.countDocuments({ patient: patient._id });
        console.log(`   Found ${timelineCount} timeline events\n`);

        // 3. Check if scorecard exists
        console.log('3️⃣ Checking health scorecard...');
        const scorecard = await HealthScorecard.findOne({ patient: patient._id, isActive: true })
            .sort({ scoreDate: -1 });

        if (!scorecard) {
            console.log('❌ No health scorecard found!');
            console.log('   This is the problem! Scorecard needs to be calculated.\n');

            console.log('   Running scorecard calculation now...');
            const healthScorecardService = require('./src/services/healthScorecardService');
            const newScorecard = await healthScorecardService.calculateHealthScorecard(patient._id);

            console.log('✅ Scorecard calculated successfully!');
            console.log(`   Preventive Care: ${newScorecard.scores.preventiveCare.score}`);
            console.log(`   Chronic Control: ${newScorecard.scores.chronicControl.score}`);
            console.log(`   Utilization: ${newScorecard.scores.utilization.score}`);
            console.log(`   Medication Safety: ${newScorecard.scores.medicationSafety.score}`);
            console.log(`   Insurance Readiness: ${newScorecard.scores.insuranceReadiness.score}\n`);
        } else {
            console.log('✅ Scorecard found!');
            console.log(`   Scorecard ID: ${scorecard._id}`);
            console.log(`   Date: ${scorecard.scoreDate}`);
            console.log(`   Preventive Care: ${scorecard.scores.preventiveCare.score}`);
            console.log(`   Chronic Control: ${scorecard.scores.chronicControl.score}`);
            console.log(`   Utilization: ${scorecard.scores.utilization.score}`);
            console.log(`   Medication Safety: ${scorecard.scores.medicationSafety.score}`);
            console.log(`   Insurance Readiness: ${scorecard.scores.insuranceReadiness.score}\n`);
        }

        console.log('✅ Diagnosis complete! Try the health score checker again.\n');

    } catch (error) {
        console.error('❌ Error:', error.message);
        console.error(error.stack);
    } finally {
        await mongoose.connection.close();
        console.log('✅ MongoDB connection closed');
    }
}

debugPatientHealthScore();
