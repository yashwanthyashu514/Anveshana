const express = require('express');
const router = express.Router();
const { authMiddleware } = require('../middleware/auth');
const ConsentLog = require('../models/ConsentLog');
const HealthScorecard = require('../models/HealthScorecard');
const HealthTimeline = require('../models/HealthTimeline');
const HealthReminder = require('../models/HealthReminder');
const Patient = require('../models/Patient');

const healthScorecardService = require('../src/services/healthScorecardService');
const reminderEngineService = require('../src/services/reminderEngineService');
const insuranceMatcherService = require('../src/services/insuranceMatcherService');
const insuranceEligibilityService = require('../services/insuranceEligibilityService');

// @route   POST /api/health-score/calculate-scorecard/:patientId
// @desc    Calculate health scorecard for a patient
// @access  Protected (Patient & Hospital Admin)
router.post('/calculate-scorecard/:patientId', authMiddleware, async (req, res) => {
    try {
        const { patientId } = req.params;

        // Check consent
        const hasConsent = await ConsentLog.hasValidConsent(patientId, 'health_score_calculation');
        if (!hasConsent) {
            return res.status(403).json({
                success: false,
                message: 'Patient consent required for health score calculation'
            });
        }

        const scorecard = await healthScorecardService.calculateHealthScorecard(patientId);

        res.json({
            success: true,
            data: scorecard
        });
    } catch (error) {
        console.error('Error calculating scorecard:', error);
        res.status(500).json({ success: false, message: error.message });
    }
});

// @route   GET /api/health-score/scorecard/:patientId
// @desc    Get latest health scorecard
// @access  Public (for health score checker feature)
router.get('/scorecard/:patientId', async (req, res) => {
    try {
        const { patientId } = req.params;

        const scorecard = await HealthScorecard.findOne({ patient: patientId, isActive: true })
            .sort({ scoreDate: -1 });

        if (!scorecard) {
            return res.status(404).json({
                success: false,
                message: 'No scorecard found. Calculate one first.'
            });
        }

        res.json({
            success: true,
            data: scorecard
        });
    } catch (error) {
        console.error('Error fetching scorecard:', error);
        res.status(500).json({ success: false, message: error.message });
    }
});

// @route   GET /api/health-score/insurance-eligibility/:patientId
// @desc    Get AI-powered insurance eligibility analysis for all 3 types
// @access  Public (for health score checker feature)
router.get('/insurance-eligibility/:patientId', async (req, res) => {
    try {
        const { patientId } = req.params;

        // Fetch latest scorecard
        const scorecard = await HealthScorecard.findOne({ patient: patientId, isActive: true })
            .sort({ scoreDate: -1 });

        if (!scorecard) {
            return res.status(404).json({
                success: false,
                message: 'No scorecard found. Please calculate health scorecard first.'
            });
        }

        // Analyze eligibility for all 3 insurance types
        const eligibilityAnalyses = await insuranceEligibilityService.analyzeAllInsuranceTypes(scorecard);

        res.json({
            success: true,
            data: eligibilityAnalyses
        });
    } catch (error) {
        console.error('Error analyzing insurance eligibility:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to analyze insurance eligibility',
            error: error.message
        });
    }
});


// @route   GET /api/health-score/timeline/:patientId
// @desc    Get health timeline events
// @access  Protected
router.get('/timeline/:patientId', authMiddleware, async (req, res) => {
    try {
        const { patientId } = req.params;
        const { category, eventType, limit = 50 } = req.query;

        const query = { patient: patientId };
        if (category) query.category = category;
        if (eventType) query.eventType = eventType;

        const timeline = await HealthTimeline.find(query)
            .sort({ eventDate: -1 })
            .limit(parseInt(limit))
            .populate('hospital', 'name')
            .populate('relatedReport');

        res.json({
            success: true,
            data: timeline,
            count: timeline.length
        });
    } catch (error) {
        console.error('Error fetching timeline:', error);
        res.status(500).json({ success: false, message: error.message });
    }
});

// @route   POST /api/health-score/generate-reminders/:patientId
// @desc    Generate health reminders
// @access  Protected
router.post('/generate-reminders/:patient Id', authMiddleware, async (req, res) => {
    try {
        const { patientId } = req.params;

        // Check consent
        const hasConsent = await ConsentLog.hasValidConsent(patientId, 'health_reminders');
        if (!hasConsent) {
            return res.status(403).json({
                success: false,
                message: 'Patient consent required for health reminders'
            });
        }

        const reminders = await reminderEngineService.generateReminders(patientId);

        res.json({
            success: true,
            data: reminders,
            count: reminders.length
        });
    } catch (error) {
        console.error('Error generating reminders:', error);
        res.status(500).json({ success: false, message: error.message });
    }
});

