// insuranceEligibilityService.js
// Multi-category AI-powered insurance eligibility analysis

const geminiService = require('./geminiService');

/**
 * Analyze eligibility for all 3 insurance types
 * @param {Object} scorecard - Patient's health scorecard
 * @returns {Object} Analysis for all insurance types
 */
async function analyzeAllInsuranceTypes(scorecard) {
    try {
        const scores = scorecard.scores;

        // Calculate weighted scores for each insurance type
        const healthScore = calculateHealthInsuranceScore(scores);
        const lifeScore = calculateLifeInsuranceScore(scores);
        const termScore = calculateTermInsuranceScore(scores);

        // Get AI analysis for all types
        const aiAnalyses = await getAIAnalysisForAllTypes(scorecard, healthScore, lifeScore, termScore);

        // Helper function to calculate premium for AI results
        const addPremiumToAnalysis = (analysis, type, score) => {
            if (!analysis || !analysis.status.includes('Eligible')) return analysis;

            // Use the AI's determined risk level, or fallback to Medium
            const riskLevel = analysis.riskLevel || 'Medium';

            if (type === 'health') {
                const premium = calculateHealthInsurancePremium(score, riskLevel);
                if (premium) analysis.premium = premium;
            } else if (type === 'life') {
                const res = calculateLifeInsurancePremium(score, riskLevel);
                if (res) {
                    analysis.premium = res.premium;
                    analysis.coverage = res.coverage;
                }
            } else if (type === 'term') {
                const res = calculateTermInsurancePremium(score, riskLevel);
                if (res) {
                    analysis.premium = res.premium;
                    analysis.coverage = res.coverage;
                }
            }
            return analysis;
        };

        return {
            healthInsurance: addPremiumToAnalysis(aiAnalyses.health, 'health', healthScore) || getFallbackAnalysis('health', healthScore, scores),
            lifeInsurance: addPremiumToAnalysis(aiAnalyses.life, 'life', lifeScore) || getFallbackAnalysis('life', lifeScore, scores),
            termInsurance: addPremiumToAnalysis(aiAnalyses.term, 'term', termScore) || getFallbackAnalysis('term', termScore, scores),
            analyzedAt: new Date()
        };
    } catch (error) {
        console.error('Multi-insurance analysis error:', error);

        // Fallback to rule-based for all types
        const scores = scorecard.scores;
        const healthScore = calculateHealthInsuranceScore(scores);
        const lifeScore = calculateLifeInsuranceScore(scores);
        const termScore = calculateTermInsuranceScore(scores);

        return {
            healthInsurance: getFallbackAnalysis('health', healthScore, scores),
            lifeInsurance: getFallbackAnalysis('life', lifeScore, scores),
            termInsurance: getFallbackAnalysis('term', termScore, scores),
            analyzedAt: new Date()
        };
    }
}

/**
 * Calculate weighted score for Health Insurance
 * Focus: Current health, preventive care, chronic conditions
 */
function calculateHealthInsuranceScore(scores) {
    return Math.round(
        scores.preventiveCare.score * 0.30 +
        scores.chronicControl.score * 0.25 +
        scores.medicationSafety.score * 0.20 +
        scores.utilization.score * 0.15 +
        scores.insuranceReadiness.score * 0.10
    );
}

/**
 * Calculate weighted score for Life Insurance
 * Focus: Chronic conditions, life expectancy
 */
function calculateLifeInsuranceScore(scores) {
    return Math.round(
        scores.chronicControl.score * 0.40 +
        scores.preventiveCare.score * 0.25 +
        scores.medicationSafety.score * 0.20 +
        scores.utilization.score * 0.15
    );
}

/**
 * Calculate weighted score for Term Insurance
 * Focus: Mortality risk, critical health
 */
function calculateTermInsuranceScore(scores) {
    return Math.round(
        scores.chronicControl.score * 0.50 +
        scores.preventiveCare.score * 0.30 +
        scores.medicationSafety.score * 0.20
    );
}

/**
 * Calculate Health Insurance Premium
 * Returns annual premium in INR based on score and risk
 */
function calculateHealthInsurancePremium(score, riskLevel) {
    if (score < 70) return null;

    const basePremium = {
        'Low': 10000,
        'Medium': 17500,
        'High': 27500
    }[riskLevel] || 17500;

    // Adjust based on score quality
    const adjustment = (100 - score) * 100;
    return Math.round(basePremium + adjustment);
}

