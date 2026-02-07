const HealthReminder = require('../../models/HealthReminder');
const HealthTimeline = require('../../models/HealthTimeline');
const Patient = require('../../models/Patient');

/**
 * Generate personalized health reminders based on clinical pathways
 * Implements rules for: HTN, Diabetes, Asthma, COPD, CKD, Pregnancy
 */
async function generateReminders(patientId) {
    try {
        const patient = await Patient.findById(patientId);
        if (!patient) {
            throw new Error('Patient not found');
        }

        const timelineEvents = await HealthTimeline.find({ patient: patientId })
            .sort({ eventDate: -1 });

        const reminders = [];
        const chronicConditions = patient.chronicConditions || [];

        // Generate reminders for each chronic condition
        for (const condition of chronicConditions) {
            switch (condition.condition) {
                case 'hypertension':
                    reminders.push(...await generateHTNReminders(patient, timelineEvents));
                    break;
                case 'diabetes':
                    reminders.push(...await generateDiabetesReminders(patient, timelineEvents));
                    break;
                case 'asthma':
                case 'copd':
                    reminders.push(...await generateRespiratoryReminders(patient, timelineEvents, condition.condition));
                    break;
                case 'ckd':
                    reminders.push(...await generateCKDReminders(patient, timelineEvents));
                    break;
            }
        }

        // Generate general preventive care reminders
        reminders.push(...await generatePreventiveCareReminders(patient, timelineEvents));

        // Delete old pending reminders for this patient
        await HealthReminder.deleteMany({
            patient: patientId,
            status: 'pending'
        });

        // Save new reminders
        const savedReminders = await HealthReminder.insertMany(reminders);
        return savedReminders;
    } catch (error) {
        console.error('Error generating reminders:', error);
        throw error;
    }
}

/**
 * HTN Clinical Pathway
 */
async function generateHTNReminders(patient, timelineEvents) {
    const reminders = [];
    const language = patient.preferredLanguage || 'en';

    const vitalEvents = timelineEvents.filter(e => e.vitals && e.vitals.bp_systolic);
    const recentBP = vitalEvents.filter(e => daysSince(e.eventDate) < 30)[0];
    const last3BP = vitalEvents.slice(0, 3);

    // Rule 1: BP >160/100 = RED (Urgent)
    if (recentBP && (recentBP.vitals.bp_systolic > 160 || recentBP.vitals.bp_diastolic > 100)) {
        reminders.push({
            patient: patient._id,
            tier: 'red',
            title: getMessage('htn_urgent_title', language),
            message: getMessage('htn_urgent_message', language, { bp: `${recentBP.vitals.bp_systolic}/${recentBP.vitals.bp_diastolic}` }),
            actionRequired: getMessage('htn_urgent_action', language),
            dueDate: new Date(Date.now() + 24 * 60 * 60 * 1000), // Within 24 hours
            relatedCondition: 'hypertension',
            category: 'doctor_visit',
            language,
            priority: 10
        });
    }
    // Rule 2: BP >140/90 in last reading = AMBER
    else if (recentBP && (recentBP.vitals.bp_systolic > 140 || recentBP.vitals.bp_diastolic > 90)) {
        reminders.push({
            patient: patient._id,
            tier: 'amber',
            title: getMessage('htn_elevated_title', language),
            message: getMessage('htn_elevated_message', language),
            actionRequired: getMessage('htn_elevated_action', language),
            dueDate: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000), // Within 1 week
            relatedCondition: 'hypertension',
            category: 'doctor_visit',
            language,
            priority: 7
        });
    }

    // Rule 3: No BP check in 30 days = AMBER
    if (!recentBP || daysSince(recentBP.eventDate) > 30) {
        reminders.push({
            patient: patient._id,
            tier: 'amber',
            title: getMessage('htn_overdue_title', language),
            message: getMessage('htn_overdue_message', language),
            actionRequired: getMessage('htn_overdue_action', language),
            dueDate: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
            relatedCondition: 'hypertension',
            category: 'lab_test',
            language,
            priority: 6
        });
    }

    // Rule 4: Lifestyle reminder = GREEN
    if (last3BP.length >= 2 && last3BP.every(e => e.vitals.bp_systolic > 130)) {
        reminders.push({
            patient: patient._id,
            tier: 'green',
            title: getMessage('htn_lifestyle_title', language),
            message: getMessage('htn_lifestyle_message', language),
            actionRequired: getMessage('htn_lifestyle_action', language),
            dueDate: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
            relatedCondition: 'hypertension',
            category: 'lifestyle',
            language,
            priority: 3
        });
    }

    return reminders;
}