// @route   GET /api/health-score/reminders/:patientId
// @desc    Get pending reminders
// @access  Protected
router.get('/reminders/:patientId', authMiddleware, async (req, res) => {
    try {
        const { patientId } = req.params;
        const { tier, status } = req.query;

        const query = { patient: patientId };
        if (tier) query.tier = tier;
        if (status) query.status = status;
        else query.status = { $in: ['pending', 'acknowledged'] };

        const reminders = await HealthReminder.find(query)
            .sort({ tier: 1, dueDate: 1, priority: -1 });

        res.json({
            success: true,
            data: reminders,
            breakdown: {
                red: reminders.filter(r => r.tier === 'red').length,
                amber: reminders.filter(r => r.tier === 'amber').length,
                green: reminders.filter(r => r.tier === 'green').length
            }
        });
    } catch (error) {
        console.error('Error fetching reminders:', error);
        res.status(500).json({ success: false, message: error.message });
    }
});

// @route   POST /api/health-score/reminders/:reminderId/acknowledge
// @desc    Acknowledge a reminder
// @access  Protected
router.post('/reminders/:reminderId/acknowledge', authMiddleware, async (req, res) => {
    try {
        const { reminderId } = req.params;

        const reminder = await HealthReminder.findById(reminderId);
        if (!reminder) {
            return res.status(404).json({ success: false, message: 'Reminder not found' });
        }

        await reminder.acknowledge();

        res.json({
            success: true,
            data: reminder
        });
    } catch (error) {
        console.error('Error acknowledging reminder:', error);
        res.status(500).json({ success: false, message: error.message });
    }
});

// @route   POST /api/health-score/reminders/:reminderId/complete
// @desc    Mark reminder as completed
// @access  Protected
router.post('/reminders/:reminderId/complete', authMiddleware, async (req, res) => {
    try {
        const { reminderId } = req.params;

        const reminder = await HealthReminder.findById(reminderId);
        if (!reminder) {
            return res.status(404).json({ success: false, message: 'Reminder not found' });
        }

        await reminder.complete();

        res.json({
            success: true,
            data: reminder
        });
    } catch (error) {
        console.error('Error completing reminder:', error);
        res.status(500).json({ success: false, message: error.message });
    }
});

// @route   GET /api/health-score/insurance-recommendations/:patientId
// @desc    Get insurance product recommendations
// @access  Protected
router.get('/insurance-recommendations/:patientId', authMiddleware, async (req, res) => {
    try {
        const { patientId } = req.params;

        // Check consent
        const hasConsent = await ConsentLog.hasValidConsent(patientId, 'insurance_recommendations');
        if (!hasConsent) {
            return res.status(403).json({
                success: false,
                message: 'Patient consent required for insurance recommendations'
            });
        }

        const recommendations = await insuranceMatcherService.generateInsuranceRecommendations(patientId);

        res.json({
            success: true,
            data: recommendations,
            disclaimer: 'This is an advisory tool, not insurance advice. Consult licensed insurance advisor for purchase decisions.'
        });
    } catch (error) {
        console.error('Error generating insurance recommendations:', error);
        res.status(500).json({ success: false, message: error.message });
    }
});

// @route   POST /api/health-score/consent/:patientId
// @desc    Grant or revoke consent
// @access  Protected (Patient only)
router.post('/consent/:patientId', authMiddleware, async (req, res) => {
    try {
        const { patientId } = req.params;
        const { purpose, granted, language = 'en' } = req.body;

        // Validate purpose
        const validPurposes = [
            'health_score_calculation',
            'health_reminders',
            'insurance_recommendations',
            'data_analytics'
        ];

        if (!validPurposes.includes(purpose)) {
            return res.status(400).json({ success: false, message: 'Invalid consent purpose' });
        }

        // Revoke any existing active consent for this purpose
        if (granted === false) {
            await ConsentLog.updateMany(
                { patient: patientId, purpose, isActive: true },
                { revokedAt: new Date(), isActive: false }
            );
        }

        // Create new consent log
        const consentLog = new ConsentLog({
            patient: patientId,
            purpose,
            granted,
            grantedAt: granted ? new Date() : null,
            revokedAt: granted ? null : new Date(),
            consentText: getConsentText(purpose, language),
            language,
            ipAddress: req.ip,
            userAgent: req.headers['user-agent'],
            isActive: granted
        });

        await consentLog.save();

        // Update patient consent status
        const patient = await Patient.findById(patientId);
        if (patient) {
            const purposeMapping = {
                'health_score_calculation': 'healthScore',
                'health_reminders': 'reminders',
                'insurance_recommendations': 'insurance',
                'data_analytics': 'dataAnalytics'
            };

            const field = purposeMapping[purpose];
            if (field) {
                patient.consentStatus[field] = granted;
                await patient.save();
            }
        }

        res.json({
            success: true,
            data: consentLog,
            message: granted ? 'Consent granted successfully' : 'Consent revoked successfully'
        });
    } catch (error) {
        console.error('Error managing consent:', error);
        res.status(500).json({ success: false, message: error.message });
    }
});