/**
 * Calculate Life Insurance Premium and Coverage
 * Returns coverage amount and annual premium
 */
function calculateLifeInsurancePremium(score, riskLevel) {
    if (score < 75) return null;

    let coverage, premium;

    if (score >= 85) {
        // Excellent health
        coverage = 8750000; // ₹87.5 Lakhs
        premium = 9000;
        if (riskLevel === 'Low') premium = 8000;
    } else if (score >= 75) {
        // Good health
        coverage = 6250000; // ₹62.5 Lakhs
        premium = 13500;
        if (riskLevel === 'Low') premium = 12000;
        if (riskLevel === 'High') premium = 15000;
    }

    return { coverage, premium };
}

/**
 * Calculate Term Insurance Premium and Coverage
 * Returns coverage amount and annual premium (strictest criteria)
 */
function calculateTermInsurancePremium(score, riskLevel) {
    if (score < 80) return null;

    let coverage, premium;

    if (score >= 90) {
        // Excellent health - highest coverage
        coverage = 12500000; // ₹1.25 Crore
        premium = 7000;
        if (riskLevel === 'Low') premium = 6000;
    } else if (score >= 80) {
        // Good health
        coverage = 8750000; // ₹87.5 Lakhs
        premium = 11000;
        if (riskLevel === 'Low') premium = 10000;
        if (riskLevel === 'Medium') premium = 11500;
    }

    return { coverage, premium };
}


/**
 * Get AI analysis for all insurance types
 */
async function getAIAnalysisForAllTypes(scorecard, healthScore, lifeScore, termScore) {
    const scores = scorecard.scores;

    const prompt = `You are an insurance analyst. Analyze this patient's health data for THREE types of insurance eligibility.

HEALTH DATA:
- Preventive Care: ${scores.preventiveCare.score}/100 (${scores.preventiveCare.reasonCodes.join(', ') || 'Good'})
- Chronic Control: ${scores.chronicControl.score}/100 (${scores.chronicControl.reasonCodes.join(', ') || 'Good'})
- Healthcare Utilization: ${scores.utilization.score}/100 (${scores.utilization.reasonCodes.join(', ') || 'Good'})
- Medication Safety: ${scores.medicationSafety.score}/100 (${scores.medicationSafety.reasonCodes.join(', ') || 'Good'})
- Insurance Readiness: ${scores.insuranceReadiness.score}/100 (${scores.insuranceReadiness.reasonCodes.join(', ') || 'Good'})

CALCULATED SCORES:
- Health Insurance Score: ${healthScore}/100 (threshold: 70)
- Life Insurance Score: ${lifeScore}/100 (threshold: 75)
- Term Insurance Score: ${termScore}/100 (threshold: 80)

TASK: Provide eligibility for ALL THREE in this EXACT format:

=== HEALTH INSURANCE ===
STATUS: [Eligible/Not Eligible]
RISK: [Low/Medium/High]
REASON: [One sentence why]
REC: [One specific recommendation]

=== LIFE INSURANCE ===
STATUS: [Eligible/Not Eligible]
RISK: [Low/Medium/High]
REASON: [One sentence why]
REC: [One specific recommendation]

=== TERM INSURANCE ===
STATUS: [Eligible/Not Eligible]
RISK: [Low/Medium/High]
REASON: [One sentence why]
REC: [One specific recommendation]

GUIDELINES:
- Health Insurance: Score 70+ = Eligible
- Life Insurance: Score 75+ = Eligible
- Term Insurance: Score 80+ = Eligible (strictest)
- Focus on the weighted scores I provided
- Keep responses concise`;

    try {
        const aiResponse = await geminiService.getChatResponse(
            "You are a professional insurance analyst. Be concise and clear.",
            prompt
        );

        return parseMultiInsuranceResponse(aiResponse);
    } catch (error) {
        console.error('AI analysis failed:', error);
        return {};
    }
}

/**
 * Parse AI response for all 3 insurance types
 */
