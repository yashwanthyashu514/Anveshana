const mongoose = require('mongoose');

const healthTimelineSchema = new mongoose.Schema({
    patient: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Patient',
        required: true,
        index: true
    },
    eventType: {
        type: String,
        required: true,
        enum: [
            'opd_visit',
            'discharge_summary',
            'lab_result',
            'prescription',
            'imaging',
            'immunization',
            'screening',
            'vitals',
            'procedure',
            'emergency_visit'
        ]
    },
    eventDate: {
        type: Date,
        required: true,
        index: true
    },
    category: {
        type: String,
        enum: [
            'diabetes',
            'hypertension',
            'asthma',
            'ckd',
            'copd',
            'cardiac',
            'pregnancy',
            'general',
            'preventive'
        ],
        default: 'general'
    },
    title: {
        type: String,
        required: true,
        trim: true
    },
    description: {
        type: String,
        trim: true
    },
    details: {
        type: mongoose.Schema.Types.Mixed // Flexible structure for different event types
    },
    // Specific fields for common event types
    vitals: {
        bp_systolic: Number,
        bp_diastolic: Number,
        pulse: Number,
        temperature: Number,
        spo2: Number,
        weight: Number,
        height: Number,
        bmi: Number
    },
    labResults: {
        hba1c: Number,
        fbs: Number, // Fasting Blood Sugar
        ppbs: Number, // Post-Prandial Blood Sugar
        creatinine: Number,
        egfr: Number,
        totalCholesterol: Number,
        ldl: Number,
        hdl: Number,
        triglycerides: Number
    },
    medications: [{
        name: String,
        dosage: String,
        frequency: String,
        duration: String
    }],
    followUpRequired: {
        type: Boolean,
        default: false
    },
    followUpDate: {
        type: Date
    },
    relatedReport: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Report'
    },
    hospital: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Hospital'
    },
    addedBy: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User'
    }
}, {
    timestamps: true
});

// Compound index for timeline queries
healthTimelineSchema.index({ patient: 1, eventDate: -1 });
healthTimelineSchema.index({ patient: 1, category: 1, eventDate: -1 });
healthTimelineSchema.index({ patient: 1, eventType: 1 });

module.exports = mongoose.model('HealthTimeline', healthTimelineSchema);
