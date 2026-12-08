import { cpSync, mkdirSync, rmSync } from 'node:fs'
import { resolve } from 'node:path'

const root = resolve(import.meta.dirname, '..')
const target = resolve(root, 'functions/_bundle')
rmSync(target, { recursive: true, force: true })
mkdirSync(target, { recursive: true })
cpSync(resolve(root, 'server'), resolve(target, 'server'), { recursive: true })
cpSync(resolve(root, 'shared'), resolve(target, 'shared'), { recursive: true })
console.log('[functions] Sincronizados server/ y shared/ en functions/_bundle/')