/**
 * Diabetes Clinical Pathway
 */
async function generateDiabetesReminders(patient, timelineEvents) {
    const reminders = [];
    const language = patient.preferredLanguage || 'en';

    const labEvents = timelineEvents.filter(e => e.eventType === 'lab_result');
    const recentHbA1c = labEvents.find(e => e.labResults && e.labResults.hba1c);
    const recentFBS = labEvents.find(e => e.labResults && e.labResults.fbs);

    // Rule 1: HbA1c > 9% = RED (Urgent)
    if (recentHbA1c && daysSince(recentHbA1c.eventDate) < 180 && recentHbA1c.labResults.hba1c > 9) {
        reminders.push({
            patient: patient._id,
            tier: 'red',
            title: getMessage('diabetes_urgent_title', language),
            message: getMessage('diabetes_urgent_message', language, { hba1c: recentHbA1c.labResults.hba1c }),
            actionRequired: getMessage('diabetes_urgent_action', language),
            dueDate: new Date(Date.now() + 3 * 24 * 60 * 60 * 1000), // Within 3 days
            relatedCondition: 'diabetes',
            category: 'doctor_visit',
            language,
            priority: 10
        });
    }

    // Rule 2: HbA1c overdue (>6 months) = AMBER
    if (!recentHbA1c || daysSince(recentHbA1c.eventDate) > 180) {
        reminders.push({
            patient: patient._id,
            tier: 'amber',
            title: getMessage('diabetes_test_overdue_title', language),
            message: getMessage('diabetes_test_overdue_message', language),
            actionRequired: getMessage('diabetes_test_overdue_action', language),
            dueDate: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000),
            relatedCondition: 'diabetes',
            category: 'lab_test',
            language,
            priority: 8
        });
    }

    // Rule 3: HbA1c 7-9% = AMBER (needs improvement)
    if (recentHbA1c && daysSince(recentHbA1c.eventDate) < 180 &&
        recentHbA1c.labResults.hba1c > 7 && recentHbA1c.labResults.hba1c <= 9) {
        reminders.push({
            patient: patient._id,
            tier: 'amber',
            title: getMessage('diabetes_suboptimal_title', language),
            message: getMessage('diabetes_suboptimal_message', language, { hba1c: recentHbA1c.labResults.hba1c }),
            actionRequired: getMessage('diabetes_suboptimal_action', language),
            dueDate: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
            relatedCondition: 'diabetes',
            category: 'doctor_visit',
            language,
            priority: 7
        });
    }

    // Rule 4: Diabetic retinopathy screening = AMBER
    const screeningEvents = timelineEvents.filter(e => e.eventType === 'screening');
    const eyeExam = screeningEvents.find(e =>
        e.title && e.title.toLowerCase().includes('retinopathy') &&
        daysSince(e.eventDate) < 365
    );

    if (!eyeExam) {
        reminders.push({
            patient: patient._id,
            tier: 'amber',
            title: getMessage('diabetes_eye_exam_title', language),
            message: getMessage('diabetes_eye_exam_message', language),
            actionRequired: getMessage('diabetes_eye_exam_action', language),
            dueDate: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
            relatedCondition: 'diabetes',
            category: 'screening',
            language,
            priority: 6
        });
    }

    // Rule 5: Foot care reminder = GREEN
    reminders.push({
        patient: patient._id,
        tier: 'green',
        title: getMessage('diabetes_foot_care_title', language),
        message: getMessage('diabetes_foot_care_message', language),
        actionRequired: getMessage('diabetes_foot_care_action', language),
        dueDate: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
        relatedCondition: 'diabetes',
        category: 'lifestyle',
        language,
        priority: 3
    });

    return reminders;
}

/**
 * Respiratory (Asthma/COPD) Clinical Pathway
 */
