const HealthScorecard = require('../../models/HealthScorecard');
const HealthTimeline = require('../../models/HealthTimeline');
const Patient = require('../../models/Patient');
const Report = require('../../models/Report');

/**
 * Calculate comprehensive health scorecard for a patient
 * Returns 5 sub-scores with reason codes
 */
async function calculateHealthScorecard(patientId) {
    try {
        const patient = await Patient.findById(patientId);
        if (!patient) {
            throw new Error('Patient not found');
        }

        // Get all timeline events for calculations
        const timelineEvents = await HealthTimeline.find({ patient: patientId })
            .sort({ eventDate: -1 });

        // Calculate each sub-score
        const preventiveCare = await calculatePreventiveCareScore(patient, timelineEvents);
        const chronicControl = await calculateChronicControlScore(patient, timelineEvents);
        const utilization = await calculateUtilizationScore(patient, timelineEvents);
        const medicationSafety = await calculateMedicationSafetyScore(patient, timelineEvents);
        const insuranceReadiness = await calculateInsuranceReadinessScore(patient, timelineEvents);

        // Determine overall trend
        const overallTrend = determineOverallTrend([
            preventiveCare, chronicControl, utilization, medicationSafety, insuranceReadiness
        ]);

        // Create new scorecard
        const scorecard = new HealthScorecard({
            patient: patientId,
            scoreDate: new Date(),
            scores: {
                preventiveCare,
                chronicControl,
                utilization,
                medicationSafety,
                insuranceReadiness
            },
            overallTrend,
            calculatedBy: 'auto'
        });

        await scorecard.save();

        // Update patient's last scorecard date
        patient.lastScorecardDate = new Date();
        await patient.save();

        return scorecard;
    } catch (error) {
        console.error('Error calculating health scorecard:', error);
        throw error;
    }
}

/**
 * 1. Preventive Care Score (0-100)
 * Checks age/sex-appropriate screenings, immunizations, follow-ups
 */
async function calculatePreventiveCareScore(patient, timelineEvents) {
    let score = 100;
    const reasonCodes = [];
    const age = patient.age;
    const gender = patient.gender;

    // Check for screenings based on age/gender
    const screeningEvents = timelineEvents.filter(e => e.eventType === 'screening');
    const immunizationEvents = timelineEvents.filter(e => e.eventType === 'immunization');
    const labEvents = timelineEvents.filter(e => e.eventType === 'lab_result');

    // Lipid panel (recommended every 5 years for adults 20+)
    if (age >= 20) {
        const lipidTest = labEvents.find(e =>
            e.labResults && e.labResults.totalCholesterol &&
            daysSince(e.eventDate) < 1825 // 5 years
        );
        if (!lipidTest) {
            score -= 15;
            const monthsSince = getMonthsSinceLastTest(labEvents, 'totalCholesterol');
            reasonCodes.push(`Overdue: Lipid panel (${monthsSince || '60+'} months)`);
        }
    }

    // Diabetes screening for 35+ or high-risk
    if (age >= 35 || patient.riskLevel === 'High') {
        const diabetesTest = labEvents.find(e =>
            e.labResults && (e.labResults.fbs || e.labResults.hba1c) &&
            daysSince(e.eventDate) < 365 // 1 year
        );
        if (!diabetesTest) {
            score -= 15;
            reasonCodes.push('Overdue: Diabetes screening (annual recommended)');
        }
    }

    // Hypertension screening (annual for all adults)
    if (age >= 18) {
        const bpCheck = timelineEvents.find(e =>
            e.vitals && e.vitals.bp_systolic &&
            daysSince(e.eventDate) < 365
        );
        if (!bpCheck) {
            score -= 15;
            reasonCodes.push('Overdue: Blood pressure check (annual)');
        }
    }

    // Gender-specific screenings
    if (gender === 'Female') {
        // Mammogram for 40+
        if (age >= 40) {
            const mammogram = screeningEvents.find(e =>
                e.title && e.title.toLowerCase().includes('mammogram') &&
                daysSince(e.eventDate) < 730 // 2 years
            );
            if (!mammogram) {
                score -= 15;
                reasonCodes.push('Overdue: Mammogram (biennial for 40+)');
            }
        }

        // Pap smear for 21-65
        if (age >= 21 && age <= 65) {
            const papSmear = screeningEvents.find(e =>
                e.title && e.title.toLowerCase().includes('pap') &&
                daysSince(e.eventDate) < 1095 // 3 years
            );
            if (!papSmear) {
                score -= 10;
                reasonCodes.push('Overdue: Pap smear (every 3 years)');
            }
        }
    }

    if (gender === 'Male') {
        // Prostate screening for 50+
        if (age >= 50) {
            const prostateTest = labEvents.find(e =>
                e.title && e.title.toLowerCase().includes('psa') &&
                daysSince(e.eventDate) < 365
            );
            if (!prostateTest) {
                score -= 10;
                reasonCodes.push('Consider: Prostate screening (discuss with doctor)');
            }
        }
    }

    // Check for follow-up after abnormal results
    const abnormalResults = labEvents.filter(e => e.followUpRequired && !e.followUpDate);
    if (abnormalResults.length > 0) {
        score -= 15 * Math.min(abnormalResults.length, 2);
        reasonCodes.push(`${abnormalResults.length} abnormal test(s) without follow-up`);
    }

    // Ensure score is between 0-100
    score = Math.max(0, Math.min(100, score));

    if (score === 100 && reasonCodes.length === 0) {
        reasonCodes.push('All preventive care up to date');
    }

    return {
        score,
        reasonCodes,
        trend: 'stable'
    };
}

