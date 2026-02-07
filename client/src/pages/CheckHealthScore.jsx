import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from '../api/axios';

const CheckHealthScore = () => {
    const [patientId, setPatientId] = useState('');
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');
    const [scorecard, setScorecard] = useState(null);
    const [insuranceEligibility, setInsuranceEligibility] = useState(null);
    const [eligibilityLoading, setEligibilityLoading] = useState(false);
    const navigate = useNavigate();

    const handleSubmit = async (e) => {
        e.preventDefault();
        setError('');
        setLoading(true);

        try {
            // First, find patient by email
            const patientResponse = await axios.get(`/patients/by-email/${patientId}`);

            if (!patientResponse.data.success || !patientResponse.data.data) {
                setError('Patient not found with this email address.');
                setLoading(false);
                return;
            }

            const patient = patientResponse.data.data;
            const actualPatientId = patient._id;

            // Now fetch health scorecard using the actual patient ID
            const scorecardResponse = await axios.get(`/health-score/scorecard/${actualPatientId}`);

            if (scorecardResponse.data.success) {
                const scorecardData = {
                    ...scorecardResponse.data.data,
                    patientEmail: patient.email,
                    patientName: patient.name
                };
                setScorecard(scorecardData);

                // Automatically fetch insurance eligibility
                fetchInsuranceEligibility(actualPatientId);
            } else {
                setError('No health scorecard found for this patient. Please calculate one first.');
            }
        } catch (err) {
            console.error('Error fetching scorecard:', err);
            if (err.response?.status === 404) {
                setError('Patient not found or no health scorecard available. Please check the email address.');
            } else if (err.response?.status === 403) {
                setError('Access denied. Patient consent may be required to view health scores.');
            } else {
                setError('Failed to fetch health score. Please try again or contact support.');
            }
        } finally {
            setLoading(false);
        }
    };

    const fetchInsuranceEligibility = async (actualPatientId) => {
        setEligibilityLoading(true);
        try {
            const response = await axios.get(`/health-score/insurance-eligibility/${actualPatientId}`);
            if (response.data.success) {
                setInsuranceEligibility(response.data.data);
            }
        } catch (err) {
            console.error('Error fetching insurance eligibility:', err);
            // Don't show error to user - eligibility is optional
        } finally {
            setEligibilityLoading(false);
        }
    };

    const getScoreColor = (score) => {
        if (score >= 80) return 'text-green-600';
        if (score >= 60) return 'text-yellow-600';
        return 'text-red-600';
    };

    const getScoreBgColor = (score) => {
        if (score >= 80) return 'bg-green-50 border-green-200';
        if (score >= 60) return 'bg-yellow-50 border-yellow-200';
        return 'bg-red-50 border-red-200';
    };

    return (
        <div className="min-h-screen bg-gradient-to-br from-blue-50 via-white to-indigo-50 py-12 px-4">
            <div className="max-w-4xl mx-auto">
                {/* Header */}
                <div className="text-center mb-8">
                    <button
                        onClick={() => navigate('/')}
                        className="inline-flex items-center text-slate-600 hover:text-primary mb-4"
                    >
                        <svg className="w-5 h-5 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 19l-7-7m0 0l7-7m-7 7h18" />
                        </svg>
                        Back to Home
                    </button>
                    <h1 className="text-4xl font-bold text-slate-900 mb-2">
                        Patient Health Score Checker
                    </h1>
                    <p className="text-slate-600">
                        Enter a patient ID to view their comprehensive health scorecard
                    </p>
                </div>

                {/* Patient ID Input Form */}
                {!scorecard && (
                    <div className="bg-white rounded-2xl shadow-xl p-8 mb-6 border border-slate-200">
                        <form onSubmit={handleSubmit} className="space-y-6">
                            <div>
                                <label htmlFor="patientId" className="block text-sm font-semibold text-slate-700 mb-2">
                                    Patient Email Address <span className="text-red-500">*</span>
                                </label>
                                <div className="relative">
                                    <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
                                        <svg className="w-5 h-5 text-slate-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
                                        </svg>
                                    </div>
                                    <input
                                        type="email"
                                        id="patientId"
                                        value={patientId}
                                        onChange={(e) => setPatientId(e.target.value)}
                                        placeholder="Enter patient email (e.g., yashwanth@gmail.com)"
                                        className="w-full pl-12 pr-4 py-4 border-2 border-slate-200 rounded-xl focus:border-primary focus:ring focus:ring-primary/20 transition-all text-lg"
                                        required
                                    />
                                </div>
                                <p className="text-xs text-slate-500 mt-2">
                                    💡 Enter the email address used during patient registration
                                </p>
                            </div>

                            {error && (
                                <div className="p-4 bg-red-50 border border-red-200 rounded-lg flex items-start gap-3">
                                    <svg className="w-5 h-5 text-red-600 mt-0.5 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                                    </svg>
                                    <p className="text-sm text-red-800">{error}</p>
                                </div>
                            )}

                            <button
                                type="submit"
                                disabled={loading || !patientId}
                                className="w-full bg-gradient-to-r from-primary to-indigo-600 text-white font-semibold py-4 px-6 rounded-xl hover:shadow-lg transform hover:-translate-y-0.5 transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
                            >
                                {loading ? (
                                    <>
                                        <svg className="animate-spin h-5 w-5" fill="none" viewBox="0 0 24 24">
                                            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                                            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                                        </svg>
                                        Fetching Health Score...
                                    </>
                                ) : (
                                    <>
                                        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                                        </svg>
                                        Check Health Score
                                    </>
                                )}
                            </button>
                        </form>

                        {/* Info Box */}
                        <div className="mt-6 p-4 bg-blue-50 border border-blue-200 rounded-lg">
                            <div className="flex items-start gap-3">
                                <svg className="w-5 h-5 text-blue-600 mt-0.5 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                                </svg>
                                <div className="text-sm text-blue-800">
                                    <p className="font-semibold mb-1">For Healthcare Providers</p>
                                    <p>This feature is for authorized medical staff to quickly assess a patient's health status across 5 key dimensions.</p>
                                </div>
                            </div>
                        </div>
                    </div>
                )}

                {/* Health Scorecard Display */}
                {scorecard && (
                    <div className="space-y-6">
                        {/* Header with Patient Info */}
                        <div className="bg-white rounded-2xl shadow-xl p-6 border border-slate-200">
                            <div className="flex items-center justify-between mb-4">
                                <div>
                                    <h2 className="text-2xl font-bold text-slate-900">Health Scorecard</h2>
                                    {scorecard.patientName && (
                                        <p className="text-base text-slate-700 font-medium mt-1">{scorecard.patientName}</p>
                                    )}
                                    <p className="text-sm text-slate-600">{scorecard.patientEmail || patientId}</p>
                                    <p className="text-xs text-slate-500">
                                        Last Updated: {new Date(scorecard.scoreDate).toLocaleDateString()}
                                    </p>
                                </div>
                                <button
                                    onClick={() => {
                                        setScorecard(null);
                                        setPatientId('');
                                        setError('');
                                    }}
                                    className="px-4 py-2 text-sm font-semibold text-primary hover:bg-primary/5 rounded-lg transition-colors"
                                >
                                    Check Another Patient
                                </button>
                            </div>

                            {/* Overall Trend Badge */}
                            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-slate-100 text-slate-700 text-sm font-medium">
                                <span>Overall Trend:</span>
                                <span className="font-bold capitalize">{scorecard.overallTrend}</span>
                                {scorecard.overallTrend === 'improving' && '📈'}
                                {scorecard.overallTrend === 'stable' && '➡️'}
                                {scorecard.overallTrend === 'declining' && '📉'}
                            </div>
                        </div>

                        {/* 5 Sub-Scores */}
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            {/* 1. Preventive Care */}
                            <div className={`p-6 rounded-2xl border-2 ${getScoreBgColor(scorecard.scores.preventiveCare.score)} shadow-md`}>
                                <div className="flex items-center justify-between mb-3">
                                    <h3 className="font-bold text-slate-900">Preventive Care</h3>
                                    <span className={`text-3xl font-bold ${getScoreColor(scorecard.scores.preventiveCare.score)}`}>
                                        {scorecard.scores.preventiveCare.score}
                                    </span>
                                </div>
                                <ul className="space-y-1 text-sm text-slate-700">
                                    {scorecard.scores.preventiveCare.reasonCodes.map((reason, idx) => (
                                        <li key={idx} className="flex items-start gap-2">
                                            <span className="mt-1">•</span>
                                            <span>{reason}</span>
                                        </li>
                                    ))}
                                </ul>
                            </div>

                            {/* 2. Chronic Control */}
                            <div className={`p-6 rounded-2xl border-2 ${getScoreBgColor(scorecard.scores.chronicControl.score)} shadow-md`}>
                                <div className="flex items-center justify-between mb-3">
                                    <h3 className="font-bold text-slate-900">Chronic Control</h3>
                                    <span className={`text-3xl font-bold ${getScoreColor(scorecard.scores.chronicControl.score)}`}>
                                        {scorecard.scores.chronicControl.score}
                                    </span>
                                </div>
                                <ul className="space-y-1 text-sm text-slate-700">
                                    {scorecard.scores.chronicControl.reasonCodes.map((reason, idx) => (
                                        <li key={idx} className="flex items-start gap-2">
                                            <span className="mt-1">•</span>
                                            <span>{reason}</span>
                                        </li>
                                    ))}
                                </ul>
                            </div>

                            {/* 3. Utilization */}
                            <div className={`p-6 rounded-2xl border-2 ${getScoreBgColor(scorecard.scores.utilization.score)} shadow-md`}>
                                <div className="flex items-center justify-between mb-3">
                                    <h3 className="font-bold text-slate-900">Healthcare Utilization</h3>
                                    <span className={`text-3xl font-bold ${getScoreColor(scorecard.scores.utilization.score)}`}>
                                        {scorecard.scores.utilization.score}
                                    </span>
                                </div>
                                <ul className="space-y-1 text-sm text-slate-700">
                                    {scorecard.scores.utilization.reasonCodes.map((reason, idx) => (
                                        <li key={idx} className="flex items-start gap-2">
                                            <span className="mt-1">•</span>
                                            <span>{reason}</span>
                                        </li>
                                    ))}
                                </ul>
                            </div>

                            {/* 4. Medication Safety */}
                            <div className={`p-6 rounded-2xl border-2 ${getScoreBgColor(scorecard.scores.medicationSafety.score)} shadow-md`}>
                                <div className="flex items-center justify-between mb-3">
                                    <h3 className="font-bold text-slate-900">Medication Safety</h3>
                                    <span className={`text-3xl font-bold ${getScoreColor(scorecard.scores.medicationSafety.score)}`}>
                                        {scorecard.scores.medicationSafety.score}
                                    </span>
                                </div>
                                <ul className="space-y-1 text-sm text-slate-700">
                                    {scorecard.scores.medicationSafety.reasonCodes.map((reason, idx) => (
                                        <li key={idx} className="flex items-start gap-2">
                                            <span className="mt-1">•</span>
                                            <span>{reason}</span>
                                        </li>
                                    ))}
                                </ul>
                            </div>

                            {/* 5. Insurance Readiness */}
                            <div className={`p-6 rounded-2xl border-2 ${getScoreBgColor(scorecard.scores.insuranceReadiness.score)} shadow-md md:col-span-2`}>
                                <div className="flex items-center justify-between mb-3">
                                    <h3 className="font-bold text-slate-900">Insurance Readiness</h3>
                                    <span className={`text-3xl font-bold ${getScoreColor(scorecard.scores.insuranceReadiness.score)}`}>
                                        {scorecard.scores.insuranceReadiness.score}
                                    </span>
                                </div>
                                <ul className="space-y-1 text-sm text-slate-700">
                                    {scorecard.scores.insuranceReadiness.reasonCodes.map((reason, idx) => (
                                        <li key={idx} className="flex items-start gap-2">
                                            <span className="mt-1">•</span>
                                            <span>{reason}</span>
                                        </li>
                                    ))}
                                </ul>
                            </div>
                        </div>


                        {/* AI Insurance Eligibility Analysis - 3 Types */}
                        {eligibilityLoading && (
                            <div className="bg-white rounded-2xl shadow-xl p-6 border border-slate-200">
                                <div className="flex items-center justify-center gap-3">
                                    <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-primary"></div>
                                    <p className="text-slate-600">Analyzing insurance eligibility with AI...</p>
                                </div>
                            </div>
                        )}

                        {insuranceEligibility && !eligibilityLoading && (
                            <div className="space-y-4">
                                <h3 className="text-2xl font-bold text-slate-900 text-center">🤖 AI Insurance Eligibility Analysis</h3>

                                {/* 3-Column Grid */}
                                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                                    {/* Health Insurance */}
                                    {insuranceEligibility.healthInsurance && (
                                        <div className={`rounded-xl shadow-lg p-6 border-2 ${insuranceEligibility.healthInsurance.status === 'Eligible'
                                                ? 'bg-green-50 border-green-300'
                                                : 'bg-red-50 border-red-300'
                                            }`}>
                                            <div className="flex items-center gap-3 mb-4">
                                                <div className="text-3xl">🏥</div>
                                                <div>
                                                    <h4 className="font-bold text-lg text-slate-900">Health Insurance</h4>
                                                    <p className="text-xs text-slate-600">Medical Coverage</p>
                                                </div>
                                            </div>

                                            <div className="mb-3">
                                                <span className={`inline-block px-3 py-1 rounded-full text-sm font-bold ${insuranceEligibility.healthInsurance.status === 'Eligible'
                                                        ? 'bg-green-200 text-green-900'
                                                        : 'bg-red-200 text-red-900'
                                                    }`}>
                                                    {insuranceEligibility.healthInsurance.status}
                                                </span>
                                                <span className={`ml-2 px-2 py-1 rounded-full text-xs font-semibold ${insuranceEligibility.healthInsurance.riskLevel === 'Low'
                                                        ? 'bg-green-100 text-green-800'
                                                        : insuranceEligibility.healthInsurance.riskLevel === 'Medium'
                                                            ? 'bg-yellow-100 text-yellow-800'
                                                            : 'bg-red-100 text-red-800'
                                                    }`}>
                                                    {insuranceEligibility.healthInsurance.riskLevel} Risk
                                                </span>
                                            </div>

                                            {/* Premium Display */}
                                            {insuranceEligibility.healthInsurance.status === 'Eligible' && insuranceEligibility.healthInsurance.premium && (
                                                <div className="mb-3 p-3 bg-white rounded-lg border-2 border-green-300">
                                                    <p className="text-xs font-semibold text-slate-700 mb-1">Annual Premium</p>
                                                    <p className="text-2xl font-bold text-green-700">
                                                        ₹{insuranceEligibility.healthInsurance.premium.toLocaleString('en-IN')}
                                                        <span className="text-sm font-normal">/year</span>
                                                    </p>
                                                </div>
                                            )}

                                            <p className="text-sm text-slate-700 mb-3">{insuranceEligibility.healthInsurance.reasoning}</p>

                                            {insuranceEligibility.healthInsurance.recommendations && insuranceEligibility.healthInsurance.recommendations.length > 0 && (
                                                <div className="text-sm">
                                                    <p className="font-semibold text-slate-700 mb-1">Recommendation:</p>
                                                    <p className="text-slate-600">• {insuranceEligibility.healthInsurance.recommendations[0]}</p>
                                                </div>
                                            )}
                                        </div>
                                    )}

                                    {/* Life Insurance */}
                                    {insuranceEligibility.lifeInsurance && (
                                        <div className={`rounded-xl shadow-lg p-6 border-2 ${insuranceEligibility.lifeInsurance.status === 'Eligible'
                                                ? 'bg-green-50 border-green-300'
                                                : 'bg-red-50 border-red-300'
                                            }`}>
                                            <div className="flex items-center gap-3 mb-4">
                                                <div className="text-3xl">💼</div>
                                                <div>
                                                    <h4 className="font-bold text-lg text-slate-900">Life Insurance</h4>
                                                    <p className="text-xs text-slate-600">Death Benefit</p>
                                                </div>
                                            </div>

                                            <div className="mb-3">
                                                <span className={`inline-block px-3 py-1 rounded-full text-sm font-bold ${insuranceEligibility.lifeInsurance.status === 'Eligible'
                                                        ? 'bg-green-200 text-green-900'
                                                        : 'bg-red-200 text-red-900'
                                                    }`}>
                                                    {insuranceEligibility.lifeInsurance.status}
                                                </span>
                                                <span className={`ml-2 px-2 py-1 rounded-full text-xs font-semibold ${insuranceEligibility.lifeInsurance.riskLevel === 'Low'
                                                        ? 'bg-green-100 text-green-800'
                                                        : insuranceEligibility.lifeInsurance.riskLevel === 'Medium'
                                                            ? 'bg-yellow-100 text-yellow-800'
                                                            : 'bg-red-100 text-red-800'
                                                    }`}>
                                                    {insuranceEligibility.lifeInsurance.riskLevel} Risk
                                                </span>
                                            </div>

                                            {/* Coverage & Premium Display */}
                                            {insuranceEligibility.lifeInsurance.status === 'Eligible' && insuranceEligibility.lifeInsurance.coverage && (
                                                <div className="mb-3 p-3 bg-white rounded-lg border-2 border-green-300">
                                                    <p className="text-xs font-semibold text-slate-700 mb-1">Coverage Amount</p>
                                                    <p className="text-xl font-bold text-green-700">
                                                        ₹{(insuranceEligibility.lifeInsurance.coverage / 100000).toFixed(1)} Lakhs
                                                    </p>
                                                    {insuranceEligibility.lifeInsurance.premium && (
                                                        <p className="text-sm text-slate-600 mt-1">
                                                            Premium: ₹{insuranceEligibility.lifeInsurance.premium.toLocaleString('en-IN')}/year
                                                        </p>
                                                    )}
                                                </div>
                                            )}

                                            <p className="text-sm text-slate-700 mb-3">{insuranceEligibility.lifeInsurance.reasoning}</p>

                                            {insuranceEligibility.lifeInsurance.recommendations && insuranceEligibility.lifeInsurance.recommendations.length > 0 && (
                                                <div className="text-sm">
                                                    <p className="font-semibold text-slate-700 mb-1">Recommendation:</p>
                                                    <p className="text-slate-600">• {insuranceEligibility.lifeInsurance.recommendations[0]}</p>
                                                </div>
                                            )}
                                        </div>
                                    )}

                                    {/* Term Insurance */}
                                    {insuranceEligibility.termInsurance && (
                                        <div className={`rounded-xl shadow-lg p-6 border-2 ${insuranceEligibility.termInsurance.status === 'Eligible'
                                                ? 'bg-green-50 border-green-300'
                                                : 'bg-red-50 border-red-300'
                                            }`}>
                                            <div className="flex items-center gap-3 mb-4">
                                                <div className="text-3xl">🛡️</div>
                                                <div>
                                                    <h4 className="font-bold text-lg text-slate-900">Term Insurance</h4>
                                                    <p className="text-xs text-slate-600">Temporary Coverage</p>
                                                </div>
                                            </div>

                                            <div className="mb-3">
                                                <span className={`inline-block px-3 py-1 rounded-full text-sm font-bold ${insuranceEligibility.termInsurance.status === 'Eligible'
                                                        ? 'bg-green-200 text-green-900'
                                                        : 'bg-red-200 text-red-900'
                                                    }`}>
                                                    {insuranceEligibility.termInsurance.status}
                                                </span>
                                                <span className={`ml-2 px-2 py-1 rounded-full text-xs font-semibold ${insuranceEligibility.termInsurance.riskLevel === 'Low'
                                                        ? 'bg-green-100 text-green-800'
                                                        : insuranceEligibility.termInsurance.riskLevel === 'Medium'
                                                            ? 'bg-yellow-100 text-yellow-800'
                                                            : 'bg-red-100 text-red-800'
                                                    }`}>
                                                    {insuranceEligibility.termInsurance.riskLevel} Risk
                                                </span>
                                            </div>

                                            {/* Coverage & Premium Display */}
                                            {insuranceEligibility.termInsurance.status === 'Eligible' && insuranceEligibility.termInsurance.coverage && (
                                                <div className="mb-3 p-3 bg-white rounded-lg border-2 border-green-300">
                                                    <p className="text-xs font-semibold text-slate-700 mb-1">Coverage Amount</p>
                                                    <p className="text-xl font-bold text-green-700">
                                                        ₹{(insuranceEligibility.termInsurance.coverage / 10000000).toFixed(2)} Crore
                                                    </p>
                                                    {insuranceEligibility.termInsurance.premium && (
                                                        <p className="text-sm text-slate-600 mt-1">
                                                            Premium: ₹{insuranceEligibility.termInsurance.premium.toLocaleString('en-IN')}/year
                                                        </p>
                                                    )}
                                                </div>
                                            )}

                                            <p className="text-sm text-slate-700 mb-3">{insuranceEligibility.termInsurance.reasoning}</p>

                                            {insuranceEligibility.termInsurance.recommendations && insuranceEligibility.termInsurance.recommendations.length > 0 && (
                                                <div className="text-sm">
                                                    <p className="font-semibold text-slate-700 mb-1">Recommendation:</p>
                                                    <p className="text-slate-600">• {insuranceEligibility.termInsurance.recommendations[0]}</p>
                                                </div>
                                            )}
                                        </div>
                                    )}
                                </div>

                                {/* Overall Disclaimer */}
                                <div className="mt-4 p-4 bg-blue-50 border border-blue-200 rounded-lg">
                                    <p className="text-xs text-blue-800 italic text-center">
                                        ⚠️ AI-generated assessment and estimated premiums for informational purposes only. Actual premiums vary by age, location, family history, and insurer policies. Consult insurance providers for official quotes.
                                    </p>
                                </div>
                            </div>
                        )}

                        {/* Medical Disclaimer */}
                        <div className="bg-yellow-50 border-2 border-yellow-200 rounded-xl p-4">
                            <div className="flex items-start gap-3">
                                <svg className="w-6 h-6 text-yellow-600 flex-shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                                </svg>
                                <div className="text-sm text-yellow-900">
                                    <p className="font-bold mb-1">⚕️ Medical Disclaimer</p>
                                    <p>This health scorecard is an advisory tool, not a medical diagnosis. Always consult licensed healthcare professionals for medical decisions. For emergencies, call 108 or visit the nearest hospital.</p>
                                </div>
                            </div>
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
};

export default CheckHealthScore;