async function generateRespiratoryReminders(patient, timelineEvents, condition) {
    const reminders = [];
    const language = patient.preferredLanguage || 'en';

    const erVisits = timelineEvents.filter(e =>
        e.eventType === 'emergency_visit' &&
        e.category === condition
    );
    const recentERVisits = erVisits.filter(e => daysSince(e.eventDate) < 90);

    // Rule 1: ER visit in last 3 months = AMBER
    if (recentERVisits.length > 0) {
        reminders.push({
            patient: patient._id,
            tier: 'amber',
            title: getMessage(`${condition}_er_followup_title`, language),
            message: getMessage(`${condition}_er_followup_message`, language),
            actionRequired: getMessage(`${condition}_er_followup_action`, language),
            dueDate: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
            relatedCondition: condition,
            category: 'doctor_visit',
            language,
            priority: 8
        });
    }

    // Rule 2: Inhaler technique review = GREEN
    reminders.push({
        patient: patient._id,
        tier: 'green',
        title: getMessage(`${condition}_inhaler_title`, language),
        message: getMessage(`${condition}_inhaler_message`, language),
        actionRequired: getMessage(`${condition}_inhaler_action`, language),
        dueDate: new Date(Date.now() + 60 * 24 * 60 * 60 * 1000),
        relatedCondition: condition,
        category: 'lifestyle',
        language,
        priority: 4
    });

    return reminders;
}

/**
 * CKD Clinical Pathway
 */
async function generateCKDReminders(patient, timelineEvents) {
    const reminders = [];
    const language = patient.preferredLanguage || 'en';

    const labEvents = timelineEvents.filter(e => e.eventType === 'lab_result');
    const recentCreatinine = labEvents.find(e => e.labResults && e.labResults.creatinine);

    // Rule 1: Kidney function test overdue = AMBER
    if (!recentCreatinine || daysSince(recentCreatinine.eventDate) > 180) {
        reminders.push({
            patient: patient._id,
            tier: 'amber',
            title: getMessage('ckd_test_overdue_title', language),
            message: getMessage('ckd_test_overdue_message', language),
            actionRequired: getMessage('ckd_test_overdue_action', language),
            dueDate: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000),
            relatedCondition: 'ckd',
            category: 'lab_test',
            language,
            priority: 8
        });
    }

    // Rule 2: Low eGFR (<30) = RED
    if (recentCreatinine && recentCreatinine.labResults.egfr && recentCreatinine.labResults.egfr < 30) {
        reminders.push({
            patient: patient._id,
            tier: 'red',
            title: getMessage('ckd_severe_title', language),
            message: getMessage('ckd_severe_message', language),
            actionRequired: getMessage('ckd_severe_action', language),
            dueDate: new Date(Date.now() + 3 * 24 * 60 * 60 * 1000),
            relatedCondition: 'ckd',
            category: 'doctor_visit',
            language,
            priority: 10
        });
    }

    return reminders;
}

/**
 * General Preventive Care Reminders
 */
async function generatePreventiveCareReminders(patient, timelineEvents) {
    const reminders = [];
    const language = patient.preferredLanguage || 'en';
    const age = patient.age;
    const gender = patient.gender;

    const labEvents = timelineEvents.filter(e => e.eventType === 'lab_result');
    const screeningEvents = timelineEvents.filter(e => e.eventType === 'screening');

    // Lipid panel for adults 35+
    if (age >= 35) {
        const lipidTest = labEvents.find(e =>
            e.labResults && e.labResults.totalCholesterol &&
            daysSince(e.eventDate) < 1825 // 5 years
        );

        if (!lipidTest) {
            reminders.push({
                patient: patient._id,
                tier: 'amber',
                title: 'Lipid Panel Screening Due',
                message: 'Cholesterol screening recommended for heart health',
                actionRequired: 'Schedule lipid panel test',
                dueDate: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
                relatedCondition: 'preventive',
                category: 'screening',
                language,
                priority: 5
            });
        }
    }

    return reminders;
}

// Helper function
function daysSince(date) {
    return Math.floor((new Date() - new Date(date)) / (1000 * 60 * 60 * 24));
}

