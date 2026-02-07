// Simple test: Just check if patient exists
const mongoose = require('mongoose');
require('dotenv').config();
const Patient = require('./models/Patient');

async function quickCheck() {
    await mongoose.connect(process.env.MONGODB_URI);

    const patient = await Patient.findOne({ email: 'yashwanth@gmail.com' });

    if (patient) {
        console.log('FOUND!');
        console.log('ID:', patient._id);
        console.log('Name:', patient.name);
        console.log('Email:', patient.email);
    } else {
        console.log('NOT FOUND');
    }

    await mongoose.connection.close();
}

quickCheck();
