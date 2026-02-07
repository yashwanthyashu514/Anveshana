// List all patients with their emails
const mongoose = require('mongoose');
require('dotenv').config();
const Patient = require('./models/Patient');
const HealthScorecard = require('./models/HealthScorecard');

async function listAllPatientsWithEmails() {
    try {
        await mongoose.connect(process.env.MONGODB_URI);
        console.log('📋 ALL PATIENTS IN DATABASE:\n');

        const patients = await Patient.find({}).select('name email phone _id');

        if (patients.length === 0) {
            console.log('❌ No patients found!');
            return;
        }

        console.log(`Found ${patients.length} patients:\n`);

        for (const patient of patients) {
            const scorecard = await HealthScorecard.findOne({
                patient: patient._id,
                isActive: true
            });

            const hasScorecard = scorecard ? '✅' : '❌';

            console.log(`${hasScorecard} ${patient.name}`);
            console.log(`   Email: ${patient.email || 'NO EMAIL'}`);
            console.log(`   Phone: ${patient.phone || 'NO PHONE'}`);
            console.log(`   ID: ${patient._id}`);
            console.log(`   Scorecard: ${scorecard ? 'EXISTS' : 'MISSING'}\n`);
        }

        console.log('\n💡 Try using one of these emails in the health score checker!');

    } catch (error) {
        console.error('Error:', error);
    } finally {
        await mongoose.connection.close();
    }
}

listAllPatientsWithEmails();
