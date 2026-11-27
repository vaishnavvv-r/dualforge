import { Task, TaskStatus } from './entities';

export class BusinessRuleError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'BusinessRuleError';
  }
}

export function validateTaskTitle(title: string): void {
  if (!title || title.trim().length === 0) {
    throw new BusinessRuleError('Task title cannot be empty');
  }
  if (title.length > 200) {
    throw new BusinessRuleError('Task title cannot exceed 200 characters');
  }
}

export function validateTaskDescription(description: string): void {
  if (description.length > 2000) {
    throw new BusinessRuleError('Task description cannot exceed 2000 characters');
  }
}

export function validateTaskStatusTransition(
  currentStatus: TaskStatus,
  newStatus: TaskStatus
): void {
  const validTransitions: Record<TaskStatus, TaskStatus[]> = {
    pending: ['in_progress', 'cancelled'],
    in_progress: ['completed', 'cancelled'],
    completed: [],
    cancelled: [],
  };

  if (!validTransitions[currentStatus].includes(newStatus)) {
    throw new BusinessRuleError(
      `Invalid status transition from '${currentStatus}' to '${newStatus}'`
    );
  }
}

export function validateEmail(email: string): void {
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!emailRegex.test(email)) {
    throw new BusinessRuleError('Invalid email format');
  }
}

export function validateUserName(name: string): void {
  if (!name || name.trim().length === 0) {
    throw new BusinessRuleError('User name cannot be empty');
  }
  if (name.length > 100) {
    throw new BusinessRuleError('User name cannot exceed 100 characters');
  }
}
