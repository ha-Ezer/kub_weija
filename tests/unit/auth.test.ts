/**
 * Authentication Unit Tests
 */

import { generateToken, verifyToken, JWTPayload } from '../../server/middleware/auth.js';

describe('Authentication Middleware', () => {
  const testPayload: JWTPayload = {
    userId: 1,
    email: 'test@example.com',
    isAdmin: true,
  };

  describe('generateToken', () => {
    it('should generate a valid JWT token', () => {
      const token = generateToken(testPayload);

      expect(token).toBeDefined();
      expect(typeof token).toBe('string');
      expect(token.split('.')).toHaveLength(3); // JWT has 3 parts
    });

    it('should generate different tokens for different payloads', () => {
      const token1 = generateToken(testPayload);
      const token2 = generateToken({ ...testPayload, userId: 2 });

      expect(token1).not.toBe(token2);
    });
  });

  describe('verifyToken', () => {
    it('should verify a valid token and return payload', () => {
      const token = generateToken(testPayload);
      const decoded = verifyToken(token);

      expect(decoded).not.toBeNull();
      expect(decoded?.userId).toBe(testPayload.userId);
      expect(decoded?.email).toBe(testPayload.email);
      expect(decoded?.isAdmin).toBe(testPayload.isAdmin);
    });

    it('should return null for an invalid token', () => {
      const decoded = verifyToken('invalid-token');

      expect(decoded).toBeNull();
    });

    it('should return null for a malformed token', () => {
      const decoded = verifyToken('a.b.c');

      expect(decoded).toBeNull();
    });

    it('should return null for an empty token', () => {
      const decoded = verifyToken('');

      expect(decoded).toBeNull();
    });
  });

  describe('Token expiration', () => {
    it('should include expiration claim in token', () => {
      const token = generateToken(testPayload);
      const parts = token.split('.');
      const payload = JSON.parse(Buffer.from(parts[1], 'base64').toString());

      expect(payload.exp).toBeDefined();
      expect(payload.iat).toBeDefined();
      // Token should expire in the future
      expect(payload.exp).toBeGreaterThan(payload.iat);
    });
  });
});
