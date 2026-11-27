import {
  validateTaskTitle,
  validateTaskDescription,
  validateTaskStatusTransition,
  validateEmail,
  validateUserName,
  BusinessRuleError,
} from '../businessRules';

describe('Business Rules', () => {
  describe('validateTaskTitle', () => {
    it('should accept valid titles', () => {
      expect(() => validateTaskTitle('Valid Title')).not.toThrow();
      expect(() => validateTaskTitle('A')).not.toThrow();
      expect(() => validateTaskTitle('Title with spaces and symbols!@#')).not.toThrow();
    });

    it('should reject empty titles', () => {
      expect(() => validateTaskTitle('')).toThrow(BusinessRuleError);
      expect(() => validateTaskTitle('')).toThrow('Task title cannot be empty');
    });

    it('should reject whitespace-only titles', () => {
      expect(() => validateTaskTitle('   ')).toThrow(BusinessRuleError);
      expect(() => validateTaskTitle('   ')).toThrow('Task title cannot be empty');
    });

    it('should reject titles exceeding 200 characters', () => {
      const longTitle = 'a'.repeat(201);
      expect(() => validateTaskTitle(longTitle)).toThrow(BusinessRuleError);
      expect(() => validateTaskTitle(longTitle)).toThrow(
        'Task title cannot exceed 200 characters'
      );
    });

    it('should accept titles of exactly 200 characters', () => {
      const title = 'a'.repeat(200);
      expect(() => validateTaskTitle(title)).not.toThrow();
    });
  });

  describe('validateTaskDescription', () => {
    it('should accept valid descriptions', () => {
      expect(() => validateTaskDescription('Valid description')).not.toThrow();
      expect(() => validateTaskDescription('')).not.toThrow();
    });

    it('should reject descriptions exceeding 2000 characters', () => {
      const longDesc = 'a'.repeat(2001);
      expect(() => validateTaskDescription(longDesc)).toThrow(BusinessRuleError);
      expect(() => validateTaskDescription(longDesc)).toThrow(
        'Task description cannot exceed 2000 characters'
      );
    });

    it('should accept descriptions of exactly 2000 characters', () => {
      const desc = 'a'.repeat(2000);
      expect(() => validateTaskDescription(desc)).not.toThrow();
    });
  });

  describe('validateTaskStatusTransition', () => {
    it('should allow pending to in_progress', () => {
      expect(() => validateTaskStatusTransition('pending', 'in_progress')).not.toThrow();
    });

    it('should allow pending to cancelled', () => {
      expect(() => validateTaskStatusTransition('pending', 'cancelled')).not.toThrow();
    });

    it('should allow in_progress to completed', () => {
      expect(() => validateTaskStatusTransition('in_progress', 'completed')).not.toThrow();
    });

    it('should allow in_progress to cancelled', () => {
      expect(() => validateTaskStatusTransition('in_progress', 'cancelled')).not.toThrow();
    });

    it('should reject completed to any status', () => {
      expect(() => validateTaskStatusTransition('completed', 'pending')).toThrow(BusinessRuleError);
      expect(() => validateTaskStatusTransition('completed', 'in_progress')).toThrow(BusinessRuleError);
      expect(() => validateTaskStatusTransition('completed', 'cancelled')).toThrow(BusinessRuleError);
    });

    it('should reject cancelled to any status', () => {
      expect(() => validateTaskStatusTransition('cancelled', 'pending')).toThrow(BusinessRuleError);
      expect(() => validateTaskStatusTransition('cancelled', 'in_progress')).toThrow(BusinessRuleError);
      expect(() => validateTaskStatusTransition('cancelled', 'completed')).toThrow(BusinessRuleError);
    });

    it('should reject pending to completed', () => {
      expect(() => validateTaskStatusTransition('pending', 'completed')).toThrow(BusinessRuleError);
    });

    it('should reject in_progress to pending', () => {
      expect(() => validateTaskStatusTransition('in_progress', 'pending')).toThrow(BusinessRuleError);
    });

    it('should include descriptive error message', () => {
      expect(() => validateTaskStatusTransition('completed', 'pending')).toThrow(
        "Invalid status transition from 'completed' to 'pending'"
      );
    });
  });

  describe('validateEmail', () => {
    it('should accept valid emails', () => {
      expect(() => validateEmail('user@example.com')).not.toThrow();
      expect(() => validateEmail('user.name@domain.co')).not.toThrow();
      expect(() => validateEmail('user+tag@example.com')).not.toThrow();
    });

    it('should reject invalid emails', () => {
      expect(() => validateEmail('')).toThrow(BusinessRuleError);
      expect(() => validateEmail('invalid')).toThrow(BusinessRuleError);
      expect(() => validateEmail('@example.com')).toThrow(BusinessRuleError);
      expect(() => validateEmail('user@')).toThrow(BusinessRuleError);
      expect(() => validateEmail('user@example')).toThrow(BusinessRuleError);
      expect(() => validateEmail('user @example.com')).toThrow(BusinessRuleError);
    });

    it('should throw BusinessRuleError with correct message', () => {
      expect(() => validateEmail('invalid')).toThrow('Invalid email format');
    });
  });

  describe('validateUserName', () => {
    it('should accept valid names', () => {
      expect(() => validateUserName('John Doe')).not.toThrow();
      expect(() => validateUserName('A')).not.toThrow();
    });

    it('should reject empty names', () => {
      expect(() => validateUserName('')).toThrow(BusinessRuleError);
      expect(() => validateUserName('')).toThrow('User name cannot be empty');
    });

    it('should reject whitespace-only names', () => {
      expect(() => validateUserName('   ')).toThrow(BusinessRuleError);
    });

    it('should reject names exceeding 100 characters', () => {
      const longName = 'a'.repeat(101);
      expect(() => validateUserName(longName)).toThrow(BusinessRuleError);
      expect(() => validateUserName(longName)).toThrow(
        'User name cannot exceed 100 characters'
      );
    });

    it('should accept names of exactly 100 characters', () => {
      const name = 'a'.repeat(100);
      expect(() => validateUserName(name)).not.toThrow();
    });
  });
});
