import { test, expect, type Page } from '@playwright/test'
import { randomUUID } from 'node:crypto'
import { url } from './local'

test('friends, live focus room, and switching back to private after leaving a team', async ({
  browser,
}) => {
  const host = await browser.newPage()
  const guest = await browser.newPage()
  const post = async (page: Page, path: string, data: object) => {
    const res = await page.request.post(url + '/api' + path, {
      headers: { 'X-Daylist': '1' },
      data,
    })
    expect(res.ok()).toBeTruthy()
    return res.json()
  }
  const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
  const member = 'peer_' + randomUUID().slice(0, 9)
  const admin = 'host_' + randomUUID().slice(0, 9)
  try {
    await post(host, '/auth/register', { username: admin, password: randomUUID() })
    await post(guest, '/auth/register', { username: member, password: randomUUID() })
    const group = await post(host, '/workspaces', { name: 'Vườn học tập' })
    const members = '/workspaces/' + group + '/members'
    await post(host, members, { username: member, role: 'member' })
    for (const page of [host, guest]) {
      await page.goto(url)
      await button(page, 'Bạn bè').click()
    }
    await host.getByLabel('Tên bạn bè').fill('@' + member)
    await button(host, 'Kết bạn').click()
    await button(guest, 'Đồng ý').click()
    await button(host, 'Tưới cây').click()
    await expect(button(host, 'Đã tưới')).toBeDisabled()
    await expect(guest.getByText('Lượt bạn bè đã tưới cho bạn · 1')).toBeVisible()
    await host.getByLabel('Tên thú cưng chung').fill('Mận')
    await button(host, 'Đổi tên').click()
    await expect(guest.getByText('Mận', { exact: true })).toBeVisible()
    await button(guest, 'Tập trung').click()
    const room = guest.getByLabel('Phòng tập trung')
    await room.selectOption(group)
    await button(guest, 'Bắt đầu').click()
    await expect(host.getByText('Đang trong phòng · 1')).toBeVisible()
    await post(host, members, { username: member, role: 'remove' })
    await expect(guest.getByText('Mận', { exact: true })).toHaveCount(0)
    await expect(host.getByText('Đang trong phòng · 0')).toBeVisible()
    const privateTimer = await (await guest.request.get(url + '/api/studio')).json()
    expect(privateTimer.active.room).toBeNull()
    guest.once('dialog', (dialog) => dialog.accept())
    await button(guest, 'Dừng').click()
    await expect(room).toHaveValue('')
    await button(guest, 'Bắt đầu').click()
    await expect(button(guest, 'Tạm dừng')).toBeVisible()
    const data = await (await guest.request.get(url + '/api/studio')).json()
    expect(data.active.room).toBeNull()
    host.once('dialog', (dialog) => dialog.accept())
    await button(host, 'Hủy kết bạn').click()
    await expect(button(host, 'Thăm vườn')).toHaveCount(0)
  } finally {
    await host.close()
    await guest.close()
  }
})
