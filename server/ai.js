import { config } from './config.js';

function validateAiResponse(parsed) {
    if (!parsed || typeof parsed !== 'object') {
        throw new Error('AI response is not a JSON object.');
    }

    const requiredStrings = ['student_summary', 'activity_assessment', 'rating_assessment', 'improvement_strategy'];
    for (const field of requiredStrings) {
        if (typeof parsed[field] !== 'string' || !parsed[field].trim()) {
            throw new Error(`AI response missing required field: ${field}`);
        }
    }

    if (!Array.isArray(parsed.strengths) || !Array.isArray(parsed.weaknesses)) {
        throw new Error('AI response strengths/weaknesses must be arrays.');
    }

    if (!Array.isArray(parsed.recommendations) || parsed.recommendations.length !== 10) {
        throw new Error(`AI response must contain exactly 10 recommendations (received ${Array.isArray(parsed.recommendations) ? parsed.recommendations.length : 0}).`);
    }

    const validDifficulties = new Set(['Easy', 'Medium', 'Hard']);
    const validPriorities = new Set(['High', 'Medium', 'Low']);

    const recommendations = parsed.recommendations.map((rec, idx) => {
        if (!rec || typeof rec !== 'object') {
            throw new Error(`Recommendation #${idx + 1} is invalid.`);
        }
        const title = String(rec.title || '').trim();
        const difficulty = validDifficulties.has(rec.difficulty) ? rec.difficulty : 'Medium';
        const topic = String(rec.topic || '').trim();
        const url = String(rec.url || '').trim();
        const reason = String(rec.reason || '').trim();
        const targetSkill = String(rec.target_skill || rec.skill || topic).trim();
        const priority = validPriorities.has(rec.priority) ? rec.priority : 'Medium';

        if (!title || !topic || !reason || !/^https:\/\/leetcode\.com\/problems\/[a-z0-9-]+\/?$/i.test(url)) {
            throw new Error(`Recommendation #${idx + 1} ("${title}") has invalid fields or non-LeetCode URL.`);
        }

        return {
            title,
            difficulty,
            topic,
            url: url.endsWith('/') ? url : `${url}/`,
            reason,
            target_skill: targetSkill,
            priority,
        };
    });

    return {
        student_summary: parsed.student_summary.trim(),
        strengths: parsed.strengths.map((s) => String(s).trim()).filter(Boolean),
        weaknesses: parsed.weaknesses.map((w) => String(w).trim()).filter(Boolean),
        activity_assessment: parsed.activity_assessment.trim(),
        rating_assessment: parsed.rating_assessment.trim(),
        improvement_strategy: parsed.improvement_strategy.trim(),
        solved_history_note: 'Note: The connected Google Sheets track aggregate daily/contest counts without individual solved problem slugs, so duplicate avoidance against previously solved problems cannot be guaranteed.',
        recommendations,
    };
}

