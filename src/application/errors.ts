export class ValidationError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'ValidationError'
  }
}

export class DuplicateNameError extends ValidationError {
  constructor(message = 'Já existe uma Fonte de Saldo com esse nome.') {
    super(message)
    this.name = 'DuplicateNameError'
  }
}

export class NotFoundError extends Error {
  constructor(message = 'Fonte de Saldo não encontrada.') {
    super(message)
    this.name = 'NotFoundError'
  }
}

export class BackupError extends Error {
  constructor(message = 'Não foi possível concluir a operação de backup.') {
    super(message)
    this.name = 'BackupError'
  }
}

export class ResetError extends Error {
  constructor(message = 'Não foi possível concluir a operação de Reset.') {
    super(message)
    this.name = 'ResetError'
  }
}