/**
 * 2. Chronic Control Score (0-100)
 * Evaluates management of chronic conditions (diabetes, HTN, etc.)
 */
async function calculateChronicControlScore(patient, timelineEvents) {
    let score = 100;
    const reasonCodes = [];

    const chronicConditions = patient.chronicConditions || [];

    if (chronicConditions.length === 0) {
        // No chronic conditions = full score
        reasonCodes.push('No chronic conditions identified');
        return { score: 100, reasonCodes, trend: 'stable' };
    }

    const labEvents = timelineEvents.filter(e => e.eventType === 'lab_result');
    const vitalEvents = timelineEvents.filter(e => e.vitals);

    for (const condition of chronicConditions) {
        switch (condition.condition) {
            case 'diabetes':
                score = evaluateDiabetesControl(labEvents, score, reasonCodes);
                break;
            case 'hypertension':
                score = evaluateHypertensionControl(vitalEvents, score, reasonCodes);
                break;
            case 'asthma':
            case 'copd':
                score = evaluateRespiratoryControl(timelineEvents, score, reasonCodes, condition.condition);
                break;
            case 'ckd':
                score = evaluateCKDControl(labEvents, score, reasonCodes);
                break;
        }
    }

    score = Math.max(0, Math.min(100, score));

    return {
        score,
        reasonCodes,
        trend: 'stable'
    };
}

/**
 * 3. Utilization Score (0-100)
 * Tracks healthcare utilization patterns (ER visits, admissions)
 */
async function calculateUtilizationScore(patient, timelineEvents) {
    let score = 100;
    const reasonCodes = [];

    const last6Months = timelineEvents.filter(e => daysSince(e.eventDate) < 180);
    const erVisits = last6Months.filter(e => e.eventType === 'emergency_visit');
    const admissions = last6Months.filter(e => e.eventType === 'discharge_summary');

    // Penalize frequent ER visits
    if (erVisits.length >= 3) {
        score -= 30;
        reasonCodes.push(`${erVisits.length} ER visits in 6 months (may indicate care gaps)`);
    } else if (erVisits.length === 2) {
        score -= 15;
        reasonCodes.push(`${erVisits.length} ER visits in 6 months`);
    }

    // Check for preventable admissions
    if (admissions.length >= 2) {
        score -= 20;
        reasonCodes.push(`${admissions.length} hospital admissions in 6 months`);
    }

    // Check for follow-up after discharge
    const recentDischarges = admissions.filter(e => daysSince(e.eventDate) < 30);
    const opdVisits = timelineEvents.filter(e => e.eventType === 'opd_visit');

    for (const discharge of recentDischarges) {
        const followUp = opdVisits.find(v =>
            v.eventDate > discharge.eventDate &&
            daysSince(discharge.eventDate) < 14
        );
        if (!followUp) {
            score -= 15;
            reasonCodes.push('Missing post-discharge follow-up within 14 days');
        }
    }

    score = Math.max(0, Math.min(100, score));

    if (score >= 90 && reasonCodes.length === 0) {
        reasonCodes.push('Appropriate healthcare utilization');
    }

    return {
        score,
        reasonCodes,
        trend: 'stable'
    };
}

