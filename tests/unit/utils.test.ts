/**
 * Utility Functions Unit Tests
 */

describe('Input Validation', () => {
  describe('Email Validation', () => {
    function isValidEmail(email: string): boolean {
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      return emailRegex.test(email);
    }

    it('should accept valid email addresses', () => {
      expect(isValidEmail('test@example.com')).toBe(true);
      expect(isValidEmail('user.name@domain.org')).toBe(true);
      expect(isValidEmail('user+tag@domain.co.uk')).toBe(true);
    });

    it('should reject invalid email addresses', () => {
      expect(isValidEmail('')).toBe(false);
      expect(isValidEmail('invalid')).toBe(false);
      expect(isValidEmail('@domain.com')).toBe(false);
      expect(isValidEmail('user@')).toBe(false);
      expect(isValidEmail('user@domain')).toBe(false);
    });
  });

  describe('Password Validation', () => {
    function isValidPassword(password: string): { valid: boolean; message?: string } {
      if (!password) {
        return { valid: false, message: 'Password is required' };
      }
      if (password.length < 8) {
        return { valid: false, message: 'Password must be at least 8 characters' };
      }
      return { valid: true };
    }

    it('should accept valid passwords', () => {
      expect(isValidPassword('password123')).toEqual({ valid: true });
      expect(isValidPassword('12345678')).toEqual({ valid: true });
      expect(isValidPassword('verylongpassword')).toEqual({ valid: true });
    });

    it('should reject short passwords', () => {
      const result = isValidPassword('short');
      expect(result.valid).toBe(false);
      expect(result.message).toContain('8 characters');
    });

    it('should reject empty passwords', () => {
      const result = isValidPassword('');
      expect(result.valid).toBe(false);
      expect(result.message).toContain('required');
    });
  });
});

describe('Date Formatting', () => {
  function formatDateForInput(dateStr: string | null): string {
    if (!dateStr) {
      return '';
    }
    const date = new Date(dateStr);
    return date.toISOString().split('T')[0];
  }

  function formatDateForDisplay(dateStr: string | null): string {
    if (!dateStr) {
      return '-';
    }
    const date = new Date(dateStr);
    return date.toLocaleDateString('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  }

  describe('formatDateForInput', () => {
    it('should format date for HTML input', () => {
      expect(formatDateForInput('2025-12-25T00:00:00Z')).toBe('2025-12-25');
    });

    it('should handle null/empty dates', () => {
      expect(formatDateForInput(null)).toBe('');
      expect(formatDateForInput('')).toBe('');
    });
  });

  describe('formatDateForDisplay', () => {
    it('should format date for display', () => {
      const result = formatDateForDisplay('2025-12-25T00:00:00Z');
      expect(result).toMatch(/25.*Dec.*2025/);
    });

    it('should handle null/empty dates', () => {
      expect(formatDateForDisplay(null)).toBe('-');
    });
  });
});

describe('Currency Formatting', () => {
  function formatCurrency(amount: number | string | null): string {
    const num = parseFloat(String(amount)) || 0;
    return num.toLocaleString('en-GH', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
  }

  it('should format positive numbers', () => {
    expect(formatCurrency(1000)).toMatch(/1[,.]000\.00/);
  });

  it('should format decimals', () => {
    expect(formatCurrency(1234.56)).toMatch(/1[,.]234\.56/);
  });

  it('should handle zero', () => {
    expect(formatCurrency(0)).toBe('0.00');
  });

  it('should handle null/undefined', () => {
    expect(formatCurrency(null)).toBe('0.00');
  });

  it('should handle string numbers', () => {
    expect(formatCurrency('500.5')).toMatch(/500\.50/);
  });
});

describe('HTML Escaping', () => {
  function escapeHtml(text: string | null): string {
    if (!text) {
      return '';
    }
    const div = { textContent: '', innerHTML: '' };
    div.textContent = text;
    // Simulate browser behavior
    return text
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  it('should escape HTML special characters', () => {
    expect(escapeHtml('<script>alert("xss")</script>')).toBe(
      '&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt;'
    );
  });

  it('should escape ampersands', () => {
    expect(escapeHtml('Tom & Jerry')).toBe('Tom &amp; Jerry');
  });

  it('should handle null/empty strings', () => {
    expect(escapeHtml(null)).toBe('');
    expect(escapeHtml('')).toBe('');
  });

  it('should not modify safe strings', () => {
    expect(escapeHtml('Hello World')).toBe('Hello World');
  });
});

describe('CSV Escaping', () => {
  function escapeCSV(value: unknown): string {
    if (value === null || value === undefined) {
      return '';
    }
    const str = String(value);
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  }

  it('should not escape simple values', () => {
    expect(escapeCSV('hello')).toBe('hello');
    expect(escapeCSV(123)).toBe('123');
  });

  it('should escape values with commas', () => {
    expect(escapeCSV('hello, world')).toBe('"hello, world"');
  });

  it('should escape values with quotes', () => {
    expect(escapeCSV('say "hello"')).toBe('"say ""hello"""');
  });

  it('should escape values with newlines', () => {
    expect(escapeCSV('line1\nline2')).toBe('"line1\nline2"');
  });

  it('should handle null/undefined', () => {
    expect(escapeCSV(null)).toBe('');
    expect(escapeCSV(undefined)).toBe('');
  });
});
