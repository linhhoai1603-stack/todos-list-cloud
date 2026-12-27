import { test, expect, type APIRequestContext } from '@playwright/test'
import { randomUUID } from 'node:crypto'
import { url, ipv4 } from './local'

const mailPort = Number(process.env.DAYLIST_MAIL_TEST_PORT || 18025)
const inbox = 'http://localhost:' + mailPort + '/api/v1'

async function mailLink(api: APIRequestContext, email: string, action: 'verify' | 'reset') {
  let link = ''
  await expect
    .poll(async () => {
      const { messages } = await (await api.get(inbox + '/messages')).json()
      for (const message of messages) {
        if (message.To[0].Address !== email) continue
        const { Text } = await (await api.get(inbox + '/message/' + message.ID)).json()
        const value = (Text as string)
          .split(/\s+/)
          .find((line) => line.includes('/#' + action + '='))
        if (value) {
          link = value
          return true
        }
      }
      return false
    })
    .toBe(true)
  return link
}

test('verify from Mailpit, refresh the account tab and reset in the current tab', async ({
  page,
  context,
}) => {
  const username = 'mail_' + randomUUID().slice(0, 10)
  const email = username + '@example.test'
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  // Never send to an external SMTP server.
  const options = await (await page.request.get(url + '/api/auth/options')).json()
  expect(options.mailpit_port).toBe(mailPort)
  const res = await page.request.post(url + '/api/auth/register', {
    headers: { 'X-Daylist': '1' },
    data: { username, password: randomUUID() },
  })
  expect(res.status()).toBe(201)
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(url)
  await button('Tài khoản').click()
  const open = page.getByRole('link', { name: /Mailpit/ })
  await expect(open).toHaveAttribute('href', 'http://localhost:' + mailPort + '/')
  await page.getByLabel('Email khôi phục').fill(email)
  await button('Gửi thư xác minh').click()
  await expect(page.getByText(/Đã gửi thư/)).toBeVisible()
  const verification = await mailLink(page.request, email, 'verify')
  expect(new URL(verification).origin).toEqual(url)
  const second = await context.newPage()
  await second.goto(verification)
  await second.getByRole('button', { name: 'Xác nhận', exact: true }).click()
  await expect(second.getByRole('status')).toHaveText('Email đã được xác minh.')
  await expect(page.getByText('Đã xác minh ' + email)).toBeVisible()
  await second.close()
  await button('Đóng').click()
  await button('Đăng xuất').click()
  await button('Quên mật khẩu?').click()
  await page.getByLabel('Email đã xác minh').fill(email)
  await button('Gửi liên kết').click()
  await expect(page.getByRole('status')).toContainText('20 phút')
  await expect(open).toBeVisible()
  const reset = await mailLink(page.request, email, 'reset')
  expect(new URL(reset).origin).toEqual(url)
  await page.goto(reset)
  const password = randomUUID()
  await page.getByLabel('Mật khẩu mới').fill(password)
  await button('Lưu mật khẩu').click()
  await expect(page.getByRole('status')).toContainText('Đã đặt lại mật khẩu')
  await page.getByRole('link', { name: 'Quay lại Daylist' }).click()
  await page.getByLabel('Tên đăng nhập', { exact: true }).fill(username)
  await page.getByLabel('Mật khẩu', { exact: true }).fill(password)
  await button('Đăng nhập').click()
  await expect(button('Tài khoản')).toBeVisible()
})

test('a local IP verification link keeps the signed-in host and duplicate sends explain the limit', async ({
  page,
}) => {
  const username = 'ip_' + randomUUID().slice(0, 10)
  const email = username + '@example.test'
  expect((await (await page.request.get(ipv4 + '/api/auth/options')).json()).mailpit_port).toBe(
    mailPort,
  )
  await page.request.post(ipv4 + '/api/auth/register', {
    headers: { 'X-Daylist': '1' },
    data: { username, password: randomUUID() },
  })
  await page.goto(ipv4)
  await page.getByRole('button', { name: 'Tài khoản', exact: true }).click()
  await page.getByLabel('Email khôi phục').fill(email)
  const send = page.getByRole('button', { name: 'Gửi thư xác minh' })
  await send.click()
  await expect(page.getByText(/Đã gửi thư/)).toBeVisible()
  await send.click()
  await expect(page.getByRole('dialog').getByRole('alert')).toContainText('1 phút')
  const verification = await mailLink(page.request, email, 'verify')
  expect(new URL(verification).origin).toEqual(ipv4)
  await page.goto(verification)
  await page.getByRole('button', { name: 'Xác nhận', exact: true }).click()
  await expect(page.getByRole('status')).toContainText('Email đã được xác minh.')
})