/**
 * 4. Medication Safety & Adherence Score (0-100)
 * Checks for polypharmacy, drug interactions, refill gaps
 */
async function calculateMedicationSafetyScore(patient, timelineEvents) {
    let score = 100;
    const reasonCodes = [];

    const currentMeds = patient.medications || [];
    const prescriptionEvents = timelineEvents.filter(e => e.eventType === 'prescription');

    // Check for polypharmacy (>5 medications)
    if (currentMeds.length > 8) {
        score -= 25;
        reasonCodes.push(`High polypharmacy risk: ${currentMeds.length} medications`);
    } else if (currentMeds.length >= 5) {
        score -= 10;
        reasonCodes.push(`Polypharmacy: ${currentMeds.length} medications (review with doctor)`);
    }

    // Check for medication review frequency
    if (currentMeds.length > 0) {
        const recentReview = prescriptionEvents.find(e => daysSince(e.eventDate) < 180); // 6 months
        if (!recentReview) {
            score -= 15;
            reasonCodes.push('Medication review overdue (6+ months old)');
        }
    }

    // Check for duplicate drug classes (simplified check)
    const duplicateClasses = checkForDuplicateDrugClasses(currentMeds);
    if (duplicateClasses.length > 0) {
        score -= 20;
        reasonCodes.push(`Possible duplicate medications: ${duplicateClasses.join(', ')}`);
    }

    score = Math.max(0, Math.min(100, score));

    if (score === 100) {
        reasonCodes.push('Medication safety: No concerns identified');
    }

    return {
        score,
        reasonCodes,
        trend: 'stable'
    };
}

/**
 * 5. Insurance-Readiness Score (0-100)
 * Evaluates documentation completeness & continuity of care
 */
async function calculateInsuranceReadinessScore(patient, timelineEvents) {
    let score = 100;
    const reasonCodes = [];

    // Check for documented chronic conditions
    const chronicConditions = patient.chronicConditions || [];
    if (chronicConditions.length > 0) {
        const documented = chronicConditions.filter(c => c.diagnosedDate);
        if (documented.length === chronicConditions.length) {
            reasonCodes.push(`Well-documented: ${chronicConditions.length} condition(s)`);
        } else {
            score -= 10;
            reasonCodes.push(`Missing diagnosis dates for ${chronicConditions.length - documented.length} condition(s)`);
        }
    }

    // Check for continuity of care (regular visits)
    const opdVisits = timelineEvents.filter(e => e.eventType === 'opd_visit');
    const last12Months = opdVisits.filter(e => daysSince(e.eventDate) < 365);

    if (chronicConditions.length > 0 && last12Months.length < 2) {
        score -= 15;
        reasonCodes.push('Gaps in treatment history (few OPD visits)');
    }

    // Check for lab test documentation
    const labEvents = timelineEvents.filter(e => e.eventType === 'lab_result');
    if (labEvents.length === 0) {
        score -= 10;
        reasonCodes.push('No lab tests on record');
    } else {
        reasonCodes.push(`${labEvents.length} lab tests documented`);
    }

    // Check for completeness of patient profile
    let profileComplete = 0;
    if (patient.bloodGroup) profileComplete++;
    if (patient.allergies && patient.allergies.length > 0) profileComplete++;
    if (patient.emergencyContact && patient.emergencyContact.phone) profileComplete++;
    if (patient.medicalConditions && patient.medicalConditions.length > 0) profileComplete++;

    const completeness = (profileComplete / 4) * 100;
    if (completeness < 75) {
        score -= 15;
        reasonCodes.push('Incomplete patient profile (update allergies, emergency contact)');
    }

    score = Math.max(0, Math.min(100, score));

    return {
        score,
        reasonCodes,
        trend: 'stable'
    };
}