// Multi-language message templates
function getMessage(key, language, params = {}) {
    const messages = {
        // HTN Messages
        htn_urgent_title: {
            en: '⚠️ High Blood Pressure Alert',
            kn: '⚠️ ಅಧಿಕ ರಕ್ತದೊತ್ತಡ ಎಚ್ಚರಿಕೆ'
        },
        htn_urgent_message: {
            en: `Your BP is ${params.bp || 'high'}. This needs immediate medical attention.`,
            kn: `ನಿಮ್ಮ ರಕ್ತದೊತ್ತಡ ${params.bp || 'ಅಧಿಕ'}. ತಕ್ಷಣದ ವೈದ್ಯಕೀಯ ಗಮನ ಅಗತ್ಯವಿದೆ.`
        },
        htn_urgent_action: {
            en: 'Consult doctor today',
            kn: 'ಇಂದೇ ವೈದ್ಯರನ್ನು ಸಂಪರ್ಕಿಸಿ'
        },
        htn_elevated_title: {
            en: 'Blood Pressure Follow-up',
            kn: 'ರಕ್ತದೊತ್ತಡ ಪರಿಶೀಲನೆ'
        },
        htn_elevated_message: {
            en: 'Your recent BP reading was elevated. Please schedule a follow-up.',
            kn: 'ನಿಮ್ಮ ಇತ್ತೀಚಿನ ರಕ್ತದೊತ್ತಡ ಅಧಿಕವಾಗಿದೆ. ದಯವಿಟ್ಟು ಪರಿಶೀಲನೆ ಬುಕ್ ಮಾಡಿ.'
        },
        htn_elevated_action: {
            en: 'Schedule BP check within 1 week',
            kn: '1 ವಾರದಲ್ಲಿ ರಕ್ತದೊತ್ತಡ ಪರಿಶೀಲನೆ'
        },
        htn_overdue_title: {
            en: 'BP Check Overdue',
            kn: 'ರಕ್ತದೊತ್ತಡ ಪರಿಶೀಲನೆ ಬಾಕಿ'
        },
        htn_overdue_message: {
            en: 'It\'s been over a month since your last BP check. Regular monitoring is important.',
            kn: 'ನಿಮ್ಮ ಕೊನೆಯ ರಕ್ತದೊತ್ತಡ ಪರಿಶೀಲನೆಗೆ ಒಂದು ತಿಂಗಳು ಆಗಿದೆ. ನಿಯಮಿತ ಪರಿಶೀಲನೆ ಮುಖ್ಯ.'
        },
        htn_overdue_action: {
            en: 'Check BP at home or clinic',
            kn: 'ಮನೆಯಲ್ಲಿ ಅಥವಾ ಆಸ್ಪತ್ರೆಯಲ್ಲಿ ಪರಿಶೀಲಿಸಿ'
        },
        htn_lifestyle_title: {
            en: '💚 BP Control Tips',
            kn: '💚 ರಕ್ತದೊತ್ತಡ ನಿಯಂತ್ರಣ ಸಲಹೆಗಳು'
        },
        htn_lifestyle_message: {
            en: 'Small lifestyle changes can help control blood pressure.',
            kn: 'ಸಣ್ಣ ಜೀವನಶೈಲಿ ಬದಲಾವಣೆಗಳು ರಕ್ತದೊತ್ತಡ ನಿಯಂತ್ರಿಸಲು ಸಹಾಯ ಮಾಡುತ್ತವೆ.'
        },
        htn_lifestyle_action: {
            en: 'Reduce salt, walk 30 mins daily, manage stress',
            kn: 'ಉಪ್ಪು ಕಡಿಮೆ ಮಾಡಿ, ದಿನವೂ 30 ನಿಮಿಷ ನಡೆಯಿರಿ, ಒತ್ತಡ ನಿರ್ವಹಿಸಿ'
        },

        // Diabetes Messages
        diabetes_urgent_title: {
            en: '⚠️ High Blood Sugar Alert',
            kn: '⚠️ ಅಧಿಕ ರಕ್ತ ಸಕ್ಕರೆ ಎಚ್ಚರಿಕೆ'
        },
        diabetes_urgent_message: {
            en: `Your HbA1c is ${params.hba1c}%. Urgent diabetes review needed.`,
            kn: `ನಿಮ್ಮ HbA1c ${params.hba1c}%. ತುರ್ತು ಮಧುಮೇಹ ಪರಿಶೀಲನೆ ಅಗತ್ಯ.`
        },
        diabetes_urgent_action: {
            en: 'See doctor within 3 days',
            kn: '3 ದಿನದಲ್ಲಿ ವೈದ್ಯರನ್ನು ಭೇಟಿ ಮಾಡಿ'
        },
        diabetes_test_overdue_title: {
            en: 'Diabetes Test Due',
            kn: 'ಮಧುಮೇಹ ಪರೀಕ್ಷೆ ಬಾಕಿ'
        },
        diabetes_test_overdue_message: {
            en: 'HbA1c test is overdue. Regular testing helps monitor diabetes control.',
            kn: 'HbA1c ಪರೀಕ್ಷೆ ಬಾಕಿ ಇದೆ. ನಿಯಮಿತ ಪರೀಕ್ಷೆ ಮಧುಮೇಹ ನಿಯಂತ್ರಣ ಮೇಲ್ವಿಚಾರಣೆಗೆ ಸಹಾಯ ಮಾಡುತ್ತದೆ.'
        },
        diabetes_test_overdue_action: {
            en: 'Book HbA1c test',
            kn: 'HbA1c ಪರೀಕ್ಷೆ ಬುಕ್ ಮಾಡಿ'
        },
        diabetes_suboptimal_title: {
            en: 'Diabetes Control Check',
            kn: 'ಮಧುಮೇಹ ನಿಯಂತ್ರಣ ಪರಿಶೀಲನೆ'
        },
        diabetes_suboptimal_message: {
            en: `Your HbA1c is ${params.hba1c}%. Target is below 7%. Let\'s discuss improvements.`,
            kn: `ನಿಮ್ಮ HbA1c ${params.hba1c}%. ಗುರಿ 7% ಕೆಳಗೆ. ಸುಧಾರಣೆಗಳನ್ನು ಚರ್ಚಿಸೋಣ.`
        },
        diabetes_suboptimal_action: {
            en: 'Consult doctor for treatment adjustment',
            kn: 'ಚಿಕಿತ್ಸೆ ಹೊಂದಾಣಿಕೆಗೆ ವೈದ್ಯರನ್ನು ಸಂಪರ್ಕಿಸಿ'
        },
        diabetes_eye_exam_title: {
            en: 'Eye Screening Due',
            kn: 'ಕಣ್ಣು ಪರಿಶೀಲನೆ ಬಾಕಿ'
        },
        diabetes_eye_exam_message: {
            en: 'Annual diabetic retinopathy screening recommended.',
            kn: 'ವಾರ್ಷಿಕ ಮಧುಮೇಹ ರೆಟಿನೋಪತಿ ಪರಿಶೀಲನೆ ಶಿಫಾರಸು ಮಾಡಲಾಗಿದೆ.'
        },
        diabetes_eye_exam_action: {
            en: 'Book eye exam with ophthalmologist',
            kn: 'ನೇತ್ರ ವೈದ್ಯರೊಂದಿಗೆ ಪರೀಕ್ಷೆ ಬುಕ್ ಮಾಡಿ'
        },
        diabetes_foot_care_title: {
            en: '💚 Foot Care Reminder',
            kn: '💚 ಪಾದ ಆರೈಕೆ ಜ್ಞಾಪನೆ'
        },
        diabetes_foot_care_message: {
            en: 'Daily foot checks prevent complications.',
            kn: 'ದೈನಂದಿನ ಪಾದ ಪರಿಶೀಲನೆ ತೊಡಕುಗಳನ್ನು ತಡೆಯುತ್ತದೆ.'
        },
        diabetes_foot_care_action: {
            en: 'Check feet daily, moisturize, wear comfortable shoes',
            kn: 'ದಿನವೂ ಪಾದ ಪರಿಶೀಲಿಸಿ, ತೇವಾಂಶ ಕೊಡಿ, ಆರಾಮದಾಯಕ ಬೂಟು ಧರಿಸಿ'
        },

        // Respiratory
        asthma_er_followup_title: {
            en: 'Asthma Follow-up Needed',
            kn: 'ಅಸ್ತಮಾ ಪರಿಶೀಲನೆ ಅಗತ್ಯ'
        },
        asthma_er_followup_message: {
            en: 'You had an asthma episode recently. Please schedule follow-up.',
            kn: 'ನೀವು ಇತ್ತೀಚೆಗೆ ಅಸ್ತಮಾ ಸಂಚಿಕೆ ಹೊಂದಿದ್ದೀರಿ. ದಯವಿಟ್ಟು ಪರಿಶೀಲನೆ ಬುಕ್ ಮಾಡಿ.'
        },
        asthma_er_followup_action: {
            en: 'Review asthma action plan with doctor',
            kn: 'ವೈದ್ಯರೊಂದಿಗೆ ಅಸ್ತಮಾ ಕ್ರಿಯಾ ಯೋಜನೆ ಪರಿಶೀಲಿಸಿ'
        },
        asthma_inhaler_title: {
            en: '💚 Inhaler Technique',
            kn: '💚 ಇನ್ಹೇಲರ್ ತಂತ್ರ'
        },
        asthma_inhaler_message: {
            en: 'Proper inhaler technique ensures medication works effectively.',
            kn: 'ಸರಿಯಾದ ಇನ್ಹೇಲರ್ ತಂತ್ರ ಔಷಧಿ ಪರಿಣಾಮಕಾರಿಯಾಗಿ ಕೆಲಸ ಮಾಡುತ್ತದೆ ಎಂದು ಖಾತ್ರಿಪಡಿಸುತ್ತದೆ.'
        },
        asthma_inhaler_action: {
            en: 'Practice inhaler technique, clean device regularly',
            kn: 'ಇನ್ಹೇಲರ್ ತಂತ್ರ ಅಭ್ಯಾಸ ಮಾಡಿ, ಸಾಧನ ನಿಯಮಿತವಾಗಿ ಸ್ವಚ್ಛಗೊಳಿಸಿ'
        },

        // CKD
        ckd_test_overdue_title: {
            en: 'Kidney Function Test Due',
            kn: 'ಮೂತ್ರಪಿಂಡ ಕಾರ್ಯ ಪರೀಕ್ಷೆ ಬಾಕಿ'
        },
        ckd_test_overdue_message: {
            en: 'Regular kidney function monitoring is important for CKD management.',
            kn: 'CKD ನಿರ್ವಹಣೆಗೆ ನಿಯಮಿತ ಮೂತ್ರಪಿಂಡ ಕಾರ್ಯ ಮೇಲ್ವಿಚಾರಣೆ ಮುಖ್ಯ.'
        },
        ckd_test_overdue_action: {
            en: 'Book creatinine/eGFR test',
            kn: 'ಕ್ರಿಯೇಟಿನಿನ್/eGFR ಪರೀಕ್ಷೆ ಬುಕ್ ಮಾಡಿ'
        },
        ckd_severe_title: {
            en: '⚠️ Kidney Function Alert',
            kn: '⚠️ ಮೂತ್ರಪಿಂಡ ಕಾರ್ಯ ಎಚ್ಚರಿಕೆ'
        },
        ckd_severe_message: {
            en: 'Your kidney function is severely reduced. Specialist care needed.',
            kn: 'ನಿಮ್ಮ ಮೂತ್ರಪಿಂಡ ಕಾರ್ಯ ತೀವ್ರವಾಗಿ ಕಡಿಮೆಯಾಗಿದೆ. ತಜ್ಞ ಆರೈಕೆ ಅಗತ್ಯ.'
        },
        ckd_severe_action: {
            en: 'Urgent nephrologist consultation',
            kn: 'ತುರ್ತು ಮೂತ್ರಪಿಂಡ ತಜ್ಞ ಸಮಾಲೋಚನೆ'
        }
    };

    const template = messages[key];
    if (!template) return key;

    return template[language] || template['en'] || key;
}

module.exports = {
    generateReminders,
    generateHTNReminders,
    generateDiabetesReminders,
    generateRespiratoryReminders,
    generateCKDReminders,
    generatePreventiveCareReminders
};
