import { User, Task, Project, TaskStatus } from './entities';
import {
  validateTaskTitle,
  validateTaskDescription,
  validateTaskStatusTransition,
  validateEmail,
  validateUserName,
  BusinessRuleError,
} from './businessRules';

export class CreateTaskUseCase {
  execute(
    title: string,
    description: string,
    assigneeId: string | null
  ): Task {
    validateTaskTitle(title);
    validateTaskDescription(description);

    const now = new Date();
    return {
      id: generateId(),
      title: title.trim(),
      description: description.trim(),
      status: 'pending',
      assigneeId,
      createdAt: now,
      updatedAt: now,
    };
  }
}

export class UpdateTaskStatusUseCase {
  execute(task: Task, newStatus: TaskStatus): Task {
    validateTaskStatusTransition(task.status, newStatus);

    return {
      ...task,
      status: newStatus,
      updatedAt: new Date(),
    };
  }
}

export class AssignTaskUseCase {
  execute(task: Task, assigneeId: string): Task {
    if (task.status === 'completed' || task.status === 'cancelled') {
      throw new BusinessRuleError(
        'Cannot assign a completed or cancelled task'
      );
    }

    return {
      ...task,
      assigneeId,
      updatedAt: new Date(),
    };
  }
}

export class CreateUserUseCase {
  execute(name: string, email: string): User {
    validateUserName(name);
    validateEmail(email);

    return {
      id: generateId(),
      name: name.trim(),
      email: email.toLowerCase(),
      createdAt: new Date(),
    };
  }
}

export class CreateProjectUseCase {
  execute(name: string, description: string): Project {
    if (!name || name.trim().length === 0) {
      throw new BusinessRuleError('Project name cannot be empty');
    }

    const now = new Date();
    return {
      id: generateId(),
      name: name.trim(),
      description: description.trim(),
      taskIds: [],
      createdAt: now,
      updatedAt: now,
    };
  }
}

export class AddTaskToProjectUseCase {
  execute(project: Project, taskId: string): Project {
    if (project.taskIds.includes(taskId)) {
      throw new BusinessRuleError('Task is already in this project');
    }

    return {
      ...project,
      taskIds: [...project.taskIds, taskId],
      updatedAt: new Date(),
    };
  }
}

function generateId(): string {
  return Math.random().toString(36).substring(2, 15);
}
