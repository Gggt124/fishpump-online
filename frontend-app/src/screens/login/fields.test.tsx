import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { AuthShell, LoginField } from './fields'

describe('AuthShell and LoginField', () => {
  it('renders both theme-aware brand logo variants and toggles theme', async () => {
    const onToggle = vi.fn()
    const { container } = render(
      <AuthShell theme="light" onToggleTheme={onToggle} motion screen="login">
        <p>form</p>
      </AuthShell>,
    )
    expect(container.querySelector('.f')).toHaveAttribute('data-theme', 'light')
    expect(container.querySelectorAll('.lg-brand img')).toHaveLength(2)
    expect(screen.getByRole('button', { name: 'สลับเป็นธีมมืด' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'สลับเป็นธีมมืด' }))
    expect(onToggle).toHaveBeenCalledTimes(1)
  })

  it('links error message via aria-describedby and aria-invalid', () => {
    render(<LoginField id="fp-email" label="อีเมล" value="" onChange={() => {}} error="กรอกอีเมล" />)
    const input = screen.getByLabelText('อีเมล')
    expect(input).toHaveAttribute('aria-invalid', 'true')
    expect(input).toHaveAttribute('aria-describedby', 'fp-email-err')
    expect(screen.getByText('กรอกอีเมล')).toBeInTheDocument()
  })
})
