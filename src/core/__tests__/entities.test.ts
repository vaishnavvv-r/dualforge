import { User, Task, Project, TaskStatus } from '../entities';

describe('Entities', () => {
  describe('User', () => {
    it('should have correct structure', () => {
      const user: User = {
        id: 'user-1',
        name: 'John Doe',
        email: 'john@example.com',
        createdAt: new Date(),
      };

      expect(user.id).toBe('user-1');
      expect(user.name).toBe('John Doe');
      expect(user.email).toBe('john@example.com');
      expect(user.createdAt).toBeInstanceOf(Date);
    });
  });

  describe('Task', () => {
    it('should have correct structure with all fields', () => {
      const task: Task = {
        id: 'task-1',
        title: 'Test Task',
        description: 'A test task',
        status: 'pending',
        assigneeId: 'user-1',
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      expect(task.id).toBe('task-1');
      expect(task.title).toBe('Test Task');
      expect(task.description).toBe('A test task');
      expect(task.status).toBe('pending');
      expect(task.assigneeId).toBe('user-1');
      expect(task.createdAt).toBeInstanceOf(Date);
      expect(task.updatedAt).toBeInstanceOf(Date);
    });

    it('should allow null assigneeId', () => {
      const task: Task = {
        id: 'task-2',
        title: 'Unassigned Task',
        description: 'No assignee',
        status: 'pending',
        assigneeId: null,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      expect(task.assigneeId).toBeNull();
    });

    it('should support all task statuses', () => {
      const statuses: TaskStatus[] = ['pending', 'in_progress', 'completed', 'cancelled'];
      statuses.forEach((status) => {
        const task: Task = {
          id: `task-${status}`,
          title: 'Status Test',
          description: 'Testing status',
          status,
          assigneeId: null,
          createdAt: new Date(),
          updatedAt: new Date(),
        };
        expect(task.status).toBe(status);
      });
    });
  });

  describe('Project', () => {
    it('should have correct structure', () => {
      const project: Project = {
        id: 'project-1',
        name: 'Test Project',
        description: 'A test project',
        taskIds: ['task-1', 'task-2'],
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      expect(project.id).toBe('project-1');
      expect(project.name).toBe('Test Project');
      expect(project.description).toBe('A test project');
      expect(project.taskIds).toEqual(['task-1', 'task-2']);
      expect(project.createdAt).toBeInstanceOf(Date);
      expect(project.updatedAt).toBeInstanceOf(Date);
    });

    it('should allow empty taskIds array', () => {
      const project: Project = {
        id: 'project-2',
        name: 'Empty Project',
        description: 'No tasks yet',
        taskIds: [],
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      expect(project.taskIds).toEqual([]);
    });
  });
});
