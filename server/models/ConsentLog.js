const mongoose = require('mongoose');

const consentLogSchema = new mongoose.Schema({
    patient: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Patient',
        required: true,
        index: true
    },
    purpose: {
        type: String,
        required: true,
        enum: [
            'health_score_calculation',
            'health_reminders',
            'insurance_recommendations',
            'data_analytics',
            'research_anonymized',
            'third_party_sharing'
        ]
    },
    granted: {
        type: Boolean,
        required: true,
        default: false
    },
    grantedAt: {
        type: Date
    },
    revokedAt: {
        type: Date
    },
    expiresAt: {
        type: Date // Optional: consent can have expiry
    },
    consentText: {
        type: String,
        required: true,
        trim: true
    },
    consentVersion: {
        type: String,
        default: '1.0'
    },
    language: {
        type: String,
        enum: ['en', 'kn', 'hi', 'ta', 'te'],
        default: 'en'
    },
    ipAddress: {
        type: String
    },
    userAgent: {
        type: String
    },
    isActive: {
        type: Boolean,
        default: true
    },
    metadata: {
        type: mongoose.Schema.Types.Mixed // Additional context if needed
    }
}, {
    timestamps: true
});

// Compound indexes for efficient queries
consentLogSchema.index({ patient: 1, purpose: 1, isActive: 1 });
consentLogSchema.index({ patient: 1, granted: 1 });
consentLogSchema.index({ expiresAt: 1 }); // For cleanup of expired consents

// Method to check if consent is currently valid
consentLogSchema.methods.isValid = function () {
    if (!this.granted || !this.isActive) return false;
    if (this.revokedAt && this.revokedAt <= new Date()) return false;
    if (this.expiresAt && this.expiresAt <= new Date()) return false;
    return true;
};

// Static method to check if patient has valid consent for a purpose
consentLogSchema.statics.hasValidConsent = async function (patientId, purpose) {
    const consent = await this.findOne({
        patient: patientId,
        purpose: purpose,
        granted: true,
        isActive: true,
        $or: [
            { revokedAt: null },
            { revokedAt: { $gt: new Date() } }
        ],
        $or: [
            { expiresAt: null },
            { expiresAt: { $gt: new Date() } }
        ]
    }).sort({ grantedAt: -1 });

    return consent ? consent.isValid() : false;
};

module.exports = mongoose.model('ConsentLog', consentLogSchema);
