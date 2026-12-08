import '@testing-library/jest-dom/vitest'
import { cleanup, configure } from '@testing-library/react'
import { afterEach } from 'vitest'

afterEach(cleanup)
// Local delivery runs on a heavily loaded WSL host; allow lazy imports to settle.
configure({ asyncUtilTimeout: 15000 })
