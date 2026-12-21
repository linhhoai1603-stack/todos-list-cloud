import { test, expect } from '@playwright/test'
import { randomUUID } from 'node:crypto'

test('add, search, complete and remove a task on mobile', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('http://127.0.0.1:18080')
  const title = 'Daylist ' + randomUUID()
  const input = page.getByRole('textbox', { name: 'Việc mới' })
  await input.fill(title)
  await input.press('Enter')
  const task = page.getByRole('checkbox', { name: title })
  await expect(task).toBeVisible()
  await page.getByRole('searchbox').fill(title.toUpperCase())
  await page.getByRole('button', { name: /Đã xong/ }).click()
  await expect(task).toHaveCount(0)
  await page.getByRole('button', { name: /Cần làm/ }).click()
  await task.click()
  await page.getByRole('button', { name: /Đã xong/ }).click()
  await expect(task).toBeChecked()
  const row = page.getByRole('listitem').filter({ hasText: title })
  await row.getByRole('button', { name: 'Xóa', exact: true }).click()
  await row.getByRole('button', { name: 'Xóa việc' }).click()
  await expect(task).toHaveCount(0)
})