export async function analyzeStudentWithGroq(student, batchAverages) {
    if (!config.groqApiKey) {
        const err = new Error('GROQ_API_KEY is not configured in .env. Please add your Groq API key and restart the server.');
        err.statusCode = 503;
        throw err;
    }

    const diffTotal = student.dailyBreakdown.easy + student.dailyBreakdown.medium + student.dailyBreakdown.hard;
    const pct = (n) => (diffTotal > 0 ? Number(((n / diffTotal) * 100).toFixed(1)) : 0);
    const difficultyRatio = {
        easy_count: student.dailyBreakdown.easy,
        medium_count: student.dailyBreakdown.medium,
        hard_count: student.dailyBreakdown.hard,
        tracked_total: diffTotal,
        easy_pct: pct(student.dailyBreakdown.easy),
        medium_pct: pct(student.dailyBreakdown.medium),
        hard_pct: pct(student.dailyBreakdown.hard),
        ratio_string: `${student.dailyBreakdown.easy}:${student.dailyBreakdown.medium}:${student.dailyBreakdown.hard}`,
    };

    const performanceReport = {
        student_name: student.name,
        leetcode_handle: student.leetcodeId,
        total_lifetime_problems_solved: student.totalSolved,
        difficulty_ratio: difficultyRatio,
        current_rating: student.currentRating,
        rating_delta_across_contests: student.ratingDelta,
        peak_rating: student.peakRating,
        rating_history: student.ratingHistory,
        tracked_period_breakdown: student.dailyBreakdown,
        recent_7_days_solved: student.recent7dSolved,
        previous_7_days_solved: student.previous7dSolved,
        active_days_in_28_day_window: student.activeDays,
        current_streak_days: student.currentStreak,
        longest_streak_days: student.longestStreak,
        weekly_problem_solving_trend: student.weeklyTrend,
        contest_participation: {
            attended_count: student.contestsAttended,
            total_tracked_contests: student.contests.length,
            contests: student.contests,
        },
        batch_averages_comparison: batchAverages,
        classification: {
            label: student.classification.label,
            observed_facts: student.classification.observedFacts,
        },
    };

    const systemPrompt = `You are an experienced Competitive Programming & LeetCode Mentor analyzing a student's real performance data for a technical training organization.
Analyze the provided JSON performance report carefully and return ONLY a valid JSON object matching this exact schema:
{
  "student_summary": "2-3 sentence concise assessment citing total problems solved, Easy:Medium:Hard ratio, and current contest rating",
  "strengths": ["specific strength 1", "specific strength 2"],
  "weaknesses": ["specific weakness 1", "specific weakness 2"],
  "activity_assessment": "assessment of consistency, recent 7d vs prior 7d, streaks",
  "rating_assessment": "assessment of current contest rating, progression/stagnation, and contest participation",
  "improvement_strategy": "concrete, actionable 2-3 week training plan calibrated to the student's solved count, E:M:H ratio, and contest rating",
  "recommendations": [
    {
      "title": "Exact Real LeetCode Problem Title",
      "difficulty": "Easy" | "Medium" | "Hard",
      "topic": "Specific Algorithmic Topic (e.g. Sliding Window, Binary Search, DP, Graphs)",
      "url": "https://leetcode.com/problems/exact-slug/",
      "reason": "Clear trainer-facing reason citing the student's total solved count, Easy:Medium:Hard ratio, and current contest rating",
      "target_skill": "Specific skill targeted",
      "priority": "High" | "Medium" | "Low"
    }
  ]
}
CRITICAL RULES:
1. Base the 10 problem recommendations primarily on three core signals:
   (a) Total lifetime problems solved ("total_lifetime_problems_solved"),
   (b) The Easy : Medium : Hard ratio ("difficulty_ratio" counts & percentages), and
   (c) Current contest rating ("current_rating").
   Calibrate difficulty mix accordingly:
   - Rating < 1350 or low total solved (<100): emphasize foundational Easy-to-Medium bridge problems (e.g., 4 Easy, 5 Medium, 1 Hard).
   - Rating 1350–1500: emphasize core Mediums to correct Easy-heavy imbalances and build contest Q2/Q3 speed (e.g., 2 Easy, 6 Medium, 2 Hard).
   - Rating 1500–1650: emphasize harder Mediums and entry Hards for Q3/Q4 breakthroughs (e.g., 1 Easy, 6 Medium, 3 Hard).
   - Rating > 1650: emphasize challenging Mediums and Hard problems (e.g., 5 Medium, 5 Hard).
   Adjust further if "difficulty_ratio" shows an under-represented difficulty (e.g. very low Medium% or 0% Hard).
2. "recommendations" MUST contain EXACTLY 10 real, well-known LeetCode problems with exact matching https://leetcode.com/problems/<slug>/ URLs. Never invent fake problems or URLs.
3. Every recommendation's "reason" MUST help the trainer decide whether to select that problem for the student, explicitly referencing their solved volume, E:M:H ratio, or current contest rating.
4. Base every observation strictly on the numbers provided in the report.`;

    const response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${config.groqApiKey}`,
        },
        body: JSON.stringify({
            model: config.groqModel,
            temperature: 0.3,
            response_format: { type: 'json_object' },
            messages: [
                { role: 'system', content: systemPrompt },
                { role: 'user', content: JSON.stringify(performanceReport) },
            ],
        }),
    });

    if (!response.ok) {
        const errBody = await response.text();
        const err = new Error(`Groq API error (${response.status}): ${errBody}`);
        err.statusCode = 502;
        throw err;
    }

    const data = await response.json();
    const content = data?.choices?.[0]?.message?.content;
    if (!content) {
        throw new Error('Groq API returned an empty response.');
    }

    let parsed;
    try {
        parsed = JSON.parse(content);
    } catch {
        throw new Error('Groq API returned malformed JSON.');
    }

    return validateAiResponse(parsed);
}
