const mongoose = require('mongoose');

const healthReminderSchema = new mongoose.Schema({
    patient: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Patient',
        required: true,
        index: true
    },
    tier: {
        type: String,
        required: true,
        enum: ['red', 'amber', 'green'],
        default: 'green'
    },
    title: {
        type: String,
        required: true,
        trim: true
    },
    message: {
        type: String,
        required: true,
        trim: true
    },
    actionRequired: {
        type: String,
        trim: true
    },
    dueDate: {
        type: Date,
        index: true
    },
    relatedCondition: {
        type: String,
        enum: [
            'diabetes',
            'hypertension',
            'asthma',
            'copd',
            'ckd',
            'cardiac',
            'pregnancy',
            'general',
            'preventive'
        ]
    },
    category: {
        type: String,
        enum: [
            'lab_test',
            'doctor_visit',
            'medication_refill',
            'screening',
            'immunization',
            'lifestyle',
            'follow_up',
            'care_gap'
        ],
        required: true
    },
    status: {
        type: String,
        enum: ['pending', 'acknowledged', 'completed', 'dismissed', 'overdue'],
        default: 'pending',
        index: true
    },
    language: {
        type: String,
        enum: ['en', 'kn', 'hi', 'ta', 'te'],
        default: 'en'
    },
    acknowledgedAt: {
        type: Date
    },
    completedAt: {
        type: Date
    },
    dismissedAt: {
        type: Date
    },
    notificationsSent: [{
        channel: {
            type: String,
            enum: ['app', 'sms', 'whatsapp', 'email']
        },
        sentAt: Date,
        status: {
            type: String,
            enum: ['sent', 'delivered', 'failed']
        }
    }],
    priority: {
        type: Number,
        min: 1,
        max: 10,
        default: 5
    },
    sourceEvent: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'HealthTimeline'
    },
    metadata: {
        type: mongoose.Schema.Types.Mixed
    }
}, {
    timestamps: true
});

// Indexes for efficient queries
healthReminderSchema.index({ patient: 1, status: 1, tier: 1 });
healthReminderSchema.index({ patient: 1, dueDate: 1 });
healthReminderSchema.index({ tier: 1, status: 1, dueDate: 1 });

// Method to mark reminder as acknowledged
healthReminderSchema.methods.acknowledge = function () {
    this.status = 'acknowledged';
    this.acknowledgedAt = new Date();
    return this.save();
};

// Method to mark reminder as completed
healthReminderSchema.methods.complete = function () {
    this.status = 'completed';
    this.completedAt = new Date();
    return this.save();
};

// Method to dismiss reminder
healthReminderSchema.methods.dismiss = function () {
    this.status = 'dismissed';
    this.dismissedAt = new Date();
    return this.save();
};

// Static method to get pending reminders for a patient
healthReminderSchema.statics.getPendingForPatient = function (patientId) {
    return this.find({
        patient: patientId,
        status: { $in: ['pending', 'acknowledged'] }
    }).sort({ tier: 1, dueDate: 1, priority: -1 });
};

module.exports = mongoose.model('HealthReminder', healthReminderSchema);
