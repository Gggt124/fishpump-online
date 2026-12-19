import { ARCHIVED_FEATURES, archived } from './features'

test('archived features are all on by default', () => {
  expect(ARCHIVED_FEATURES).toEqual({
    shopStaff: true,
    familyRole: true,
    shopExtendedInfo: true,
    shopChromeBox: true,
    powerCost: true,
  })
  expect(archived('shopStaff')).toBe(true)
  expect(archived('familyRole')).toBe(true)
  expect(archived('shopExtendedInfo')).toBe(true)
  expect(archived('shopChromeBox')).toBe(true)
  expect(archived('powerCost')).toBe(true)
})
