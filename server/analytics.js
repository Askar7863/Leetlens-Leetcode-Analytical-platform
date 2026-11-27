function filterStudents(students, filters = {}) {
    const search = (filters.search || '').trim().toLowerCase();
    const activity = filters.activity || 'all';
    const performance = filters.performance || 'all';
    const contestParticipation = filters.contestParticipation || 'all';
    const ratingMin = filters.ratingMin !== undefined && filters.ratingMin !== '' ? Number(filters.ratingMin) : null;
    const ratingMax = filters.ratingMax !== undefined && filters.ratingMax !== '' ? Number(filters.ratingMax) : null;

    return students.filter((s) => {
        if (search) {
            const matchName = s.name.toLowerCase().includes(search);
            const matchId = s.leetcodeId.toLowerCase().includes(search);
            if (!matchName && !matchId) return false;
        }
        if (activity === 'active' && !s.isActive) return false;
        if (activity === 'inactive' && s.isActive) return false;

        if (performance === 'high' && s.totalSolved < 300) return false;
        if (performance === 'medium' && (s.totalSolved < 100 || s.totalSolved >= 300)) return false;
        if (performance === 'low' && s.totalSolved >= 100) return false;

        if (contestParticipation === 'consistent' && s.contestsAttended < 4) return false;
        if (contestParticipation === 'occasional' && (s.contestsAttended < 1 || s.contestsAttended >= 4)) return false;
        if (contestParticipation === 'none' && s.contestsAttended > 0) return false;

        if (ratingMin !== null && (s.currentRating === null || s.currentRating < ratingMin)) return false;
        if (ratingMax !== null && (s.currentRating === null || s.currentRating > ratingMax)) return false;

        return true;
    });
}

function getDateSliceIndices(trackedDates, dateStart, dateEnd) {
    if (!trackedDates.length) return { startIdx: 0, endIdx: -1 };
    let startIdx = dateStart ? trackedDates.indexOf(dateStart) : 0;
    let endIdx = dateEnd ? trackedDates.indexOf(dateEnd) : trackedDates.length - 1;
    if (startIdx === -1) startIdx = 0;
    if (endIdx === -1) endIdx = trackedDates.length - 1;
    if (startIdx > endIdx) [startIdx, endIdx] = [endIdx, startIdx];
    return { startIdx, endIdx };
}

export function computeBatchAverages(students) {
    const count = students.length || 1;
    const rated = students.filter((s) => s.currentRating !== null);
    const avgSolved = students.reduce((sum, s) => sum + s.totalSolved, 0) / count;
    const avgEasy = students.reduce((sum, s) => sum + s.dailyBreakdown.easy, 0) / count;
    const avgMedium = students.reduce((sum, s) => sum + s.dailyBreakdown.medium, 0) / count;
    const avgHard = students.reduce((sum, s) => sum + s.dailyBreakdown.hard, 0) / count;
    const avgTrackedTotal = students.reduce((sum, s) => sum + s.dailyBreakdown.total, 0) / count;
    const avgRating = rated.length ? rated.reduce((sum, s) => sum + s.currentRating, 0) / rated.length : 0;
    const avgContests = students.reduce((sum, s) => sum + s.contestsAttended, 0) / count;
    const avgActiveDays = students.reduce((sum, s) => sum + s.activeDays, 0) / count;

    return {
        avgSolved: Number(avgSolved.toFixed(1)),
        avgEasy: Number(avgEasy.toFixed(1)),
        avgMedium: Number(avgMedium.toFixed(1)),
        avgHard: Number(avgHard.toFixed(1)),
        avgTrackedTotal: Number(avgTrackedTotal.toFixed(1)),
        avgRating: Number(avgRating.toFixed(1)),
        avgContests: Number(avgContests.toFixed(1)),
        avgActiveDays: Number(avgActiveDays.toFixed(1)),
    };
}

