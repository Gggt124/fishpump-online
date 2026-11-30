import { StrictMode } from 'react'
import { render } from '@testing-library/react'

// the "first open only" flag lives in the module, so each test gets a fresh copy of it
async function freshBrand() {
  vi.resetModules()
  return (await import('./fields')).Brand
}

const letters = (c: HTMLElement) => [...c.querySelectorAll('.mark span')]

describe('Brand wordmark', () => {
  it('the letters rise on the first open, also under StrictMode', async () => {
    const Brand = await freshBrand()
    const { container } = render(<StrictMode><Brand small={false} animate /></StrictMode>)
    expect(letters(container)).toHaveLength(8)
    expect(letters(container).every((l) => l.classList.contains('ch'))).toBe(true)
  })

  it('a later mount does not rise again', async () => {
    const Brand = await freshBrand()
    render(<StrictMode><Brand small={false} animate /></StrictMode>).unmount()
    const { container } = render(<StrictMode><Brand small={false} animate /></StrictMode>)
    expect(letters(container).some((l) => l.classList.contains('ch'))).toBe(false)
  })
})
