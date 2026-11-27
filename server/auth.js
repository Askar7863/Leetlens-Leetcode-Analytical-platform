import crypto from 'crypto';
import { config } from './config.js';

export function verifyPassword(password, storedHash) {
    if (!password || !storedHash || !storedHash.includes(':')) return false;
    const [salt, expectedHex] = storedHash.split(':');
    const derived = crypto.scryptSync(password, salt, 64);
    const expected = Buffer.from(expectedHex, 'hex');
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
}

export function createToken(payload) {
    const body = {
        ...payload,
        iat: Date.now(),
        exp: Date.now() + config.tokenTtlMs,
    };
    const encoded = Buffer.from(JSON.stringify(body)).toString('base64url');
    const signature = crypto
        .createHmac('sha256', config.authSecret)
        .update(encoded)
        .digest('base64url');
    return `${encoded}.${signature}`;
}

export function verifyToken(token) {
    if (!token || typeof token !== 'string' || !token.includes('.')) return null;
    const [encoded, sig] = token.split('.');
    const expectedSig = crypto
        .createHmac('sha256', config.authSecret)
        .update(encoded)
        .digest('base64url');

    const sigBuf = Buffer.from(sig);
    const expectedBuf = Buffer.from(expectedSig);
    if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
        return null;
    }

    try {
        const payload = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8'));
        if (!payload.exp || Date.now() > payload.exp) return null;
        return payload;
    } catch {
        return null;
    }
}

export function requireAuth(req, res, next) {
    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;
    const user = verifyToken(token);
    if (!user) {
        return res.status(401).json({ error: 'Authentication required. Please log in.' });
    }
    req.user = user;
    next();
}

export function handleLogin(req, res) {
    const { email, password } = req.body || {};
    const normalizedEmail = (email || '').trim().toLowerCase();

    if (!normalizedEmail || !password) {
        return res.status(400).json({ error: 'Email and password are required.' });
    }

    const emailMatch = normalizedEmail === config.trainerEmail;
    const passMatch = verifyPassword(password, config.trainerPasswordHash);

    if (!emailMatch || !passMatch) {
        return res.status(401).json({ error: 'Invalid email or password.' });
    }

    const user = {
        email: config.trainerEmail,
        name: config.trainerName,
        role: 'Trainer',
    };
    const token = createToken(user);

    return res.json({
        token,
        user,
        expiresAt: new Date(Date.now() + config.tokenTtlMs).toISOString(),
    });
}

export function handleMe(req, res) {
    return res.json({
        user: {
            email: req.user.email,
            name: req.user.name,
            role: req.user.role,
        },
    });
}

export function handleLogout(_req, res) {
    return res.json({ ok: true });
}