export function computeOverviewAnalytics(dataset, filters = {}) {
    const { students, meta, syncedAt } = dataset;
    const filtered = filterStudents(students, filters);
    const { startIdx, endIdx } = getDateSliceIndices(meta.trackedDates, filters.dateStart, filters.dateEnd);
    const activeDates = endIdx >= startIdx ? meta.trackedDates.slice(startIdx, endIdx + 1) : [];

    // KPI metrics
    const totalStudents = filtered.length;
    const activeStudents = filtered.filter((s) => s.isActive).length;
    const inactiveStudents = filtered.filter((s) => s.hasDailyData && !s.isActive).length;
    const missingDailyStudents = filtered.filter((s) => !s.hasDailyData).length;

    const totalLifetimeSolved = filtered.reduce((sum, s) => sum + s.totalSolved, 0);

    let totalEasy = 0;
    let totalMedium = 0;
    let totalHard = 0;
    let totalTrackedSolves = 0;

    const dailyTrendMap = activeDates.map((date) => ({ date, easy: 0, medium: 0, hard: 0, total: 0 }));

    for (const s of filtered) {
        for (let i = 0; i < activeDates.length; i++) {
            const day = s.dailyHistory[startIdx + i];
            if (!day) continue;
            totalEasy += day.easy;
            totalMedium += day.medium;
            totalHard += day.hard;
            totalTrackedSolves += day.total;
            dailyTrendMap[i].easy += day.easy;
            dailyTrendMap[i].medium += day.medium;
            dailyTrendMap[i].hard += day.hard;
            dailyTrendMap[i].total += day.total;
        }
    }

    const ratedStudents = filtered.filter((s) => s.currentRating !== null);
    const avgRating = ratedStudents.length
        ? Number((ratedStudents.reduce((sum, s) => sum + s.currentRating, 0) / ratedStudents.length).toFixed(1))
        : 0;

    const totalContestParticipations = filtered.reduce((sum, s) => sum + s.contestsAttended, 0);
    const improvingRatingStudents = filtered.filter((s) => s.ratingDelta > 0).length;

    // 3. Student Performance Distribution (Histogram of totalSolved)
    const solvedBuckets = [
        { label: '0 - 99', min: 0, max: 99, count: 0 },
        { label: '100 - 199', min: 100, max: 199, count: 0 },
        { label: '200 - 299', min: 200, max: 299, count: 0 },
        { label: '300 - 399', min: 300, max: 399, count: 0 },
        { label: '400 - 499', min: 400, max: 499, count: 0 },
        { label: '500+', min: 500, max: Infinity, count: 0 },
    ];
    for (const s of filtered) {
        const b = solvedBuckets.find((bucket) => s.totalSolved >= bucket.min && s.totalSolved <= bucket.max);
        if (b) b.count += 1;
    }

    // 4. Top 10 Performing Students by unique problems solved
    const top10Solved = [...filtered]
        .sort((a, b) => b.totalSolved - a.totalSolved)
        .slice(0, 10)
        .map((s) => ({
            id: s.id,
            name: s.name,
            leetcodeId: s.leetcodeId,
            totalSolved: s.totalSolved,
            currentRating: s.currentRating,
        }));

    // 6. Performance by Difficulty across tiers
    const tierGroups = [
        { label: 'High (300+ Solved)', filter: (s) => s.totalSolved >= 300 },
        { label: 'Mid (100-299 Solved)', filter: (s) => s.totalSolved >= 100 && s.totalSolved < 300 },
        { label: 'Starter (<100 Solved)', filter: (s) => s.totalSolved < 100 },
    ];
    const performanceByDifficulty = tierGroups.map((group) => {
        const members = filtered.filter(group.filter);
        const count = members.length || 1;
        return {
            group: group.label,
            studentCount: members.length,
            avgEasy: Number((members.reduce((sum, s) => sum + s.dailyBreakdown.easy, 0) / count).toFixed(1)),
            avgMedium: Number((members.reduce((sum, s) => sum + s.dailyBreakdown.medium, 0) / count).toFixed(1)),
            avgHard: Number((members.reduce((sum, s) => sum + s.dailyBreakdown.hard, 0) / count).toFixed(1)),
        };
    });

    // Data-driven Insights
    const insights = [];
    if (totalStudents > 0) {
        const activePct = ((activeStudents / totalStudents) * 100).toFixed(1);
        insights.push({
            type: activeStudents / totalStudents >= 0.5 ? 'positive' : 'warning',
            title: 'Recent Batch Activity',
            detail: `${activeStudents} of ${totalStudents} students (${activePct}%) recorded at least 1 solve in the last ${meta.activityWindowDays} tracked days.`,
        });

        const medHardSolvers = filtered.filter((s) => s.dailyBreakdown.medium + s.dailyBreakdown.hard > 0).length;
        const medHardPct = ((medHardSolvers / totalStudents) * 100).toFixed(1);
        const medHardShare = totalTrackedSolves > 0 ? (((totalMedium + totalHard) / totalTrackedSolves) * 100).toFixed(1) : '0.0';
        insights.push({
            type: Number(medHardShare) >= 45 ? 'positive' : 'info',
            title: 'Medium & Hard Problem Engagement',
            detail: `${medHardSolvers} students (${medHardPct}%) solved Medium/Hard problems during the tracked window, accounting for ${medHardShare}% of ${totalTrackedSolves} tracked solves.`,
        });

        const improvingPct = ratedStudents.length ? ((improvingRatingStudents / ratedStudents.length) * 100).toFixed(1) : '0.0';
        insights.push({
            type: 'info',
            title: 'Contest Rating Trajectory',
            detail: `${improvingRatingStudents} of ${ratedStudents.length} rated students (${improvingPct}%) improved their rating from ${meta.contestRatingContests[0] || 'initial'} to ${meta.contestRatingContests[meta.contestRatingContests.length - 1] || 'latest'}.`,
        });

        const declining = filtered.filter((s) => s.previous7dSolved >= 3 && s.recent7dSolved === 0).length;
        insights.push({
            type: declining > 0 ? 'warning' : 'positive',
            title: 'Activity Drop-off Monitoring',
            detail: `${declining} students who solved 3+ problems in the prior 7-day window recorded 0 solves in the most recent 7 days.`,
        });

        const consistentContestants = filtered.filter((s) => s.contestsAttended >= 4).length;
        const zeroContestants = filtered.filter((s) => s.contestsAttended === 0).length;
        insights.push({
            type: zeroContestants > totalStudents * 0.4 ? 'warning' : 'info',
            title: 'Contest Participation Gap',
            detail: `${consistentContestants} students attended 4+ of ${meta.contestTrackerContests.length} tracked contests, while ${zeroContestants} students attended 0.`,
        });
    }

    return {
        syncedAt,
        meta,
        kpis: {
            totalRegisteredStudents: totalStudents,
            activeStudents,
            inactiveStudents,
            missingDailyStudents,
            totalProblemsSolved: totalLifetimeSolved,
            totalTrackedPeriodSolved: totalTrackedSolves,
            totalEasySolved: totalEasy,
            totalMediumSolved: totalMedium,
            totalHardSolved: totalHard,
            averageRating: avgRating,
            totalContestParticipations,
            studentsImprovingRating: improvingRatingStudents,
        },
        charts: {
            difficultyDistribution: {
                easy: totalEasy,
                medium: totalMedium,
                hard: totalHard,
                total: totalTrackedSolves,
            },
            dailyTrend: dailyTrendMap,
            performanceDistribution: solvedBuckets,
            topPerformingStudents: top10Solved,
            activityDistribution: {
                active: activeStudents,
                inactive: inactiveStudents,
                missing: missingDailyStudents,
            },
            performanceByDifficulty,
        },
        insights,
    };
}

