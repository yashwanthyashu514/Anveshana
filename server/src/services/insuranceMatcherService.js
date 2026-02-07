const Patient = require('../../models/Patient');

/**
 * Generate insurance product recommendations based on patient health profile
 * Ethical approach: recommendations for citizen benefit, not insurer profit
 */
async function generateInsuranceRecommendations(patientId) {
    try {
        const patient = await Patient.findById(patientId);
        if (!patient) {
            throw new Error('Patient not found');
        }

        const recommendations = {
            mustHave: [],
            niceToHave: [],
            watchOuts: [],
            pedAnalysis: null,
            estimatedWaitingPeriods: {}
        };

        const chronicConditions = patient.chronicConditions || [];
        const age = patient.age;

        // Analyze Pre-Existing Diseases (PED)
        if (chronicConditions.length > 0) {
            recommendations.pedAnalysis = analyzePED(chronicConditions);

            // Must-have features based on chronic conditions
            recommendations.mustHave.push('PED coverage with clear waiting period disclosure');
            recommendations.mustHave.push('Chronic disease management support');

            // Estimate waiting periods
            chronicConditions.forEach(c => {
                const condition = c.condition;
                recommendations.estimatedWaitingPeriods[condition] = getEstimatedWaitingPeriod(condition);
            });
        }

        // Sum Insured recommendation based on age and conditions
        const recommendedSumInsured = calculateRecommendedSumInsured(age, chronicConditions);
        recommendations.mustHave.push(`Sum Insured: ₹${recommendedSumInsured.toLocaleString('en-IN')} or higher`);

        // Room rent limits
        if (chronicConditions.length > 0) {
            recommendations.mustHave.push('No room rent caps or single AC room coverage');
        } else {
            recommendations.niceToHave.push('Single AC room coverage without sub-limits');
        }

        // Co-pay considerations
        if (chronicConditions.length > 0) {
            recommendations.mustHave.push('Low or zero co-payment for chronic care');
            recommendations.watchOuts.push('⚠️ Some policies have higher co-pay for pre-existing conditions');
        }

        // Network hospitals
        recommendations.mustHave.push('Wide network with hospitals in your locality');
        recommendations.mustHave.push('Cashless facility at nearby hospitals');

        // OPD coverage (important for chronic conditions)
        if (chronicConditions.length > 0) {
            recommendations.niceToHave.push('OPD coverage for regular doctor visits');
            recommendations.niceToHave.push('Teleconsultation benefits');
        }

        // Medication coverage
        if (patient.medications && patient.medications.length >= 3) {
            recommendations.niceToHave.push('Pharmacy/medicine coverage');
        }

        // AYUSH coverage
        recommendations.niceToHave.push('AYUSH (Ayurveda, Yoga, Unani, Siddha, Homeopathy) hospitalization');

        // Wellness benefits
        recommendations.niceToHave.push('Annual health checkup benefit');
        recommendations.niceToHave.push('Preventive care coverage');

        // No-claim bonus
        recommendations.niceToHave.push('No-claim bonus (NCB) accumulation');

        // Age-specific recommendations
        if (age >= 60) {
            recommendations.mustHave.push('Senior citizen-friendly policy');
            recommendations.watchOuts.push('⚠️ Check for age-based premium hikes and coverage limits');
        }

        if (age >= 45 && age < 60) {
            recommendations.niceToHave.push('Critical illness rider');
        }

        // Family considerations
        recommendations.niceToHave.push('Family floater option if applicable');

        // Disease-specific warnings
        if (hasCondition(chronicConditions, 'diabetes')) {
            recommendations.watchOuts.push('⚠️ Diabetes: Check PED waiting period (typically 24-48 months)');
            recommendations.watchOuts.push('⚠️ Verify coverage for diabetes complications (retinopathy, neuropathy)');
            recommendations.watchOuts.push('⚠️ Check sub-limits on dialysis if kidney complications develop');
        }

        if (hasCondition(chronicConditions, 'hypertension')) {
            recommendations.watchOuts.push('⚠️ Hypertension: Check PED waiting period (typically 24-36 months)');
            recommendations.watchOuts.push('⚠️ Verify coverage for cardiac emergencies');
        }

        if (hasCondition(chronicConditions, 'asthma') || hasCondition(chronicConditions, 'copd')) {
            recommendations.watchOuts.push('⚠️ Respiratory conditions: Check coverage for emergency treatments');
        }

        if (hasCondition(chronicConditions, 'ckd')) {
            recommendations.watchOuts.push('⚠️ CKD: CRITICAL - Check dialysis coverage and sub-limits');
            recommendations.watchOuts.push('⚠️ Verify transplant coverage if applicable');
        }

        // Disclosure reminder
        recommendations.watchOuts.push('⚠️ IMPORTANT: Disclose ALL pre-existing conditions honestly at the time of purchase');
        recommendations.watchOuts.push('⚠️ Non-disclosure can lead to claim rejection');

        // Comparative checklist
        recommendations.comparativeChecklist = generateComparativeChecklist(patient);

        return recommendations;
    } catch (error) {
        console.error('Error generating insurance recommendations:', error);
        throw error;
    }
}