// Helper Functions
function daysSince(date) {
    return Math.floor((new Date() - new Date(date)) / (1000 * 60 * 60 * 24));
}

function getMonthsSinceLastTest(labEvents, testType) {
    const test = labEvents.find(e => e.labResults && e.labResults[testType]);
    if (!test) return null;
    return Math.floor(daysSince(test.eventDate) / 30);
}

function evaluateDiabetesControl(labEvents, score, reasonCodes) {
    const recentHbA1c = labEvents.find(e => e.labResults && e.labResults.hba1c && daysSince(e.eventDate) < 180);

    if (!recentHbA1c) {
        score -= 20;
        reasonCodes.push('Diabetes: HbA1c test overdue (>6 months)');
    } else {
        const hba1c = recentHbA1c.labResults.hba1c;
        if (hba1c > 9) {
            score -= 25;
            reasonCodes.push(`Diabetes: Poor control (HbA1c ${hba1c}% - urgent review needed)`);
        } else if (hba1c > 7) {
            score -= 15;
            reasonCodes.push(`Diabetes: Suboptimal control (HbA1c ${hba1c}% - target <7%)`);
        } else {
            reasonCodes.push(`Diabetes: Good control (HbA1c ${hba1c}%)`);
        }
    }

    return score;
}

function evaluateHypertensionControl(vitalEvents, score, reasonCodes) {
    const recentBP = vitalEvents.filter(e => daysSince(e.eventDate) < 90).slice(0, 3);

    if (recentBP.length === 0) {
        score -= 20;
        reasonCodes.push('Hypertension: BP monitoring overdue');
        return score;
    }

    const uncontrolled = recentBP.filter(e =>
        e.vitals.bp_systolic > 140 || e.vitals.bp_diastolic > 90
    );

    if (uncontrolled.length >= 2) {
        score -= 25;
        reasonCodes.push(`Hypertension: Uncontrolled (${uncontrolled.length}/3 readings high)`);
    } else if (uncontrolled.length === 1) {
        score -= 10;
        reasonCodes.push('Hypertension: Borderline control (monitor closely)');
    } else {
        reasonCodes.push('Hypertension: Well controlled');
    }

    return score;
}

function evaluateRespiratoryControl(timelineEvents, score, reasonCodes, condition) {
    const erVisits = timelineEvents.filter(e =>
        e.eventType === 'emergency_visit' &&
        e.category === condition &&
        daysSince(e.eventDate) < 180
    );

    if (erVisits.length > 0) {
        score -= 20;
        reasonCodes.push(`${condition.toUpperCase()}: ${erVisits.length} ER visit(s) in 6 months (poor control)`);
    }

    return score;
}

function evaluateCKDControl(labEvents, score, reasonCodes) {
    const recentCreatinine = labEvents.find(e =>
        e.labResults && e.labResults.creatinine && daysSince(e.eventDate) < 180
    );

    if (!recentCreatinine) {
        score -= 20;
        reasonCodes.push('CKD: Kidney function test overdue (>6 months)');
    } else if (recentCreatinine.labResults.egfr && recentCreatinine.labResults.egfr < 30) {
        score -= 25;
        reasonCodes.push(`CKD: Severe (eGFR ${recentCreatinine.labResults.egfr}) - specialist care needed`);
    }

    return score;
}

function checkForDuplicateDrugClasses(medications) {
    // Simplified duplicate check (in production, use drug database)
    const commonDuplicates = [];
    const medNames = medications.map(m => m.toLowerCase());

    // Check for multiple blood pressure meds of same class
    if (medNames.filter(m => m.includes('amlodipine') || m.includes('nifedipine')).length > 1) {
        commonDuplicates.push('Calcium channel blockers');
    }

    return commonDuplicates;
}

function determineOverallTrend(scores) {
    const avgScore = scores.reduce((sum, s) => sum + s.score, 0) / scores.length;

    if (avgScore >= 80) return 'stable';
    if (avgScore >= 60) return 'stable';
    return 'declining';
}

module.exports = {
    calculateHealthScorecard,
    calculatePreventiveCareScore,
    calculateChronicControlScore,
    calculateUtilizationScore,
    calculateMedicationSafetyScore,
    calculateInsuranceReadinessScore
};
