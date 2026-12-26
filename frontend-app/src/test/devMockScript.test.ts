import { buildViteArgs, formatBanner, readVitePort } from '../../scripts/dev-mock.mjs'

describe('dev-mock helpers', () => {
  test('defaults Vite to port 5173 unless caller passes --port', () => {
    expect(buildViteArgs([])).toEqual(['./node_modules/vite/bin/vite.js', '--port', '5173'])
    expect(buildViteArgs(['--host'])).toEqual(['./node_modules/vite/bin/vite.js', '--host', '--port', '5173'])
    expect(buildViteArgs(['--port', '5179'])).toEqual(['./node_modules/vite/bin/vite.js', '--port', '5179'])
    expect(buildViteArgs(['--port=5180'])).toEqual(['./node_modules/vite/bin/vite.js', '--port=5180'])
    expect(readVitePort([])).toBe('5173')
    expect(readVitePort(['--port', '5179'])).toBe('5179')
    expect(readVitePort(['--port=5180'])).toBe('5180')
  })

  test('defaults Vite preview to port 4173 when --preview is passed', () => {
    expect(buildViteArgs(['--preview'])).toEqual(['./node_modules/vite/bin/vite.js', 'preview', '--port', '4173'])
    expect(buildViteArgs(['--preview', '--host'])).toEqual(['./node_modules/vite/bin/vite.js', 'preview', '--host', '--port', '4173'])
    expect(buildViteArgs(['--preview', '--port', '4180'])).toEqual(['./node_modules/vite/bin/vite.js', 'preview', '--port', '4180'])
    expect(buildViteArgs(['--preview', '--port=4181'])).toEqual(['./node_modules/vite/bin/vite.js', 'preview', '--port=4181'])
    expect(readVitePort(['--preview'])).toBe('4173')
    expect(readVitePort(['--preview', '--port', '4180'])).toBe('4180')
    expect(readVitePort(['--preview', '--port=4181'])).toBe('4181')
  })

  test('formatBanner displays local URL, mock port, and test accounts from accounts.json', () => {
    const text = formatBanner({
      viteUrl: 'http://localhost:5173',
      mockPort: 18080,
      accounts: {
        owner: { email: 'o@test', password: 'p1' },
        customer: { email: 'c@test', password: 'p2' },
        locked: { email: 'l@test' },
      },
    })
    expect(text).toContain('http://localhost:5173')
    expect(text).toContain('18080')
    expect(text).toContain('o@test')
    expect(text).toContain('p1')
    expect(text).toContain('c@test')
    expect(text).toContain('p2')
    expect(text).toContain('l@test')
    expect(text).not.toContain('undefined')
    expect(text).toContain('/__mock/')
  })
})
