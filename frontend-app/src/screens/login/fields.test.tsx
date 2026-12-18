import { StrictMode } from 'react'
import { render } from '@testing-library/react'

// the "first open only" flag lives in the module, so each test gets a fresh copy of it
async function freshBrand() {
  vi.resetModules()
  return (await import('./fields')).Brand
}

const logo = (c: HTMLElement) => c.querySelector('.mark img')

describe('Brand logo', () => {
  it('the logo rises on the first open, also under StrictMode', async () => {
    const Brand = await freshBrand()
    const { container } = render(<StrictMode><Brand small={false} animate /></StrictMode>)
    expect(logo(container)).toHaveAttribute('src', '/icons/brand-dark.png')
    expect(logo(container)).toHaveAttribute('alt', 'Magic drum Filter')
    expect(logo(container)?.classList.contains('logo-rise')).toBe(true)
  })

  it('a later mount does not rise again', async () => {
    const Brand = await freshBrand()
    render(<StrictMode><Brand small={false} animate /></StrictMode>).unmount()
    const { container } = render(<StrictMode><Brand small={false} animate /></StrictMode>)
    expect(logo(container)?.classList.contains('logo-rise')).toBe(false)
  })
})
