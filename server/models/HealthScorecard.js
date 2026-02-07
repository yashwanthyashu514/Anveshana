const mongoose = require('mongoose');

const scoreSubSchema = new mongoose.Schema({
    score: {
        type: Number,
        min: 0,
        max: 100,
        required: true
    },
    reasonCodes: [{
        type: String,
        trim: true
    }],
    trend: {
        type: String,
        enum: ['improving', 'stable', 'declining', 'new'],
        default: 'new'
    }
}, { _id: false });

const healthScorecardSchema = new mongoose.Schema({
    patient: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Patient',
        required: true,
        index: true
    },
    scoreDate: {
        type: Date,
        default: Date.now,
        required: true
    },
    scores: {
        preventiveCare: {
            type: scoreSubSchema,
            default: () => ({ score: 0, reasonCodes: [], trend: 'new' })
        },
        chronicControl: {
            type: scoreSubSchema,
            default: () => ({ score: 0, reasonCodes: [], trend: 'new' })
        },
        utilization: {
            type: scoreSubSchema,
            default: () => ({ score: 0, reasonCodes: [], trend: 'new' })
        },
        medicationSafety: {
            type: scoreSubSchema,
            default: () => ({ score: 0, reasonCodes: [], trend: 'new' })
        },
        insuranceReadiness: {
            type: scoreSubSchema,
            default: () => ({ score: 0, reasonCodes: [], trend: 'new' })
        }
    },
    overallTrend: {
        type: String,
        enum: ['improving', 'stable', 'declining', 'new'],
        default: 'new'
    },
    calculatedBy: {
        type: String,
        enum: ['auto', 'manual', 'ai'],
        default: 'auto'
    },
    isActive: {
        type: Boolean,
        default: true
    }
}, {
    timestamps: true
});

// Index for faster queries
healthScorecardSchema.index({ patient: 1, scoreDate: -1 });
healthScorecardSchema.index({ patient: 1, isActive: 1 });

module.exports = mongoose.model('HealthScorecard', healthScorecardSchema);