/**
 * Analyze Pre-Existing Disease status
 */
function analyzePED(chronicConditions) {
    const analysis = {
        count: chronicConditions.length,
        conditions: chronicConditions.map(c => c.condition),
        documented: chronicConditions.filter(c => c.diagnosedDate).length,
        controlled: chronicConditions.filter(c => c.controlStatus === 'controlled').length,
        recommendation: ''
    };

    if (analysis.documented === analysis.count && analysis.controlled >= analysis.count * 0.7) {
        analysis.recommendation = 'Good: Well-documented and mostly controlled conditions improve insurability';
    } else if (analysis.documented < analysis.count) {
        analysis.recommendation = 'Action needed: Get formal diagnosis dates for all conditions';
    } else {
        analysis.recommendation = 'Work on control: Better disease control may reduce premiums in future';
    }

    return analysis;
}

/**
 * Estimate waiting period for a condition (IRDAI guidelines)
 */
function getEstimatedWaitingPeriod(condition) {
    const waitingPeriods = {
        diabetes: '24-48 months (per IRDAI, upper cap 48 months)',
        hypertension: '24-36 months',
        asthma: '24-36 months',
        copd: '36-48 months',
        ckd: '36-48 months',
        cardiac: '24-48 months',
        other: '24-48 months (varies by insurer)'
    };

    return waitingPeriods[condition] || waitingPeriods['other'];
}

/**
 * Calculate recommended sum insured
 */
function calculateRecommendedSumInsured(age, chronicConditions) {
    let baseAmount = 500000; // ₹5 lakh base

    // Age factor
    if (age >= 60) baseAmount = 1000000; // ₹10 lakh for seniors
    else if (age >= 45) baseAmount = 700000; // ₹7 lakh for middle-aged

    // Chronic condition factor
    const conditionMultiplier = 1 + (chronicConditions.length * 0.2);

    return Math.min(baseAmount * conditionMultiplier, 2000000); // Cap at ₹20 lakh for recommendations
}

/**
 * Check if patient has a specific condition
 */
function hasCondition(conditions, conditionName) {
    return conditions.some(c => c.condition === conditionName);
}

/**
 * Generate comparative checklist for policy evaluation
 */
function generateComparativeChecklist(patient) {
    return {
        coverage: {
            sumInsured: 'Compare: ₹5L vs ₹10L vs ₹15L vs ₹20L',
            roomRent: 'Check: Single AC / No capping / Percentage of sum insured',
            icuCharges: 'Verify: No sub-limits on ICU/CCU',
            surgeries: 'Check: Coverage for all modern treatments',
            dayCareProcedures: 'Verify: 100+ day care procedures covered'
        },
        preExisting: {
            waitingPeriod: 'Compare: 24 months vs 36 months vs 48 months',
            coverageScope: 'Check: What complications are covered',
            disclosure: 'Verify: Clear disclosure requirements'
        },
        network: {
            hospitals: 'Count: How many network hospitals in your city',
            cashless: 'Check: Cashless facility availability',
            claimSettlement: 'Research: Insurer claim settlement ratio (IRDAI data)'
        },
        exclusions: {
            permanentExclusions: 'Read: What is never covered',
            temporaryExclusions: 'Check: Initial waiting periods (30 days, 2 years)',
            diseaseWiseCaps: 'Verify: Any disease-specific limits'
        },
        addons: {
            opd: 'Compare OPD coverage limits and co-pay',
            maternity: 'If applicable: Waiting period and coverage',
            criticalIllness: 'Consider rider for extra protection',
            ayush: 'Check AYUSH hospitalization coverage'
        },
        cost: {
            premium: 'Compare annual premiums across insurers',
            lifetimeCost: 'Calculate: 10-year total with inflation',
            noClaimed: 'Check: No-claim bonus structure',
            renewability: 'Verify: Lifetime renewability guaranteed'
        }
    };
}

/**
 * Get insurance product feature matcher (policy feature mapping)
 */
function getFeatureMatcher(patientProfile) {
    // Maps patient needs to policy features
    const matcher = {
        chronicCondition: {
            features: ['PED coverage', 'Chronic care support', 'Specialist consultation'],
            priority: 'high'
        },
        frequentOPD: {
            features: ['OPD coverage', 'Teleconsult', 'Medicine coverage'],
            priority: 'medium'
        },
        senior: {
            features: ['Senior citizen benefits', 'No age limit', 'Lower co-pay'],
            priority: 'high'
        },
        preventive: {
            features: ['Health checkups', 'Wellness programs', 'Preventive screenings'],
            priority: 'low'
        }
    };

    return matcher;
}

module.exports = {
    generateInsuranceRecommendations,
    analyzePED,
    getEstimatedWaitingPeriod,
    calculateRecommendedSumInsured,
    generateComparativeChecklist,
    getFeatureMatcher
};
