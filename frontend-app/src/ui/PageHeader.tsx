import type { ComponentProps, ReactNode } from 'react'
import { Tabs } from './Tabs'

/** Doc 2 7.7, computer: the page title 24/600, a description, buttons on the right (the primary one last), tabs under. */
export function PageHeader({ title, description, actions, tabs }: {
  title: string
  description?: string
  actions?: ReactNode
  tabs?: ComponentProps<typeof Tabs>
}) {
  return (
    <div className="pghw">
      <div className="pghd">
        <div className="pgt">
          <h1>{title}</h1>
          {description && <p>{description}</p>}
        </div>
        {actions && <div className="pgacts">{actions}</div>}
      </div>
      {tabs && <Tabs {...tabs} />}
    </div>
  )
}
