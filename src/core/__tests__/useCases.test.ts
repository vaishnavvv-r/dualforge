import { UserRegistrationUseCase, AccountCreationUseCase, TransactionProcessingUseCase } from '../useCases';
import { Account } from '../entities';

describe('UserRegistrationUseCase', () => {
  const useCase = new UserRegistrationUseCase();
  
  it('should register a new user', () => {
    const user = useCase.execute('test@example.com', 'Test User');
    
    expect(user.email).toBe('test@example.com');
    expect(user.name).toBe('Test User');
    expect(user.id).toBeDefined();
    expect(user.createdAt).toBeInstanceOf(Date);
  });
  
  it('should throw error when email is missing', () => {
    expect(() => useCase.execute('', 'Test User')).toThrow('Email and name are required');
  });
  
  it('should throw error when name is missing', () => {
    expect(() => useCase.execute('test@example.com', '')).toThrow('Email and name are required');
  });
});

describe('AccountCreationUseCase', () => {
  const useCase = new AccountCreationUseCase();
  
  it('should create a new account', () => {
    const account = useCase.execute('user-1', 'USD');
    
    expect(account.userId).toBe('user-1');
    expect(account.currency).toBe('USD');
    expect(account.balance).toBe(0);
    expect(account.id).toBeDefined();
  });
  
  it('should throw error when userId is missing', () => {
    expect(() => useCase.execute('', 'USD')).toThrow('User ID and currency are required');
  });
  
  it('should throw error when currency is missing', () => {
    expect(() => useCase.execute('user-1', '')).toThrow('User ID and currency are required');
  });
});

describe('TransactionProcessingUseCase', () => {
  const useCase = new TransactionProcessingUseCase();
  
  const account: Account = {
    id: 'account-1',
    userId: 'user-1',
    balance: 1000,
    currency: 'USD',
    createdAt: new Date()
  };
  
  it('should process a credit transaction', () => {
    const transaction = useCase.execute(account, 500, 'credit');
    
    expect(transaction.accountId).toBe('account-1');
    expect(transaction.amount).toBe(500);
    expect(transaction.type).toBe('credit');
  });
  
  it('should process a debit transaction', () => {
    const transaction = useCase.execute(account, 200, 'debit');
    
    expect(transaction.type).toBe('debit');
  });
  
  it('should throw error when amount is zero', () => {
    expect(() => useCase.execute(account, 0, 'credit')).toThrow('Amount must be positive');
  });
  
  it('should throw error when amount is negative', () => {
    expect(() => useCase.execute(account, -100, 'credit')).toThrow('Amount must be positive');
  });
  
  it('should throw error when debit exceeds balance', () => {
    expect(() => useCase.execute(account, 2000, 'debit')).toThrow('Insufficient funds');
  });
  
  it('should throw error when account is null', () => {
    expect(() => useCase.execute(null as any, 100, 'credit')).toThrow('Account is required');
  });
});
