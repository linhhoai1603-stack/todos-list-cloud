import type { Options } from './api'
import { t } from './locale'

export function MailDelivery({ options }: { options: Options }) {
  if (!options.mail)
    return (
      <p role="status">
        {t('Máy chủ chưa cấu hình gửi email.', 'Email delivery is not configured.')}
      </p>
    )
  const port = options.mailpit_port
  if (!port) return null
  const local = ['127.0.0.1', 'localhost'].includes(location.hostname)
  return (
    <div className="my-3 rounded-xl border border-line p-3 text-sm leading-relaxed">
      <p>
        {t(
          'Chế độ thử nghiệm. Thư chỉ đến Mailpit trên máy này. Hộp thư cá nhân sẽ không nhận được thư.',
          'Test mode. Messages go only to Mailpit on this computer. They will not reach your personal inbox.',
        )}
      </p>
      {local && (
        <a
          className="mt-2 inline-block font-semibold text-pine underline"
          href={`http://${location.hostname}:${port}/`}
          target="_blank"
          rel="noopener noreferrer"
        >
          {t('Mở hộp thư thử Mailpit', 'Open Mailpit test inbox')} ↗
        </a>
      )}
    </div>
  )
}
