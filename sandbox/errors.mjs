export class BasError extends Error {
  constructor(code, message, options) {
    super(message, options);
    this.name = new.target.name;
    this.code = code;
  }
}

export class PathEscapeError extends BasError {
  constructor(message = 'Sandbox path escapes the allowed root.', options) {
    super('PATH_ESCAPE', message, options);
  }
}

export class InvalidActionError extends BasError {
  constructor(message = 'Sandbox action is invalid.', options) {
    super('INVALID_ACTION', message, options);
  }
}

export class PreconditionError extends BasError {
  constructor(message = 'Sandbox action precondition failed.', options) {
    super('PRECONDITION_FAILED', message, options);
  }
}

export class StateError extends BasError {
  constructor(message = 'Sandbox state transition is not allowed.', options) {
    super('INVALID_STATE', message, options);
  }
}

export class LockError extends BasError {
  constructor(message = 'Sandbox is locked by another process.', options) {
    super('LOCKED', message, options);
  }
}

export class JournalError extends BasError {
  constructor(message = 'Sandbox journal is invalid.', options) {
    super('JOURNAL_INVALID', message, options);
  }
}

export class RecoveryError extends BasError {
  constructor(message = 'Sandbox cannot recover without guessing.', options) {
    super('RECOVERY_REQUIRED', message, options);
  }
}

export class TaskError extends BasError {
  constructor(message = 'Sandbox task failed.', options) {
    super('TASK_FAILED', message, options);
  }
}

export class AgentPlanError extends BasError {
  constructor(code, message = 'Local agent plan is invalid.', options) {
    super(code, message, options);
  }
}
