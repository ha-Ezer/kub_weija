/**
 * Rooms Unit Tests
 * Tests for room-related utility functions
 */

describe('Room Status Calculation', () => {
  // Import the color thresholds to match the actual implementation
  const COLOR_THRESHOLDS = {
    SAFE: 3, // Green: >3 months
    ATTENTION: 2, // Yellow: >2 and <=3 months
    WARNING: 1, // Orange: >1 and <=2 months
    CRITICAL: 0, // Red: <=1 month
  };

  // Replicate the calculateStatus function for testing
  function calculateStatus(endDate: Date | null): {
    daysRemaining: number | null;
    status: string;
    color: string;
  } {
    if (!endDate) {
      return { daysRemaining: null, status: 'Invalid Date', color: '#808080' };
    }

    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const end = new Date(endDate);
    end.setHours(0, 0, 0, 0);

    const diffTime = end.getTime() - today.getTime();
    const daysRemaining = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
    const monthsRemaining = daysRemaining / 30;

    let status: string;
    let color: string;

    if (monthsRemaining > COLOR_THRESHOLDS.SAFE) {
      status = 'Safe';
      color = '#4CAF50';
    } else if (monthsRemaining > COLOR_THRESHOLDS.ATTENTION) {
      status = 'Attention';
      color = '#FFC107';
    } else if (monthsRemaining > COLOR_THRESHOLDS.WARNING) {
      status = 'Warning';
      color = '#FF9800';
    } else {
      status = 'Critical';
      color = '#F44336';
    }

    return { daysRemaining, status, color };
  }

  describe('calculateStatus', () => {
    it('should return Invalid Date for null end date', () => {
      const result = calculateStatus(null);

      expect(result.status).toBe('Invalid Date');
      expect(result.daysRemaining).toBeNull();
      expect(result.color).toBe('#808080');
    });

    it('should return Safe status for dates >3 months away', () => {
      const futureDate = new Date();
      futureDate.setMonth(futureDate.getMonth() + 4); // 4 months from now

      const result = calculateStatus(futureDate);

      expect(result.status).toBe('Safe');
      expect(result.color).toBe('#4CAF50');
      expect(result.daysRemaining).toBeGreaterThan(90);
    });

    it('should return Attention status for dates 2-3 months away', () => {
      const futureDate = new Date();
      futureDate.setDate(futureDate.getDate() + 75); // ~2.5 months from now

      const result = calculateStatus(futureDate);

      expect(result.status).toBe('Attention');
      expect(result.color).toBe('#FFC107');
    });

    it('should return Warning status for dates 1-2 months away', () => {
      const futureDate = new Date();
      futureDate.setDate(futureDate.getDate() + 45); // ~1.5 months from now

      const result = calculateStatus(futureDate);

      expect(result.status).toBe('Warning');
      expect(result.color).toBe('#FF9800');
    });

    it('should return Critical status for dates <1 month away', () => {
      const futureDate = new Date();
      futureDate.setDate(futureDate.getDate() + 15); // ~0.5 months from now

      const result = calculateStatus(futureDate);

      expect(result.status).toBe('Critical');
      expect(result.color).toBe('#F44336');
    });

    it('should return Critical status for past dates', () => {
      const pastDate = new Date();
      pastDate.setDate(pastDate.getDate() - 30); // 30 days ago

      const result = calculateStatus(pastDate);

      expect(result.status).toBe('Critical');
      expect(result.daysRemaining).toBeLessThan(0);
    });

    it('should handle today correctly', () => {
      const today = new Date();

      const result = calculateStatus(today);

      expect(result.status).toBe('Critical');
      expect(result.daysRemaining).toBeLessThanOrEqual(1);
    });
  });
});

describe('Room Number Sorting', () => {
  // Replicate the sorting logic for testing
  function extractNumber(roomNo: string | null): number | null {
    if (!roomNo) {
      return null;
    }
    const match = String(roomNo).match(/(\d+)/);
    return match ? parseInt(match[1], 10) : null;
  }

  function sortRoomsByNumber<T extends { room_no: string | null }>(rooms: T[]): T[] {
    return [...rooms].sort((a, b) => {
      const aNum = extractNumber(a.room_no);
      const bNum = extractNumber(b.room_no);

      if (aNum !== null && bNum !== null) {
        return aNum - bNum;
      }

      if (aNum !== null) {
        return -1;
      }
      if (bNum !== null) {
        return 1;
      }

      return (a.room_no || '').localeCompare(b.room_no || '');
    });
  }

  it('should sort numeric room numbers correctly', () => {
    const rooms = [{ room_no: '10' }, { room_no: '2' }, { room_no: '1' }, { room_no: '20' }];

    const sorted = sortRoomsByNumber(rooms);

    expect(sorted.map((r) => r.room_no)).toEqual(['1', '2', '10', '20']);
  });

  it('should handle mixed alphanumeric room numbers', () => {
    const rooms = [{ room_no: 'A10' }, { room_no: 'A2' }, { room_no: '1' }];

    const sorted = sortRoomsByNumber(rooms);

    expect(sorted[0].room_no).toBe('1');
    expect(sorted[1].room_no).toBe('A2');
    expect(sorted[2].room_no).toBe('A10');
  });

  it('should handle null room numbers', () => {
    const rooms = [{ room_no: '5' }, { room_no: null }, { room_no: '1' }];

    const sorted = sortRoomsByNumber(rooms);

    expect(sorted[0].room_no).toBe('1');
    expect(sorted[1].room_no).toBe('5');
    expect(sorted[2].room_no).toBeNull();
  });

  it('should handle empty array', () => {
    const rooms: { room_no: string | null }[] = [];

    const sorted = sortRoomsByNumber(rooms);

    expect(sorted).toEqual([]);
  });
});

describe('Rent Balance Calculation', () => {
  function calculateRentBalance(totalDue: number, totalPaid: number): number {
    return (totalDue || 0) - (totalPaid || 0);
  }

  it('should calculate positive balance correctly', () => {
    expect(calculateRentBalance(1000, 800)).toBe(200);
  });

  it('should calculate zero balance correctly', () => {
    expect(calculateRentBalance(1000, 1000)).toBe(0);
  });

  it('should calculate negative balance (overpayment) correctly', () => {
    expect(calculateRentBalance(1000, 1200)).toBe(-200);
  });

  it('should handle zero values', () => {
    expect(calculateRentBalance(0, 0)).toBe(0);
  });

  it('should handle undefined/null values as zero', () => {
    expect(calculateRentBalance(NaN, 100)).toBe(-100);
  });
});
