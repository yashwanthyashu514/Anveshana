const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const { v4: uuidv4 } = require('uuid');

const patientSchema = new mongoose.Schema({
    fullName: {
        type: String,
        required: [true, 'Full name is required'],
        trim: true
    },
    email: {
        type: String,
        trim: true,
        lowercase: true,
        unique: true,
        match: [/^\S+@\S+\.\S+$/, 'Please provide a valid email']
    },
    password: {
        type: String,
        // Password is optional for existing patients, but required for portal access
        select: false // Don't return password by default
    },
    faceDescriptor: {
        type: [Number],
        select: false // Don't return by default, only when needed for verification
    },
    age: {
        type: Number,
        required: [true, 'Age is required'],
        min: [0, 'Age must be positive'],
        max: [150, 'Invalid age']
    },
    gender: {
        type: String,
        required: [true, 'Gender is required'],
        enum: ['Male', 'Female', 'Other']
    },
    photoUrl: {
        type: String,
        trim: true,
        default: ''
    },
    bloodGroup: {
        type: String,
        required: [true, 'Blood group is required'],
        enum: ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-']
    },
    allergies: {
        type: [String],
        default: []
    },
    medicalConditions: {
        type: [String],
        default: []
    },
    medications: {
        type: [String],
        default: []
    },
    emergencyContact: {
        name: {
            type: String,
            required: [true, 'Emergency contact name is required'],
            trim: true
        },
        phone: {
            type: String,
            required: [true, 'Emergency contact phone is required'],
            trim: true,
            match: [/^[+]?[\d\s-()]+$/, 'Please provide a valid phone number']
        },
        email: {
            type: String,
            trim: true,
            lowercase: true,
            match: [/^\S+@\S+\.\S+$/, 'Please provide a valid email']
        }
    },
    riskLevel: {
        type: String,
        required: [true, 'Risk level is required'],
        enum: ['High', 'Medium', 'Low'],
        default: 'Low'
    },
    hospital: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Hospital',
        required: [true, 'Hospital is required']
    },
    qrToken: {
        type: String,
        unique: true,
        default: () => uuidv4()
    },
    qrCodeUrl: {
        type: String,
        default: ''
    },
    aiSummary: {
        type: String
    },
    aiCombinedSummary: {
        type: String
    },
    aiDetailedBreakdown: {
        type: String // Storing as stringified JSON or formatted text, but prompt asks for JSON structure. 
        // Actually, let's store as String for simplicity if it's just text, or Mixed if it's structured.
        // The prompt returns JSON with "combinedSections" as a string. So String is fine.
    },
    aiLifestyleAdvice: {
        type: [String],
        default: []
    },
    aiAnalysis: {
        type: mongoose.Schema.Types.Mixed, // Stores full structured analysis Object (Category, Table, Summary, Diagnosis, etc.)
        default: null
    },
    aiRiskLevel: {
        type: String,
        enum: ['Low', 'Medium', 'High'],
        default: 'Low'
    },
    aiKeyIssues: {
        type: [String],
        default: []
    },
    hasAIAnalysis: {
        type: Boolean,
        default: false
    },
    aiLastUpdatedAt: {
        type: Date
    },
    aiUpdatedAt: {
        type: Date,
        default: null
    },
    isActive: {
        type: Boolean,
        default: true
    },
    // AI Generation Status & Retry Logic
    aiGenStatus: {
        type: String,
        enum: ['PENDING', 'SUCCESS', 'FAILED'],
        default: 'PENDING'
    },
    aiRetryCount: {
        type: Number,
        default: 0
    },
    aiNextRetryAt: {
        type: Date,
        default: null
    },
    // Health Scorecard System Fields
    abhaId: {
        type: String,
        trim: true,
        sparse: true, // Allow multiple null values
        index: true
    },
    abhaLinked: {
        type: Boolean,
        default: false
    },
    consentStatus: {
        healthScore: {
            type: Boolean,
            default: false
        },
        reminders: {
            type: Boolean,
            default: false
        },
        insurance: {
            type: Boolean,
            default: false
        },
        dataAnalytics: {
            type: Boolean,
            default: false
        }
    },
    preferredLanguage: {
        type: String,
        enum: ['en', 'kn', 'hi', 'ta', 'te'],
        default: 'en'
    },
    chronicConditions: [{
        condition: {
            type: String,
            enum: ['diabetes', 'hypertension', 'asthma', 'copd', 'ckd', 'cardiac', 'other'],
            required: true
        },
        diagnosedDate: {
            type: Date
        },
        controlStatus: {
            type: String,
            enum: ['controlled', 'uncontrolled', 'under_review'],
            default: 'under_review'
        },
        notes: String
    }],
    lastScorecardDate: {
        type: Date
    },
    scorecardFrequency: {
        type: String,
        enum: ['weekly', 'monthly', 'quarterly'],
        default: 'monthly'
    }
}, {
    timestamps: true
});

// Hash password before saving
patientSchema.pre('save', async function (next) {
    if (!this.isModified('password')) {
        return next();
    }

    // Only hash if password exists (it might be undefined for updates that don't touch it)
    if (this.password) {
        try {
            const salt = await bcrypt.genSalt(10);
            this.password = await bcrypt.hash(this.password, salt);
            next();
        } catch (error) {
            next(error);
        }
    } else {
        next();
    }
});

// Method to compare passwords
patientSchema.methods.comparePassword = async function (candidatePassword) {
    if (!this.password) return false;
    return await bcrypt.compare(candidatePassword, this.password);
};

// Index for faster qrToken lookups


module.exports = mongoose.model('Patient', patientSchema);
