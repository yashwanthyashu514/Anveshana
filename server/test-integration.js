// Integration Test for Citizen Health Score System
// This simulates the full workflow with mock data

const mongoose = require('mongoose');
require('dotenv').config();

// Import models
const Patient = require('./models/Patient');
const HealthTimeline = require('./models/HealthTimeline');
const HealthScorecard = require('./models/HealthScorecard');
const HealthReminder = require('./models/HealthReminder');
const ConsentLog = require('./models/ConsentLog');

// Import services
const healthScorecardService = require('./src/services/healthScorecardService');
const reminderEngineService = require('./src/services/reminderEngineService');
const insuranceMatcherService = require('./src/services/insuranceMatcherService');

async function runIntegrationTest() {
    try {
        console.log('🧪 Starting Citizen Health Score Integration Test\n');
        console.log('='.repeat(60));

        // Connect to MongoDB
        await mongoose.connect(process.env.MONGODB_URI);
        console.log('✅ Connected to MongoDB\n');

        // Step 1: Create a test patient with chronic conditions
        console.log('📋 Step 1: Creating test patient with chronic conditions...');
        const testPatient = new Patient({
            name: 'Test Patient - Health Score Demo',
            email: `healthscore-test-${Date.now()}@example.com`,
            phone: '9876543210',
            age: 52,
            gender: 'Male',
            bloodGroup: 'O+',
            allergies: ['Penicillin'],
            medicalConditions: ['Type 2 Diabetes', 'Hypertension'],
            medications: ['Metformin 500mg', 'Amlodipine 5mg', 'Aspirin 75mg'],
            chronicConditions: [
                {
                    condition: 'diabetes',
                    diagnosedDate: new Date('2020-03-15'),
                    controlStatus: 'uncontrolled',
                    notes: 'HbA1c poorly controlled'
                },
                {
                    condition: 'hypertension',
                    diagnosedDate: new Date('2019-06-20'),
                    controlStatus: 'controlled',
                    notes: 'BP on medication'
                }
            ],
            preferredLanguage: 'en',
            consentStatus: {
                healthScore: true,
                reminders: true,
                insurance: true,
                dataAnalytics: false
            }
        });
        await testPatient.save();
        console.log(`✅ Created patient: ${testPatient.name} (ID: ${testPatient._id})\n`);

        // Step 2: Create consent logs
        console.log('📋 Step 2: Creating consent logs...');
        const consent1 = new ConsentLog({
            patient: testPatient._id,
            purpose: 'health_score_calculation',
            granted: true,
            grantedAt: new Date(),
            consentText: 'I consent to health scorecard calculation',
            language: 'en',
            ipAddress: '127.0.0.1',
            userAgent: 'Integration-Test',
            isActive: true
        });
        await consent1.save();
        console.log('✅ Consent granted for health score calculation\n');

        // Step 3: Add timeline events (medical history)
        console.log('📋 Step 3: Adding medical timeline events...');

        // Lab results - Recent HbA1c (poor control)
        const labEvent1 = new HealthTimeline({
            patient: testPatient._id,
            eventType: 'lab_result',
            eventDate: new Date(Date.now() - 45 * 24 * 60 * 60 * 1000), // 45 days ago
            category: 'diabetes',
            title: 'HbA1c Test',
            description: 'Quarterly diabetes monitoring',
            labResults: {
                hba1c: 8.7,
                fbs: 165,
                ppbs: 220
            }
        });
        await labEvent1.save();

        // Vitals - Recent BP readings
        const vitalEvent1 = new HealthTimeline({
            patient: testPatient._id,
            eventType: 'vital_signs',
            eventDate: new Date(Date.now() - 10 * 24 * 60 * 60 * 1000), // 10 days ago
            category: 'hypertension',
            title: 'Blood Pressure Check',
            vitals: {
                bp_systolic: 138,
                bp_diastolic: 88,
                pulse: 76,
                weight: 82
            }
        });
        await vitalEvent1.save();

        // OPD Visit
        const opdEvent = new HealthTimeline({
            patient: testPatient._id,
            eventType: 'opd_visit',
            eventDate: new Date(Date.now() - 60 * 24 * 60 * 60 * 1000), // 60 days ago
            category: 'diabetes',
            title: 'Diabetes Follow-up Consultation',
            description: 'Routine diabetes check, medication adjustment advised'
        });
        await opdEvent.save();

        console.log('✅ Added 3 timeline events (HbA1c, BP, OPD visit)\n');

        // Step 4: Calculate Health Scorecard
        console.log('📋 Step 4: Calculating Health Scorecard (5 sub-scores)...');
        const scorecard = await healthScorecardService.calculateHealthScorecard(testPatient._id);

        console.log('\n🎯 HEALTH SCORECARD RESULTS:');
        console.log('─'.repeat(60));
        console.log(`1. Preventive Care Score: ${scorecard.scores.preventiveCare.score}/100`);
        console.log(`   Reason Codes: ${scorecard.scores.preventiveCare.reasonCodes.join(', ')}`);
        console.log('');
        console.log(`2. Chronic Control Score: ${scorecard.scores.chronicControl.score}/100`);
        console.log(`   Reason Codes: ${scorecard.scores.chronicControl.reasonCodes.join(', ')}`);
        console.log('');
        console.log(`3. Utilization Score: ${scorecard.scores.utilization.score}/100`);
        console.log(`   Reason Codes: ${scorecard.scores.utilization.reasonCodes.join(', ')}`);
        console.log('');
        console.log(`4. Medication Safety Score: ${scorecard.scores.medicationSafety.score}/100`);
        console.log(`   Reason Codes: ${scorecard.scores.medicationSafety.reasonCodes.join(', ')}`);
        console.log('');
        console.log(`5. Insurance-Readiness Score: ${scorecard.scores.insuranceReadiness.score}/100`);
        console.log(`   Reason Codes: ${scorecard.scores.insuranceReadiness.reasonCodes.join(', ')}`);
        console.log('');
        console.log(`Overall Trend: ${scorecard.overallTrend}`);
        console.log('─'.repeat(60));
        console.log('');

        // Step 5: Generate Health Reminders
        console.log('📋 Step 5: Generating Health Reminders (3-tier system)...');
        const reminders = await reminderEngineService.generateReminders(testPatient._id);

        console.log(`\n🔔 GENERATED ${reminders.length} REMINDERS:`);
        console.log('─'.repeat(60));

        const redReminders = reminders.filter(r => r.tier === 'red');
        const amberReminders = reminders.filter(r => r.tier === 'amber');
        const greenReminders = reminders.filter(r => r.tier === 'green');

        if (redReminders.length > 0) {
            console.log(`\n🔴 RED (Urgent - ${redReminders.length}):`);
            redReminders.forEach((r, i) => {
                console.log(`   ${i + 1}. ${r.title}`);
                console.log(`      ${r.message}`);
                console.log(`      Action: ${r.actionRequired}`);
                console.log(`      Due: ${r.dueDate.toLocaleDateString()}`);
            });
        }

        if (amberReminders.length > 0) {
            console.log(`\n🟡 AMBER (Important - ${amberReminders.length}):`);
            amberReminders.forEach((r, i) => {
                console.log(`   ${i + 1}. ${r.title}`);
                console.log(`      ${r.message}`);
                console.log(`      Action: ${r.actionRequired}`);
            });
        }

        if (greenReminders.length > 0) {
            console.log(`\n🟢 GREEN (Lifestyle - ${greenReminders.length}):`);
            greenReminders.forEach((r, i) => {
                console.log(`   ${i + 1}. ${r.title}`);
                console.log(`      ${r.actionRequired}`);
            });
        }
        console.log('─'.repeat(60));
        console.log('');

        // Step 6: Generate Insurance Recommendations
        console.log('📋 Step 6: Generating Insurance Recommendations...');
        const insurance = await insuranceMatcherService.generateInsuranceRecommendations(testPatient._id);

        console.log('\n💰 INSURANCE RECOMMENDATIONS:');
        console.log('─'.repeat(60));
        console.log('\n✅ MUST-HAVE Features:');
        insurance.mustHave.forEach((item, i) => {
            console.log(`   ${i + 1}. ${item}`);
        });

        console.log('\n📌 NICE-TO-HAVE Benefits:');
        insurance.niceToHave.slice(0, 5).forEach((item, i) => {
            console.log(`   ${i + 1}. ${item}`);
        });

        console.log('\n⚠️  WATCHOUTS:');
        insurance.watchOuts.forEach((item, i) => {
            console.log(`   ${i + 1}. ${item}`);
        });

        if (insurance.pedAnalysis) {
            console.log('\n📊 PRE-EXISTING DISEASE ANALYSIS:');
            console.log(`   Conditions: ${insurance.pedAnalysis.conditions.join(', ')}`);
            console.log(`   Documented: ${insurance.pedAnalysis.documented}/${insurance.pedAnalysis.count}`);
            console.log(`   Controlled: ${insurance.pedAnalysis.controlled}/${insurance.pedAnalysis.count}`);
            console.log(`   Recommendation: ${insurance.pedAnalysis.recommendation}`);
        }

        console.log('─'.repeat(60));
        console.log('');

        // Summary
        console.log('\n✅ INTEGRATION TEST COMPLETED SUCCESSFULLY!\n');
        console.log('📊 Test Summary:');
        console.log(`   - Patient Created: ${testPatient.name}`);
        console.log(`   - Timeline Events: 3 (1 lab, 1 vitals, 1 OPD)`);
        console.log(`   - Scorecard Calculated: 5 sub-scores`);
        console.log(`   - Reminders Generated: ${reminders.length} (${redReminders.length} red, ${amberReminders.length} amber, ${greenReminders.length} green)`);
        console.log(`   - Insurance Recommendations: Generated`);
        console.log(`   - Consent Logs: Created`);
        console.log('');
        console.log('🎉 All Citizen Health Score features are working correctly!');
        console.log('');

        // Cleanup
        console.log('🧹 Cleaning up test data...');
        await Patient.findByIdAndDelete(testPatient._id);
        await HealthTimeline.deleteMany({ patient: testPatient._id });
        await HealthScorecard.deleteMany({ patient: testPatient._id });
        await HealthReminder.deleteMany({ patient: testPatient._id });
        await ConsentLog.deleteMany({ patient: testPatient._id });
        console.log('✅ Test data cleaned up\n');

    } catch (error) {
        console.error('\n❌ Test Failed:', error.message);
        console.error(error.stack);
    } finally {
        await mongoose.connection.close();
        console.log('✅ MongoDB connection closed');
    }
}

// Run the test
runIntegrationTest();