function parseMultiInsuranceResponse(aiText) {
    const result = { health: null, life: null, term: null };

    // Parse Health Insurance
    const healthMatch = aiText.match(/=== HEALTH INSURANCE ===\s*\n.*?STATUS:\s*(.+?)\s*\n.*?RISK:\s*(.+?)\s*\n.*?REASON:\s*(.+?)\s*\n.*?REC:\s*(.+?)(?=\n===|$)/is);
    if (healthMatch) {
        result.health = {
            status: healthMatch[1].trim(),
            riskLevel: healthMatch[2].trim(),
            reasoning: healthMatch[3].trim(),
            recommendations: [healthMatch[4].trim()]
        };
    }

    // Parse Life Insurance
    const lifeMatch = aiText.match(/=== LIFE INSURANCE ===\s*\n.*?STATUS:\s*(.+?)\s*\n.*?RISK:\s*(.+?)\s*\n.*?REASON:\s*(.+?)\s*\n.*?REC:\s*(.+?)(?=\n===|$)/is);
    if (lifeMatch) {
        result.life = {
            status: lifeMatch[1].trim(),
            riskLevel: lifeMatch[2].trim(),
            reasoning: lifeMatch[3].trim(),
            recommendations: [lifeMatch[4].trim()]
        };
    }

    // Parse Term Insurance
    const termMatch = aiText.match(/=== TERM INSURANCE ===\s*\n.*?STATUS:\s*(.+?)\s*\n.*?RISK:\s*(.+?)\s*\n.*?REASON:\s*(.+?)\s*\n.*?REC:\s*(.+?)$/is);
    if (termMatch) {
        result.term = {
            status: termMatch[1].trim(),
            riskLevel: termMatch[2].trim(),
            reasoning: termMatch[3].trim(),
            recommendations: [termMatch[4].trim()]
        };
    }

    return result;
}

/**
 * Fallback rule-based analysis for a specific insurance type
 */
function getFallbackAnalysis(type, score, scores) {
    const thresholds = {
        health: 70,
        life: 75,
        term: 80
    };

    const threshold = thresholds[type];
    const eligible = score >= threshold;

    let reasoning, recommendations = [], riskLevel, premium = null, coverage = null;

    if (type === 'health') {
        if (eligible) {
            reasoning = `Your health score (${score}) meets the threshold for health insurance coverage.`;
            recommendations.push('Maintain regular preventive care appointments');
            riskLevel = score >= 85 ? 'Low' : 'Medium';

            // Calculate premium
            premium = calculateHealthInsurancePremium(score, riskLevel);
        } else {
            reasoning = `Your health score (${score}) is below ${threshold}. Focus on preventive care.`;
            recommendations.push('Schedule overdue health checkups and screenings');
            riskLevel = score >= 60 ? 'Medium' : 'High';
        }
    } else if (type === 'life') {
        if (eligible) {
            reasoning = `Your chronic condition management (${scores.chronicControl.score}) supports life insurance eligibility.`;
            recommendations.push('Continue managing chronic conditions effectively');
            riskLevel = score >= 85 ? 'Low' : 'Medium';

            // Calculate premium and coverage
            const lifeCalc = calculateLifeInsurancePremium(score, riskLevel);
            if (lifeCalc) {
                premium = lifeCalc.premium;
                coverage = lifeCalc.coverage;
            }
        } else {
            reasoning = `Your health score (${score}) needs improvement for life insurance. Focus on chronic disease control.`;
            recommendations.push('Improve chronic condition management with your doctor');
            riskLevel = score >= 65 ? 'Medium' : 'High';
        }
    } else { // term
        if (eligible) {
            reasoning = `Your excellent health metrics (${score}) qualify you for term insurance.`;
            recommendations.push('Keep up excellent health practices');
            riskLevel = score >= 90 ? 'Low' : 'Medium';

            // Calculate premium and coverage
            const termCalc = calculateTermInsurancePremium(score, riskLevel);
            if (termCalc) {
                premium = termCalc.premium;
                coverage = termCalc.coverage;
            }
        } else {
            reasoning = `Term insurance requires score ${threshold}+. Current: ${score}. Improve chronic health management.`;
            recommendations.push('Address all chronic conditions and maintain preventive care');
            riskLevel = score >= 70 ? 'Medium' : 'High';
        }
    }

    const result = {
        status: eligible ? 'Eligible' : 'Not Eligible',
        riskLevel,
        reasoning,
        recommendations,
        calculatedScore: score
    };

    // Add premium/coverage only if eligible
    if (eligible) {
        if (premium !== null) result.premium = premium;
        if (coverage !== null) result.coverage = coverage;
    }

    return result;
}

module.exports = {
    analyzeAllInsuranceTypes
};

