import { config } from './config.js';

export function resolveWhatsAppNumber(student) {
    if (student && student.phone) {
        const digits = String(student.phone).replace(/\D/g, '');
        if (digits.length === 10) return `91${digits}`;
        if (digits.length >= 11) return digits;
    }
    return config.whatsappDefaultNumber;
}

export function buildWhatsAppPayload(student, selectedProblems) {
    if (!Array.isArray(selectedProblems) || selectedProblems.length === 0) {
        const err = new Error('Please select at least one problem to suggest.');
        err.statusCode = 400;
        throw err;
    }

    const phone = resolveWhatsAppNumber(student);
    const problemLines = selectedProblems
        .map((p, idx) => `${idx + 1}. ${p.title} – ${p.difficulty}\n   ${p.url}`)
        .join('\n\n');

    const message = [
        `Hello ${student.name}!`,
        '',
        'Based on your recent LeetCode performance, we have identified some areas where focused practice can help improve your problem-solving skills and contest performance.',
        '',
        'Here are your personalized recommended problems:',
        '',
        problemLines,
        '',
        'Please try solving these problems independently and focus on understanding the underlying concepts.',
        '',
        'Keep practicing consistently. All the best!',
    ].join('\n');

    const whatsappUrl = `https://wa.me/${phone}?text=${encodeURIComponent(message)}`;

    return {
        phone,
        usedFallbackNumber: !student.phone,
        selectedCount: selectedProblems.length,
        message,
        whatsappUrl,
    };
}