export function computeContestAnalytics(dataset, filters = {}) {
    const { students, meta } = dataset;
    const filtered = filterStudents(students, filters);

    // 1. Contest Participation Trend (from Contest-Tracker contest columns)
    const contestParticipationTrend = meta.contestTrackerContests.map((contestName) => {
        let participants = 0;
        let totalSolvedInContest = 0;
        for (const s of filtered) {
            const c = s.contests.find((item) => item.name === contestName);
            if (c && c.attended) {
                participants += 1;
                totalSolvedInContest += c.solved;
            }
        }
        return {
            contest: contestName,
            participants,
            avgSolved: participants > 0 ? Number((totalSolvedInContest / participants).toFixed(2)) : 0,
        };
    });

    // 2. Rating Progression (batch average per contest from Contest-Rating)
    const ratingProgression = meta.contestRatingContests.map((contestName) => {
        const ratings = [];
        for (const s of filtered) {
            const entry = s.ratingHistory.find((r) => r.contest === contestName);
            if (entry) ratings.push(entry.rating);
        }
        const avg = ratings.length ? Number((ratings.reduce((a, b) => a + b, 0) / ratings.length).toFixed(1)) : null;
        return {
            contest: contestName,
            averageRating: avg,
            ratedCount: ratings.length,
        };
    });

    // 3. Rating Distribution Histogram
    const ratingBuckets = [
        { label: '< 1300', min: -Infinity, max: 1299.99, count: 0 },
        { label: '1300 - 1399', min: 1300, max: 1399.99, count: 0 },
        { label: '1400 - 1499', min: 1400, max: 1499.99, count: 0 },
        { label: '1500 - 1599', min: 1500, max: 1599.99, count: 0 },
        { label: '1600 - 1699', min: 1600, max: 1699.99, count: 0 },
        { label: '1700+', min: 1700, max: Infinity, count: 0 },
    ];
    for (const s of filtered) {
        if (s.currentRating === null) continue;
        const b = ratingBuckets.find((bucket) => s.currentRating >= bucket.min && s.currentRating <= bucket.max);
        if (b) b.count += 1;
    }

    // 4. Top Contest Performers Leaderboard
    const topContestPerformers = [...filtered]
        .filter((s) => s.currentRating !== null)
        .sort((a, b) => b.currentRating - a.currentRating)
        .slice(0, 15)
        .map((s, idx) => ({
            rank: idx + 1,
            id: s.id,
            name: s.name,
            leetcodeId: s.leetcodeId,
            currentRating: s.currentRating,
            ratingDelta: s.ratingDelta,
            contestsAttended: s.contestsAttended,
            totalSolved: s.totalSolved,
        }));

    // 5. Contest Participation Comparison
    const consistent = filtered.filter((s) => s.contestsAttended >= 4).length;
    const occasional = filtered.filter((s) => s.contestsAttended >= 1 && s.contestsAttended < 4).length;
    const nonParticipant = filtered.filter((s) => s.contestsAttended === 0).length;

    return {
        contestParticipationTrend,
        ratingProgression,
        ratingDistribution: ratingBuckets,
        topContestPerformers,
        participationComparison: {
            consistent,
            occasional,
            nonParticipant,
            totalContestsTracked: meta.contestTrackerContests.length,
        },
    };
}

export function computeStudentAnalytics(dataset, studentId) {
    const student = dataset.students.find((s) => s.id === studentId);
    if (!student) return null;

    const batchAverages = computeBatchAverages(dataset.students);
    return {
        student,
        batchAverages,
        meta: dataset.meta,
        syncedAt: dataset.syncedAt,
    };
}
