import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it } from 'vitest'
import { getCopy } from '../content'
import { locales } from '../lib/site'
import { InstallCommand } from './install-command'

it.each(locales)('shows a selectable command and a localized copy action before hydration in %s', (locale) => {
  const { hosting } = getCopy(locale)
  const html = renderToStaticMarkup(createElement(InstallCommand, { hosting }))
  expect(html.replace(/<wbr\s*\/?>/g, '')).toMatch(/<code\b[^>]*>curl -fsSL https:\/\/linksense\.org\/manager\/install\.sh \| sh<\/code>/)
  expect(html).toContain(hosting.copyCommand)
  expect(html).toContain(hosting.installHint)
  expect(html).not.toContain(hosting.copied)
  expect(html).not.toContain(hosting.manualCopy)
})