// @route   GET /api/health-score/consent/logs/:patientId
// @desc    Get consent audit logs
// @access  Protected (Patient only)
router.get('/consent/logs/:patientId', authMiddleware, async (req, res) => {
    try {
        const { patientId } = req.params;

        const logs = await ConsentLog.find({ patient: patientId })
            .sort({ createdAt: -1 });

        res.json({
            success: true,
            data: logs
        });
    } catch (error) {
        console.error('Error fetching consent logs:', error);
        res.status(500).json({ success: false, message: error.message });
    }
});

// Helper: Get consent text in specified language
function getConsentText(purpose, language) {
    const texts = {
        health_score_calculation: {
            en: 'I consent to the calculation of my health scorecard based on my medical records. This will help me understand my health status across preventive care, chronic disease control, healthcare utilization, medication safety, and insurance readiness. I understand this is not a medical diagnosis.',
            kn: 'ನನ್ನ ವೈದ್ಯಕೀಯ ದಾಖಲೆಗಳ ಆಧಾರದ ಮೇಲೆ ನನ್ನ ಆರೋಗ್ಯ ಸ್ಕೋರ್‌ಕಾರ್ಡ್ ಲೆಕ್ಕಾಚಾರಕ್ಕೆ ನಾನು ಒಪ್ಪಿಗೆ ನೀಡುತ್ತೇನೆ. ಇದು ವೈದ್ಯಕೀಯ ರೋಗನಿರ್ಣಯವಲ್ಲ ಎಂದು ನಾನು ಅರ್ಥಮಾಡಿಕೊಂಡಿದ್ದೇನೆ.'
        },
        health_reminders: {
            en: 'I consent to receive personalized health reminders and advisories based on my medical history and clinical guidelines. I can revoke this consent at any time.',
            kn: 'ನನ್ನ ವೈದ್ಯಕೀಯ ಇತಿಹಾಸ ಮತ್ತು ವೈದ್ಯಕೀಯ ಮಾರ್ಗಸೂಚಿಗಳ ಆಧಾರದ ಮೇಲೆ ವೈಯಕ್ತಿಕಗೊಳಿಸಿದ ಆರೋಗ್ಯ ಜ್ಞಾಪನೆಗಳನ್ನು ಸ್ವೀಕರಿಸಲು ನಾನು ಒಪ್ಪಿಗೆ ನೀಡುತ್ತೇನೆ.'
        },
        insurance_recommendations: {
            en: 'I consent to receive insurance product recommendations based on my health profile. I understand these are for informational purposes only and not insurance advice. I should consult a licensed insurance advisor for purchase decisions.',
            kn: 'ನನ್ನ ಆರೋಗ್ಯ ಪ್ರೊಫೈಲ್ ಆಧಾರದ ಮೇಲೆ ವಿಮಾ ಉತ್ಪನ್ನ ಶಿಫಾರಸುಗಳನ್ನು ಸ್ವೀಕರಿಸಲು ನಾನು ಒಪ್ಪಿಗೆ ನೀಡುತ್ತೇನೆ. ಇವು ಮಾಹಿತಿ ಉದ್ದೇಶಗಳಿಗಾಗಿ ಮಾತ್ರ ಎಂದು ನಾನು ಅರ್ಥಮಾಡಿಕೊಂಡಿದ್ದೇನೆ.'
        },
        data_analytics: {
            en: 'I consent to anonymized use of my health data for analytics and research purposes to improve healthcare services.',
            kn: 'ಆರೋಗ್ಯ ಸೇವೆಗಳನ್ನು ಸುಧಾರಿಸಲು ವಿಶ್ಲೇಷಣೆ ಮತ್ತು ಸಂಶೋಧನೆ ಉದ್ದೇಶಗಳಿಗಾಗಿ ನನ್ನ ಆರೋಗ್ಯ ಡೇಟಾದ ಅನಾಮಧೇಯ ಬಳಕೆಗೆ ನಾನು ಒಪ್ಪಿಗೆ ನೀಡುತ್ತೇನೆ.'
        }
    };

    const text = texts[purpose];
    return text ? (text[language] || text['en']) : 'I consent to this data processing purpose.';
}

module.exports = router;
